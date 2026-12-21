/**
 * FREE ($0, NO CREDIT CARD) Cloudflare Worker template
 * Sends REPEATED FCM push alerts to residents when a guard requests entry
 * until the visitor status in Firestore changes from "pending" to "approved" / "denied".
 *
 * Setup (later when going live):
 * 1. Deploy this worker on Cloudflare Workers (free tier: 100,000 requests/day).
 * 2. Set secret env vars in Cloudflare dashboard:
 *    - FIREBASE_PROJECT_ID (e.g. dheeraj-savera-gate)
 *    - FCM_SERVER_ACCESS_TOKEN (or service account JWT signing helper)
 *    - WORKER_SHARED_SECRET (matching VITE_PUSH_WEBHOOK_SECRET in .env)
 * 3. Add VITE_PUSH_WEBHOOK_URL=https://your-worker.workers.dev in your app .env.
 *
 * Note: For true non-stop looping ringtone even when the phone is locked:
 * - Android APK: Works reliably with high-priority FCM + custom alarm notification channel.
 * - iPhone PWA (iOS 16.4+): Apple blocks continuous CallKit ringing for web apps,
 *   so this worker repeats push reminders every ~15s until answered!
 */

export default {
  async fetch(request, env, ctx) {
    if (request.method === 'OPTIONS') {
      return new Response(null, {
        headers: {
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization',
          'Access-Control-Allow-Methods': 'POST, OPTIONS'
        }
      });
    }

    if (request.method !== 'POST') {
      return new Response('Method not allowed', { status: 405 });
    }

    const body = await request.json();
    const { visitorId, visitorName, company, flatNumber, tokens = [] } = body;

    if (!visitorId || !flatNumber || !tokens.length) {
      return Response.json({ ok: false, error: 'Missing visitorId, flatNumber, or tokens' }, { status: 400 });
    }

    // Send immediately + schedule up to 4 repeat reminders (every 15s) while status === 'pending'
    const sendBatch = async () => {
      for (let attempt = 1; attempt <= 5; attempt++) {
        // Check Firestore REST API to stop repeating the instant someone approves/denies
        if (attempt > 1 && env.FIREBASE_PROJECT_ID) {
          const checkUrl = `https://firestore.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/databases/(default)/documents/societies/dheeraj-savera/visitors/${visitorId}`;
          const res = await fetch(checkUrl);
          if (res.ok) {
            const doc = await res.json();
            const status = doc?.fields?.status?.stringValue;
            if (status && status !== 'pending') break;
          }
        }

        // Send high-priority FCM notification to every registered device token in the flat
        const fcmUrl = `https://fcm.googleapis.com/v1/projects/${env.FIREBASE_PROJECT_ID}/messages:send`;
        await Promise.all(
          tokens.map((token) =>
            fetch(fcmUrl, {
              method: 'POST',
              headers: {
                Authorization: `Bearer ${env.FCM_ACCESS_TOKEN}`,
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({
                message: {
                  token,
                  notification: {
                    title: attempt === 1 ? `Gate Entry • Flat ${flatNumber}` : `STILL WAITING (${attempt}/5) • ${flatNumber}`,
                    body: `${visitorName}${company ? ` (${company})` : ''} — Tap to Approve or Deny`
                  },
                  android: {
                    priority: 'HIGH',
                    notification: {
                      channel_id: 'gate_approval_alarm',
                      sound: 'default',
                      tag: `visitor-${visitorId}`
                    }
                  },
                  webpush: {
                    headers: { Urgency: 'high' },
                    notification: {
                      requireInteraction: true,
                      renotify: true,
                      tag: `visitor-${visitorId}`,
                      icon: '/icon.svg'
                    }
                  },
                  data: { visitorId, flatNumber, action: 'gate_approval' }
                }
              })
            })
          )
        );

        // Wait 15 seconds before next reminder
        if (attempt < 5) {
          await new Promise((r) => setTimeout(r, 15000));
        }
      }
    };

    ctx.waitUntil(sendBatch());
    return Response.json({ ok: true, scheduledReminders: 5 });
  }
};
