import crypto from 'node:crypto';
import { getFirestoreInstance, isFirebaseEnabled, COLLECTIONS } from './firebase.js';
import type { ExperienceLevel, InterviewQuestion, MockFeedbackEntry } from '../src/types.js';

export interface MockSession {
  id: string;
  userId?: string;
  userEmail?: string;
  role: string;
  experience_level: ExperienceLevel;
  domain: string;
  questions: InterviewQuestion[];
  current_question_index: number;
  feedback: MockFeedbackEntry[];
  created_at: string;
  completed_at?: string;
  status: 'active' | 'completed';
}

// In-memory fallback (original implementation)
const mockSessions = new Map<string, MockSession>();

async function saveSessionToFirestore(session: MockSession): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;

  try {
    await db.collection(COLLECTIONS.MOCK_SESSIONS).doc(session.id).set(session);
  } catch (error) {
    console.error('[FirebaseMockStore] Error saving session:', error);
    throw error;
  }
}

async function getSessionFromFirestore(sessionId: string): Promise<MockSession | null> {
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const doc = await db.collection(COLLECTIONS.MOCK_SESSIONS).doc(sessionId).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() } as MockSession;
  } catch (error) {
    console.error('[FirebaseMockStore] Error fetching session:', error);
    return null;
  }
}

async function deleteSessionFromFirestore(sessionId: string): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;

  try {
    await db.collection(COLLECTIONS.MOCK_SESSIONS).doc(sessionId).delete();
  } catch (error) {
    console.error('[FirebaseMockStore] Error deleting session:', error);
  }
}

// Synchronous API (backward compatible with original server.ts)
export function createMockSession(session: MockSession): void {
  mockSessions.set(session.id, session);

  if (isFirebaseEnabled()) {
    saveSessionToFirestore(session).catch((err) => {
      console.error('[FirebaseMockStore] Failed to save session to Firestore:', err);
    });
  }
}

export function getMockSession(sessionId: string): MockSession | undefined {
  return mockSessions.get(sessionId);
}

export function updateMockSession(sessionId: string, updates: Partial<MockSession>): MockSession | null {
  const session = mockSessions.get(sessionId);
  if (!session) return null;

  const updated = { ...session, ...updates };
  mockSessions.set(sessionId, updated);

  if (isFirebaseEnabled()) {
    saveSessionToFirestore(updated).catch((err) => {
      console.error('[FirebaseMockStore] Failed to update session in Firestore:', err);
    });
  }

  return updated;
}

export function deleteMockSession(sessionId: string): boolean {
  const result = mockSessions.delete(sessionId);

  if (isFirebaseEnabled()) {
    deleteSessionFromFirestore(sessionId).catch((err) => {
      console.error('[FirebaseMockStore] Failed to delete session from Firestore:', err);
    });
  }

  return result;
}

export function listMockSessions(): MockSession[] {
  return Array.from(mockSessions.values());
}

// Async API for direct Firestore operations
export async function createMockSessionAsync(session: MockSession): Promise<void> {
  mockSessions.set(session.id, session);

  if (isFirebaseEnabled()) {
    await saveSessionToFirestore(session);
  }
}

export async function getMockSessionAsync(sessionId: string): Promise<MockSession | null> {
  // Check in-memory first
  const inMemory = mockSessions.get(sessionId);
  if (inMemory) return inMemory;

  // Check Firestore
  if (isFirebaseEnabled()) {
    const session = await getSessionFromFirestore(sessionId);
    if (session) {
      mockSessions.set(sessionId, session);
    }
    return session;
  }

  return null;
}

export async function updateMockSessionAsync(
  sessionId: string,
  updates: Partial<MockSession>
): Promise<MockSession | null> {
  const session = mockSessions.get(sessionId);
  if (!session) {
    // Try Firestore
    if (isFirebaseEnabled()) {
      const fsSession = await getSessionFromFirestore(sessionId);
      if (fsSession) {
        const updated = { ...fsSession, ...updates };
        mockSessions.set(sessionId, updated);
        await saveSessionToFirestore(updated);
        return updated;
      }
    }
    return null;
  }

  const updated = { ...session, ...updates };
  mockSessions.set(sessionId, updated);

  if (isFirebaseEnabled()) {
    await saveSessionToFirestore(updated);
  }

  return updated;
}

export async function deleteMockSessionAsync(sessionId: string): Promise<boolean> {
  const result = mockSessions.delete(sessionId);

  if (isFirebaseEnabled()) {
    await deleteSessionFromFirestore(sessionId);
  }

  return result;
}

// Helper to create a new mock session with generated ID
export function createNewMockSession(params: {
  role: string;
  experience_level: ExperienceLevel;
  domain: string;
  questions: InterviewQuestion[];
}): MockSession {
  const sessionId = crypto.randomUUID();
  const session: MockSession = {
    id: sessionId,
    role: params.role,
    experience_level: params.experience_level,
    domain: params.domain,
    questions: params.questions,
    current_question_index: 0,
    feedback: [],
    created_at: new Date().toISOString(),
    status: 'active',
  };

  createMockSession(session);
  return session;
}

export async function createNewMockSessionAsync(params: {
  userId?: string;
  userEmail?: string;
  role: string;
  experience_level: ExperienceLevel;
  domain: string;
  questions: InterviewQuestion[];
}): Promise<MockSession> {
  const sessionId = crypto.randomUUID();
  const session: MockSession = {
    id: sessionId,
    ...(params.userId ? { userId: params.userId } : {}),
    ...(params.userEmail ? { userEmail: params.userEmail.toLowerCase() } : {}),
    role: params.role,
    experience_level: params.experience_level,
    domain: params.domain,
    questions: params.questions,
    current_question_index: 0,
    feedback: [],
    created_at: new Date().toISOString(),
    status: 'active',
  };

  await createMockSessionAsync(session);
  return session;
}

export async function listCompletedMockSessionsAsync(
  userId?: string,
  userEmail?: string
): Promise<MockSession[]> {
  const targetEmail = userEmail?.trim().toLowerCase();
  const byId = new Map<string, MockSession>();

  for (const s of mockSessions.values()) {
    if (s.status === 'completed') {
      byId.set(s.id, s);
    }
  }

  if (isFirebaseEnabled()) {
    const db = getFirestoreInstance();
    if (db) {
      try {
        const snap = await db
          .collection(COLLECTIONS.MOCK_SESSIONS)
          .where('status', '==', 'completed')
          .get();
        snap.forEach((doc) => {
          const data = { id: doc.id, ...doc.data() } as MockSession;
          byId.set(data.id, data);
        });
      } catch (err) {
        console.error('[FirebaseMockStore] Failed to list completed mock sessions:', err);
      }
    }
  }

  return Array.from(byId.values()).filter((s) => {
    if (!userId && !targetEmail) return false;
    if (userId && s.userId) return s.userId === userId;
    if (targetEmail && s.userEmail) return s.userEmail === targetEmail;
    return false;
  });
}