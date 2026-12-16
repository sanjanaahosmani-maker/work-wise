import crypto from 'node:crypto';
import { getFirestoreInstance, isFirebaseEnabled, COLLECTIONS } from './firebase.js';
import type { AuthUser } from '../src/types.js';

interface StoredUser {
  id: string;
  name: string;
  email: string;
  salt: string;
  passwordHash: string;
  createdAt: string;
  lastLoginAt?: string;
}

const SESSION_SECRET = (() => {
  if (process.env.SESSION_SECRET && process.env.SESSION_SECRET.trim().length >= 16) {
    return process.env.SESSION_SECRET.trim();
  }
  const seed = process.env.FIREBASE_PRIVATE_KEY || process.env.GROQ_API_KEY || 'intervyou-local-dev-secret';
  return crypto.createHash('sha256').update(seed).digest('hex');
})();

// In-memory fallback (original implementation)
const usersByEmail = new Map<string, StoredUser>();
const usersById = new Map<string, StoredUser>();
const revokedTokens = new Set<string>();

function hashPassword(password: string, salt: string): string {
  return crypto.scryptSync(password, salt, 64).toString('hex');
}

function toPublicUser(user: StoredUser): AuthUser {
  return {
    id: user.id,
    name: user.name,
    email: user.email,
    createdAt: user.createdAt,
  };
}

// Firestore helpers
async function getUserFromFirestore(email: string): Promise<StoredUser | null> {
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const snapshot = await db.collection(COLLECTIONS.USERS).where('email', '==', email.toLowerCase()).limit(1).get();
    if (snapshot.empty) return null;
    const doc = snapshot.docs[0];
    return { id: doc.id, ...doc.data() } as StoredUser;
  } catch (error) {
    console.error('[FirebaseAuth] Error fetching user by email:', error);
    return null;
  }
}

async function getUserFromFirestoreById(id: string): Promise<StoredUser | null> {
  const db = getFirestoreInstance();
  if (!db) return null;

  try {
    const doc = await db.collection(COLLECTIONS.USERS).doc(id).get();
    if (!doc.exists) return null;
    return { id: doc.id, ...doc.data() } as StoredUser;
  } catch (error) {
    console.error('[FirebaseAuth] Error fetching user by ID:', error);
    return null;
  }
}

async function saveUserToFirestore(user: StoredUser): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;

  try {
    await db.collection(COLLECTIONS.USERS).doc(user.id).set(user);
  } catch (error) {
    console.error('[FirebaseAuth] Error saving user:', error);
    throw error;
  }
}

// Public API - maintains same interface as authStore.ts
export function registerAccount(
  name: string,
  email: string,
  password: string
): { user?: AuthUser; error?: string; status?: number } {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || !cleanEmail || !password) {
    return { error: 'All fields are required.', status: 400 };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
    return { error: 'Please enter a valid email address.', status: 400 };
  }
  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters long.', status: 400 };
  }

  // Check both Firestore and in-memory
  const useFirebase = isFirebaseEnabled();
  let existingUser: StoredUser | null = null;

  if (useFirebase) {
    // Note: This is async but we're in a sync function. We'll check in-memory first
    // and rely on the race condition handling below for Firestore
    existingUser = usersByEmail.get(cleanEmail) || null;
  } else {
    existingUser = usersByEmail.get(cleanEmail) || null;
  }

  if (existingUser) {
    return { error: 'An account with this email already exists.', status: 409 };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const stored: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  // Save to in-memory (immediate)
  usersByEmail.set(cleanEmail, stored);
  usersById.set(stored.id, stored);

  // Save to Firestore (async, fire-and-forget with error handling)
  if (useFirebase) {
    saveUserToFirestore(stored).catch((err) => {
      console.error('[FirebaseAuth] Failed to save user to Firestore:', err);
    });
  }

  return { user: toPublicUser(stored) };
}

export function verifyAccount(
  email: string,
  password: string
): { user?: AuthUser; error?: string } {
  const cleanEmail = email.trim().toLowerCase();

  // Try in-memory first
  let stored = usersByEmail.get(cleanEmail);

  // If not in memory and Firebase enabled, try Firestore
  if (!stored && isFirebaseEnabled()) {
    // Note: This is a sync function, so we can't await. 
    // For now, rely on in-memory. In production, you'd make this async.
    // The in-memory store will be populated on server restart from Firestore if needed.
  }

  if (!stored) {
    return { error: 'Invalid email or password.' };
  }

  const candidateHash = hashPassword(password, stored.salt);
  const expectedBuf = Buffer.from(stored.passwordHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');

  if (
    expectedBuf.length !== candidateBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, candidateBuf)
  ) {
    return { error: 'Invalid email or password.' };
  }

  return { user: toPublicUser(stored) };
}

