import { initializeApp, getApps, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  setPersistence,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signInWithPopup,
  signOut,
  sendPasswordResetEmail,
  sendEmailVerification,
  type Auth,
  type User as FirebaseUser
} from 'firebase/auth';
import { getFirestore, type Firestore } from 'firebase/firestore';
import { getMessaging, getToken, isSupported, type Messaging } from 'firebase/messaging';
import { Capacitor } from '@capacitor/core';
import { PushNotifications } from '@capacitor/push-notifications';

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID
};

export const isFirebaseConfigured = Boolean(
  firebaseConfig.apiKey && firebaseConfig.projectId && firebaseConfig.appId
);

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;
let messaging: Messaging | null = null;

export function getFirebaseServices() {
  if (!isFirebaseConfigured) return { app: null, auth: null, db: null };
  if (!app) {
    app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    auth = getAuth(app);
    // Explicitly persist login session on Android APK, iPhone PWA & browsers until user taps Sign Out
    setPersistence(auth, browserLocalPersistence).catch(() => {});
    db = getFirestore(app);
  }
  return { app, auth, db };
}

export async function loginWithGoogle(): Promise<FirebaseUser> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth) throw new Error('Firebase Auth is not configured.');
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  const cred = await signInWithPopup(fbAuth, provider);
  return cred.user;
}

export async function loginWithEmailPassword(email: string, password: string): Promise<FirebaseUser> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth) throw new Error('Firebase Auth is not configured.');
  const cred = await signInWithEmailAndPassword(fbAuth, email.trim(), password);
  return cred.user;
}

export async function createEmailPasswordAccount(email: string, password: string): Promise<FirebaseUser> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth) throw new Error('Firebase Auth is not configured.');
  const cred = await createUserWithEmailAndPassword(fbAuth, email.trim(), password);
  await sendEmailVerification(cred.user).catch(() => {});
  return cred.user;
}

export async function resendVerificationEmail(): Promise<void> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth?.currentUser) throw new Error('Not signed in.');
  await sendEmailVerification(fbAuth.currentUser);
}

export async function reloadCurrentUser(): Promise<boolean> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth?.currentUser) return false;
  await fbAuth.currentUser.reload();
  return fbAuth.currentUser.emailVerified;
}

export async function resetUserPassword(email: string): Promise<void> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth) throw new Error('Firebase Auth is not configured.');
  await sendPasswordResetEmail(fbAuth, email.trim());
}

export async function logoutFirebase(): Promise<void> {
  const { auth: fbAuth } = getFirebaseServices();
  if (!fbAuth) return;
  await signOut(fbAuth);
}

export { onAuthStateChanged, type FirebaseUser };

/**
 * Unified push notification setup:
 * - On Android APK (Capacitor): uses native FCM push notifications (custom ringtone & background delivery)
 * - On iOS PWA / Web (16.4+): uses Web Push / Firebase Cloud Messaging (free & unlimited)
 */
export async function registerForPushNotifications(): Promise<{
  granted: boolean;
  platform: 'android-native' | 'web-pwa' | 'unsupported';
  token?: string;
  message: string;
}> {
  if (Capacitor.isNativePlatform()) {
    try {
      const perm = await PushNotifications.requestPermissions();
      if (perm.receive !== 'granted') {
        return {
          granted: false,
          platform: 'android-native',
          message: 'Notification permission denied in Android settings.'
        };
      }
      await PushNotifications.register();
      return new Promise((resolve) => {
        const timeout = setTimeout(() => {
          resolve({
            granted: true,
            platform: 'android-native',
            message: 'Native Android alerts enabled. Add google-services.json for remote FCM.'
          });
        }, 2500);

        PushNotifications.addListener('registration', (t) => {
          clearTimeout(timeout);
          resolve({
            granted: true,
            platform: 'android-native',
            token: t.value,
            message: 'Android FCM push notifications active!'
          });
        });
        PushNotifications.addListener('registrationError', () => {
          clearTimeout(timeout);
          resolve({
            granted: true,
            platform: 'android-native',
            message: 'Permission granted. Add google-services.json to receive background FCM.'
          });
        });
      });
    } catch {
      return {
        granted: false,
        platform: 'android-native',
        message: 'Native push setup failed. Check Capacitor Android configuration.'
      };
    }
  }

  if (typeof window === 'undefined' || !('Notification' in window)) {
    return {
      granted: false,
      platform: 'unsupported',
      message: 'On iPhone, tap Share → Add to Home Screen first to enable Web Push alerts.'
    };
  }

  try {
    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return {
        granted: false,
        platform: 'web-pwa',
        message: 'Browser notifications blocked. Allow them in site settings.'
      };
    }

    if (isFirebaseConfigured && import.meta.env.VITE_FIREBASE_VAPID_KEY) {
      const supported = await isSupported();
      if (supported) {
        const { app: fbApp } = getFirebaseServices();
        if (fbApp) {
          messaging = getMessaging(fbApp);
          const token = await getToken(messaging, {
            vapidKey: import.meta.env.VITE_FIREBASE_VAPID_KEY
          });
          return {
            granted: true,
            platform: 'web-pwa',
            token,
            message: 'Web Push & FCM connected successfully!'
          };
        }
      }
    }

    return {
      granted: true,
      platform: 'web-pwa',
      message: 'Live browser & PWA alerts enabled! Connect Firebase keys for remote background push.'
    };
  } catch {
    return {
      granted: false,
      platform: 'web-pwa',
      message: 'Could not enable notifications in this browser.'
    };
  }
}

export function showLocalBrowserNotification(title: string, body: string): void {
  if (typeof window === 'undefined' || !('Notification' in window)) return;
  if (Notification.permission !== 'granted') return;
  try {
    new Notification(title, {
      body,
      icon: '/icon.svg',
      badge: '/icon.svg'
    });
  } catch {
    // Fallback ignored when service worker required (e.g. mobile Chrome)
    if (navigator.serviceWorker?.ready) {
      navigator.serviceWorker.ready
        .then((reg) => reg.showNotification(title, { body, icon: '/icon.svg', badge: '/icon.svg' }))
        .catch(() => {});
    }
  }
}
