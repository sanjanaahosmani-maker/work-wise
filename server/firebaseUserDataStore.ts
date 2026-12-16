import { getFirestoreInstance, isFirebaseEnabled, COLLECTIONS } from './firebase.js';
import type { UserProfileDetails, WorkspaceStats } from '../src/types.js';

const DEFAULT_STATS: WorkspaceStats = {
  resumesBuilt: 0,
  atsChecksRun: 0,
  questionsPracticed: 0,
  topicsStudied: [],
  mockSessionsCompleted: 0,
  lastAtsScore: null,
  lastMockScore: null,
};

// In-memory fallback
const userProfiles = new Map<string, UserProfileDetails>();
const workspaceStats = new Map<string, WorkspaceStats>();

function getProfileKey(userEmail: string): string {
  return `workwise_user_profile_v1_${userEmail.toLowerCase()}`;
}

function getStatsKey(userEmail: string): string {
  return `ai_interview_prep_suite_stats_v1_${userEmail.toLowerCase()}`;
}

// Firestore helpers
async function saveProfileToFirestore(userEmail: string, profile: UserProfileDetails): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;

  try {
    await db.collection(COLLECTIONS.USER_PROFILES).doc(userEmail.toLowerCase()).set(profile);
  } catch (error) {
    console.error('[FirebaseUserData] Error saving profile:', error);
    throw error;
  }
}

async function getProfileFromFirestore(userEmail: string): Promise<UserProfileDetails | null> {
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const doc = await db.collection(COLLECTIONS.USER_PROFILES).doc(userEmail.toLowerCase()).get();
    if (!doc.exists) return null;
    return doc.data() as UserProfileDetails;
  } catch (error) {
    console.error('[FirebaseUserData] Error fetching profile:', error);
    return null;
  }
}

async function saveStatsToFirestore(userEmail: string, stats: WorkspaceStats): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;

  try {
    await db.collection(COLLECTIONS.WORKSPACE_STATS).doc(userEmail.toLowerCase()).set(stats);
  } catch (error) {
    console.error('[FirebaseUserData] Error saving stats:', error);
    throw error;
  }
}

async function getStatsFromFirestore(userEmail: string): Promise<WorkspaceStats | null> {
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const doc = await db.collection(COLLECTIONS.WORKSPACE_STATS).doc(userEmail.toLowerCase()).get();
    if (!doc.exists) return null;
    return doc.data() as WorkspaceStats;
  } catch (error) {
    console.error('[FirebaseUserData] Error fetching stats:', error);
    return null;
  }
}

// Synchronous API (for backward compatibility with localStorage-like behavior)
export function saveUserProfile(userEmail: string, profile: UserProfileDetails): void {
  const key = getProfileKey(userEmail);
  userProfiles.set(key, profile);

  if (isFirebaseEnabled()) {
    saveProfileToFirestore(userEmail, profile).catch((err) => {
      console.error('[FirebaseUserData] Failed to save profile to Firestore:', err);
    });
  }
}

export function getUserProfile(userEmail: string): UserProfileDetails | null {
  const key = getProfileKey(userEmail);
  return userProfiles.get(key) || null;
}

export function saveWorkspaceStats(userEmail: string, stats: WorkspaceStats): void {
  const key = getStatsKey(userEmail);
  workspaceStats.set(key, stats);

  if (isFirebaseEnabled()) {
    saveStatsToFirestore(userEmail, stats).catch((err) => {
      console.error('[FirebaseUserData] Failed to save stats to Firestore:', err);
    });
  }
}

export function getWorkspaceStats(userEmail: string): WorkspaceStats {
  const key = getStatsKey(userEmail);
  return workspaceStats.get(key) || DEFAULT_STATS;
}

// Async API for direct Firestore operations
export async function saveUserProfileAsync(userEmail: string, profile: UserProfileDetails): Promise<void> {
  const key = getProfileKey(userEmail);
  userProfiles.set(key, profile);

  if (isFirebaseEnabled()) {
    await saveProfileToFirestore(userEmail, profile);
  }
}

export async function getUserProfileAsync(userEmail: string): Promise<UserProfileDetails | null> {
  const key = getProfileKey(userEmail);
  const inMemory = userProfiles.get(key);
  if (inMemory) return inMemory;

  if (isFirebaseEnabled()) {
    const profile = await getProfileFromFirestore(userEmail);
    if (profile) {
      userProfiles.set(key, profile);
    }
    return profile;
  }

  return null;
}

export async function saveWorkspaceStatsAsync(userEmail: string, stats: WorkspaceStats): Promise<void> {
  const key = getStatsKey(userEmail);
  workspaceStats.set(key, stats);

  if (isFirebaseEnabled()) {
    await saveStatsToFirestore(userEmail, stats);
  }
}

export async function getWorkspaceStatsAsync(userEmail: string): Promise<WorkspaceStats> {
  const key = getStatsKey(userEmail);
  const inMemory = workspaceStats.get(key);
  if (inMemory) return inMemory;

  if (isFirebaseEnabled()) {
    const stats = await getStatsFromFirestore(userEmail);
    if (stats) {
      workspaceStats.set(key, stats);
      return stats;
    }
  }

  return DEFAULT_STATS;
}