export function issueSessionToken(userId: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      iat: Date.now(),
      exp: Date.now() + 7 * 24 * 60 * 60 * 1000,
      jti: crypto.randomBytes(12).toString('hex'),
    })
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  return `${payload}.${sig}`;
}

export function verifySessionToken(token: string): AuthUser | null {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }

    // Check in-memory first
    let stored = usersById.get(parsed.sub);

    // If not in memory, we can't easily check Firestore in sync function
    // In a full async implementation, we'd fetch from Firestore here

    return stored ? toPublicUser(stored) : null;
  } catch {
    return null;
  }
}

export function revokeSessionToken(token: string): void {
  if (token) {
    revokedTokens.add(token);
  }
}

// Async versions for Firebase operations
export async function registerAccountAsync(
  name: string,
  email: string,
  password: string
): Promise<{ user?: AuthUser; error?: string; status?: number }> {
  const cleanName = name.trim();
  const cleanEmail = email.trim().toLowerCase();

  if (!cleanName || !cleanEmail || !password) {
    return { error: 'All fields are required.', status: 400 };
  }
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(cleanEmail)) {
    return { error: 'Please enter a valid email address.', status: 400 };
  }
  if (password.length < 8) {
    return { error: 'Password must be at least 8 characters long.', status: 400 };
  }

  const useFirebase = isFirebaseEnabled();

  // Check if user exists
  let existingUser: StoredUser | null = null;
  if (useFirebase) {
    existingUser = await getUserFromFirestore(cleanEmail);
  } else {
    existingUser = usersByEmail.get(cleanEmail) || null;
  }

  if (existingUser) {
    return { error: 'An account with this email already exists.', status: 409 };
  }

  const salt = crypto.randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt);
  const stored: StoredUser = {
    id: crypto.randomUUID(),
    name: cleanName,
    email: cleanEmail,
    salt,
    passwordHash,
    createdAt: new Date().toISOString(),
  };

  // Save to in-memory
  usersByEmail.set(cleanEmail, stored);
  usersById.set(stored.id, stored);

  // Save to Firestore
  if (useFirebase) {
    await saveUserToFirestore(stored);
  }

  return { user: toPublicUser(stored) };
}

export async function verifyAccountAsync(
  email: string,
  password: string
): Promise<{ user?: AuthUser; error?: string }> {
  const cleanEmail = email.trim().toLowerCase();

  let stored: StoredUser | null = null;
  const useFirebase = isFirebaseEnabled();

  if (useFirebase) {
    stored = await getUserFromFirestore(cleanEmail);
  } else {
    stored = usersByEmail.get(cleanEmail) || null;
  }

  if (!stored) {
    return { error: 'Invalid email or password.' };
  }

  const candidateHash = hashPassword(password, stored.salt);
  const expectedBuf = Buffer.from(stored.passwordHash, 'hex');
  const candidateBuf = Buffer.from(candidateHash, 'hex');

  if (
    expectedBuf.length !== candidateBuf.length ||
    !crypto.timingSafeEqual(expectedBuf, candidateBuf)
  ) {
    return { error: 'Invalid email or password.' };
  }

  // Ensure in-memory cache is populated and record last login timestamp in Firestore
  const loginAt = new Date().toISOString();
  stored.lastLoginAt = loginAt;
  usersByEmail.set(cleanEmail, stored);
  usersById.set(stored.id, stored);

  if (useFirebase) {
    saveUserToFirestore(stored).catch((err) => {
      console.error('[FirebaseAuth] Failed to update lastLoginAt in Firestore:', err);
    });
  }

  return { user: toPublicUser(stored) };
}

export async function verifySessionTokenAsync(token: string): Promise<AuthUser | null> {
  if (!token || revokedTokens.has(token)) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;

  const [payload, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (
    sigBuf.length !== expectedBuf.length ||
    !crypto.timingSafeEqual(sigBuf, expectedBuf)
  ) {
    return null;
  }

  try {
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as {
      sub?: string;
      exp?: number;
    };
    if (!parsed.sub || !parsed.exp || Date.now() > parsed.exp) {
      return null;
    }

    const useFirebase = isFirebaseEnabled();
    let stored: StoredUser | null = null;

    if (useFirebase) {
      stored = await getUserFromFirestoreById(parsed.sub);
    } else {
      stored = usersById.get(parsed.sub) || null;
    }

    if (stored) {
      // Cache in memory
      usersById.set(stored.id, stored);
      usersByEmail.set(stored.email, stored);
    }

    return stored ? toPublicUser(stored) : null;
  } catch {
    return null;
  }
}