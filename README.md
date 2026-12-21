# GateFlow — $0 Lifetime MyGate-Style Society App

**One codebase** that runs on:
- **Android APK** (direct sideload via Capacitor — **$0**, no Play Store fee required)
- **iPhone Web App / PWA** (Safari → *Share → Add to Home Screen* — **$0**, no Apple $99/yr fee)
- **Admin Web Dashboard** (deployed free on Cloudflare Pages, Vercel, or Firebase Hosting)

---

## Features Built
- **Resident App** (`Priya Sharma • A-402`)
  - Real-time gate approval alerts with doorbell chime (Allow / Deny)
  - Pre-approve Guests, Deliveries, Cabs & Services with **QR Code + 6-digit Passcode** (WhatsApp copy button)
  - Daily Help live status (Inside/Outside, attendance count, assign to flat, quick call)
  - Notices, interactive Polls (live percentages), Helpdesk Complaints, Amenity Booking
  - **Zero-fee Maintenance Dues** (`upi://pay` QR generator + compressed screenshot & UTR upload)
  - Emergency **SOS** button (triggers siren alert on Guard & Admin)
  - Vehicles, Family members, Push notification toggle & iOS/Android install guide
- **Security Guard App** (`Ramesh Kumar • Main Gate #1`)
  - 6-digit touch keypad passcode verification (try `735190` or `112233`)
  - Live **Camera QR Scanner** (`html5-qrcode`)
  - Walk-in visitor entry with **client-side compressed camera photo**
  - Pending resident approval tracker + Inside Now + 1-tap Check-Out
  - Daily Help attendance toggle & Emergency SOS banner
- **Admin Dashboard** (`Vikram Mehta • Secretary`)
  - KPI overview, CSV export, Flat & Resident directory
  - Publish Notices & create Polls
  - Helpdesk ticket workflow & replies
  - Zero-fee UPI billing generation & receipt/UTR verification
  - Daily Help roster & photo-retention cleanup setting

---

## 1. Run Locally
```bash
npm install
npm run dev
```
> **Pro tip:** Open the local URL in **two browser tabs** — enter **Resident** in Tab 1 and **Security Guard** in Tab 2. Add a walk-in visitor for `A-402` in the Guard tab and watch it pop up **live with a chime** in the Resident tab!

---

## 2. Host for $0 Forever (iPhone PWA + Admin Web)
1. Push this folder to a **GitHub** repo.
2. Connect it to **Cloudflare Pages** (free, unlimited bandwidth) or **Vercel** (free hobby tier).
   - Build command: `npm run build`
   - Output directory: `dist`
3. Share the live `https://...pages.dev` link with iPhone residents and tell them to tap **Share → Add to Home Screen**.

---

## 3. Build the Free Android `.apk` (No Mac or Play Store fee!)
You have **two free options**:

### Option A — GitHub Actions (No Java / Android Studio needed!)
This repo includes `.github/workflows/android-apk.yml`.
1. Push to GitHub (`main` branch).
2. Open the **Actions** tab → **Build Free Android APK**.
3. Download the compiled `GateFlow-Android-APK` (`app-debug.apk`) and share it with Android residents & guards!

### Option B — Local Build (with Android Studio + Java 17)
```bash
npm run build
npm run android:add
npm run android:sync
npm run android:open
```
In Android Studio: **Build → Build Bundle(s) / APK(s) → Build APK(s)**.

---

## 4. Connect Free Firebase Spark (Multi-Device Sync & Push Alerts)
1. Create a free project at [console.firebase.google.com](https://console.firebase.google.com) (Spark Plan — $0).
2. Enable **Authentication** (Email/Password & Google), **Cloud Firestore**, and **Cloud Messaging (Web Push VAPID key)**.
3. Copy `.env.example` → `.env` and fill in your Firebase keys.
4. For native Android background push notifications, download `google-services.json` from Firebase and place it in `android/app/google-services.json`.
5. Upload `firestore.rules` in Firestore Rules.

---

## Rebranding
Edit **`src/config/app.ts`** to change the app name, society name, towers, UPI ID, and photo retention days.
