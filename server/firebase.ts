import { cert, getApps, initializeApp } from 'firebase-admin/app';
import { getFirestore } from 'firebase-admin/firestore';

let firebaseApp: ReturnType<typeof initializeApp> | null = null;
let firestore: ReturnType<typeof getFirestore> | null = null;
let isFirebaseInitialized = false;

export interface FirebaseConfig {
  projectId: string;
  clientEmail: string;
  privateKey: string;
}

function parseFirebaseConfig(): FirebaseConfig | null {
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL;
  const privateKey = process.env.FIREBASE_PRIVATE_KEY;

  if (!projectId || !clientEmail || !privateKey) {
    return null;
  }

  // Handle private key with escaped newlines
  const formattedPrivateKey = privateKey.replace(/\\n/g, '\n');

  return { projectId, clientEmail, privateKey: formattedPrivateKey };
}

export function initializeFirebase(): boolean {
  if (isFirebaseInitialized) return true;

  const config = parseFirebaseConfig();
  if (!config) {
    console.log('[Firebase] No Firebase configuration found. Using in-memory storage fallback.');
    return false;
  }

  try {
    if (getApps().length === 0) {
      firebaseApp = initializeApp({
        credential: cert({
          projectId: config.projectId,
          clientEmail: config.clientEmail,
          privateKey: config.privateKey,
        }),
      });
    } else {
      firebaseApp = getApps()[0];
    }

    firestore = getFirestore(firebaseApp);
    try {
      firestore.settings({ ignoreUndefinedProperties: true });
    } catch {
      // Ignore if settings were already applied
    }
    isFirebaseInitialized = true;
    console.log('[Firebase] Initialized successfully');
    return true;
  } catch (error) {
    console.error('[Firebase] Initialization failed:', error);
    isFirebaseInitialized = false;
    return false;
  }
}

export function getFirestoreInstance(): ReturnType<typeof getFirestore> | null {
  if (!isFirebaseInitialized) {
    initializeFirebase();
  }
  return firestore;
}

export function isFirebaseEnabled(): boolean {
  return isFirebaseInitialized && firestore !== null;
}

// Collection names
export const COLLECTIONS = {
  USERS: 'users',
  MOCK_SESSIONS: 'mockSessions',
  VOICE_SESSIONS: 'voiceSessions',
  USER_PROFILES: 'userProfiles',
  WORKSPACE_STATS: 'workspaceStats',
} as const;