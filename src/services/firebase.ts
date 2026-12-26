import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider, signInWithPopup, signOut, Auth, User } from 'firebase/auth';
import { getFirestore, Firestore } from 'firebase/firestore';

export interface FirebaseConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  storageBucket: string;
  messagingSenderId: string;
  appId: string;
}

export const getSavedFirebaseConfig = (): FirebaseConfig | null => {
  const envConfig: FirebaseConfig = {
    apiKey: import.meta.env.VITE_FIREBASE_API_KEY || '',
    authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN || '',
    projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID || '',
    storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET || '',
    messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID || '',
    appId: import.meta.env.VITE_FIREBASE_APP_ID || ''
  };

  if (envConfig.apiKey && envConfig.projectId) {
    return envConfig;
  }

  try {
    const custom = localStorage.getItem('custom_firebase_config');
    if (custom) {
      const parsed = JSON.parse(custom);
      if (parsed.apiKey && parsed.projectId) {
        return parsed;
      }
    }
  } catch (e) {
    console.warn('Failed to parse custom firebase config:', e);
  }

  return null;
};

export const saveCustomFirebaseConfig = (config: FirebaseConfig | null): void => {
  if (config) {
    localStorage.setItem('custom_firebase_config', JSON.stringify(config));
  } else {
    localStorage.removeItem('custom_firebase_config');
  }
};

let app: FirebaseApp | null = null;
let auth: Auth | null = null;
let db: Firestore | null = null;

export const initFirebase = (): { auth: Auth | null; db: Firestore | null } => {
  const config = getSavedFirebaseConfig();
  if (!config || !config.apiKey) {
    return { auth: null, db: null };
  }

  try {
    if (!getApps().length) {
      app = initializeApp(config);
    } else {
      app = getApp();
    }
    auth = getAuth(app);
    db = getFirestore(app);
  } catch (err) {
    console.warn('Firebase initialization error:', err);
    auth = null;
    db = null;
  }

  return { auth, db };
};

export const getFirebaseAuth = (): Auth | null => {
  if (!auth) initFirebase();
  return auth;
};

export const getFirebaseDb = (): Firestore | null => {
  if (!db) initFirebase();
  return db;
};

export const loginWithGoogle = async (): Promise<User | null> => {
  const authInstance = getFirebaseAuth();
  if (!authInstance) {
    throw new Error('Please configure Firebase in "AI Engine & Cloud Settings" or set VITE_FIREBASE environment variables first.');
  }

  const googleProvider = new GoogleAuthProvider();
  googleProvider.setCustomParameters({ prompt: 'select_account' });
  const result = await signInWithPopup(authInstance, googleProvider);
  return result.user;
};

export const logoutUser = async (): Promise<void> => {
  const authInstance = getFirebaseAuth();
  if (authInstance) {
    await signOut(authInstance);
  }
};
