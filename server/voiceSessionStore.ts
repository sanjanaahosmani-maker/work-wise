import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { COLLECTIONS, getFirestoreInstance, isFirebaseEnabled } from './firebase.js';
import type { ExperienceLevel } from '../src/types.js';
import type {
  SpeechTurnMetrics,
  VoiceInterviewType,
  VoiceSessionReport,
} from '../src/utils/voiceMetrics.js';

export interface StoredVoiceTurn {
  id: number;
  sessionId: string;
  turnIndex: number;
  question: string;
  idealAnswer: string;
  isFollowUp: boolean;
  userAnswer: string | null;
  metrics: SpeechTurnMetrics | null;
  hasAudio: boolean;
  createdAt: string;
}

export interface StoredVoiceSession {
  id: string;
  userId?: string;
  userEmail?: string;
  role: string;
  interviewType: VoiceInterviewType;
  difficulty: ExperienceLevel;
  targetQuestions: number;
  consentGranted: boolean;
  saveRawAudio: boolean;
  status: 'active' | 'completed';
  createdAt: string;
  completedAt: string | null;
  turns: StoredVoiceTurn[];
  report: VoiceSessionReport | null;
}

function resolveDbPath(): string {
  const candidates =
    process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME
      ? [path.join(os.tmpdir(), 'intervyou-data')]
      : [path.resolve(process.cwd(), '.data'), path.join(os.tmpdir(), 'intervyou-data')];

  for (const dir of candidates) {
    try {
      if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
      }
      fs.accessSync(dir, fs.constants.W_OK);
      return path.join(dir, 'intervyou.db');
    } catch {
      // Try next writable location
    }
  }

  return ':memory:';
}

let dbInstance: DatabaseSync | null = null;

function getDb(): DatabaseSync {
  if (dbInstance) return dbInstance;
  const dbPath = resolveDbPath();
  const db = new DatabaseSync(dbPath);
  if (dbPath !== ':memory:') {
    try {
      db.exec('PRAGMA journal_mode = WAL;');
    } catch {
      // Fallback to default journal mode if WAL is unsupported
    }
  }
  db.exec(`
    CREATE TABLE IF NOT EXISTS voice_sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT,
      user_email TEXT,
      role TEXT NOT NULL,
      interview_type TEXT NOT NULL,
      difficulty TEXT NOT NULL,
      target_questions INTEGER NOT NULL,
      consent_granted INTEGER NOT NULL,
      save_raw_audio INTEGER NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL,
      completed_at TEXT,
      report_json TEXT
    );
    CREATE TABLE IF NOT EXISTS voice_turns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      session_id TEXT NOT NULL,
      turn_index INTEGER NOT NULL,
      question TEXT NOT NULL,
      ideal_answer TEXT NOT NULL,
      is_follow_up INTEGER NOT NULL DEFAULT 0,
      user_answer TEXT,
      metrics_json TEXT,
      has_audio INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      FOREIGN KEY (session_id) REFERENCES voice_sessions(id) ON DELETE CASCADE
    );
  `);

  try {
    db.exec('ALTER TABLE voice_sessions ADD COLUMN user_id TEXT;');
  } catch {
    // Column already exists
  }
  try {
    db.exec('ALTER TABLE voice_sessions ADD COLUMN user_email TEXT;');
  } catch {
    // Column already exists
  }
  dbInstance = db;
  return db;
}

export function createVoiceSession(params: {
  id: string;
  userId?: string;
  userEmail?: string;
  role: string;
  interviewType: VoiceInterviewType;
  difficulty: ExperienceLevel;
  targetQuestions: number;
  consentGranted: boolean;
  saveRawAudio: boolean;
  firstQuestion: string;
  firstIdealAnswer: string;
}): StoredVoiceSession {
  const db = getDb();
  const createdAt = new Date().toISOString();

  db.prepare(
    `INSERT INTO voice_sessions (
      id, user_id, user_email, role, interview_type, difficulty, target_questions,
      consent_granted, save_raw_audio, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?)`
  ).run(
    params.id,
    params.userId ?? null,
    params.userEmail ? params.userEmail.toLowerCase() : null,
    params.role,
    params.interviewType,
    params.difficulty,
    params.targetQuestions,
    params.consentGranted ? 1 : 0,
    params.saveRawAudio ? 1 : 0,
    createdAt
  );

  db.prepare(
    `INSERT INTO voice_turns (
      session_id, turn_index, question, ideal_answer, is_follow_up, created_at
    ) VALUES (?, 0, ?, ?, 0, ?)`
  ).run(params.id, params.firstQuestion, params.firstIdealAnswer, createdAt);

  return getVoiceSession(params.id)!;
}

export function getVoiceSession(sessionId: string): StoredVoiceSession | null {
  const db = getDb();
  const row = db
    .prepare(
      `SELECT id, user_id, user_email, role, interview_type, difficulty, target_questions,
              consent_granted, save_raw_audio, status, created_at, completed_at, report_json
       FROM voice_sessions WHERE id = ?`
    )
    .get(sessionId) as
    | {
        id: string;
        user_id: string | null;
        user_email: string | null;
        role: string;
        interview_type: VoiceInterviewType;
        difficulty: ExperienceLevel;
        target_questions: number;
        consent_granted: number;
        save_raw_audio: number;
        status: 'active' | 'completed';
        created_at: string;
        completed_at: string | null;
        report_json: string | null;
      }
    | undefined;

  if (!row) return null;

  const turnRows = db
    .prepare(
      `SELECT id, session_id, turn_index, question, ideal_answer, is_follow_up,
              user_answer, metrics_json, has_audio, created_at
       FROM voice_turns WHERE session_id = ? ORDER BY turn_index ASC`
    )
    .all(sessionId) as Array<{
    id: number;
    session_id: string;
    turn_index: number;
    question: string;
    ideal_answer: string;
    is_follow_up: number;
    user_answer: string | null;
    metrics_json: string | null;
    has_audio: number;
    created_at: string;
  }>;

  const turns: StoredVoiceTurn[] = turnRows.map((t) => ({
    id: t.id,
    sessionId: t.session_id,
    turnIndex: t.turn_index,
    question: t.question,
    idealAnswer: t.ideal_answer,
    isFollowUp: t.is_follow_up === 1,
    userAnswer: t.user_answer,
    metrics: t.metrics_json ? (JSON.parse(t.metrics_json) as SpeechTurnMetrics) : null,
    hasAudio: t.has_audio === 1,
    createdAt: t.created_at,
  }));

  return {
    id: row.id,
    ...(row.user_id ? { userId: row.user_id } : {}),
    ...(row.user_email ? { userEmail: row.user_email } : {}),
    role: row.role,
    interviewType: row.interview_type,
    difficulty: row.difficulty,
    targetQuestions: row.target_questions,
    consentGranted: row.consent_granted === 1,
    saveRawAudio: row.save_raw_audio === 1,
    status: row.status,
    createdAt: row.created_at,
    completedAt: row.completed_at,
    turns,
    report: row.report_json ? (JSON.parse(row.report_json) as VoiceSessionReport) : null,
  };
}

export function recordVoiceAnswerTurn(params: {
  sessionId: string;
  turnIndex: number;
  userAnswer: string;
  metrics: SpeechTurnMetrics;
  hasAudio: boolean;
}): void {
  const db = getDb();
  db.prepare(
    `UPDATE voice_turns
     SET user_answer = ?, metrics_json = ?, has_audio = ?
     WHERE session_id = ? AND turn_index = ?`
  ).run(
    params.userAnswer,
    JSON.stringify(params.metrics),
    params.hasAudio ? 1 : 0,
    params.sessionId,
    params.turnIndex
  );
}

export function appendVoiceQuestionTurn(params: {
  sessionId: string;
  turnIndex: number;
  question: string;
  idealAnswer: string;
  isFollowUp: boolean;
}): void {
  const db = getDb();
  db.prepare(
    `INSERT INTO voice_turns (
      session_id, turn_index, question, ideal_answer, is_follow_up, created_at
    ) VALUES (?, ?, ?, ?, ?, ?)`
  ).run(
    params.sessionId,
    params.turnIndex,
    params.question,
    params.idealAnswer,
    params.isFollowUp ? 1 : 0,
    new Date().toISOString()
  );
}

export function completeVoiceSession(
  sessionId: string,
  report: VoiceSessionReport
): void {
  const db = getDb();
  db.prepare(
    `UPDATE voice_sessions
     SET status = 'completed', completed_at = ?, report_json = ?
     WHERE id = ?`
  ).run(report.completedAt, JSON.stringify(report), sessionId);
}

export function listCompletedVoiceReports(limit = 20): VoiceSessionReport[] {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT report_json
       FROM voice_sessions
       WHERE status = 'completed' AND report_json IS NOT NULL
       ORDER BY completed_at DESC
       LIMIT ?`
    )
    .all(limit) as Array<{ report_json: string }>;

  const reports: VoiceSessionReport[] = [];
  for (const r of rows) {
    try {
      reports.push(JSON.parse(r.report_json) as VoiceSessionReport);
    } catch {
      // Ignore corrupted row
    }
  }
  return reports.reverse();
}

async function saveVoiceSessionToFirestore(session: StoredVoiceSession): Promise<void> {
  const db = getFirestoreInstance();
  if (!db) return;
  try {
    await db.collection(COLLECTIONS.VOICE_SESSIONS).doc(session.id).set(session);
  } catch (err) {
    console.error('[VoiceSessionStore] Failed to save session to Firestore:', err);
  }
}

export async function createVoiceSessionAsync(params: {
  id: string;
  userId?: string;
  userEmail?: string;
  role: string;
  interviewType: VoiceInterviewType;
  difficulty: ExperienceLevel;
  targetQuestions: number;
  consentGranted: boolean;
  saveRawAudio: boolean;
  firstQuestion: string;
  firstIdealAnswer: string;
}): Promise<StoredVoiceSession> {
  const session = createVoiceSession(params);
  const enriched: StoredVoiceSession = {
    ...session,
    ...(params.userId ? { userId: params.userId } : {}),
    ...(params.userEmail ? { userEmail: params.userEmail.toLowerCase() } : {}),
  };
  if (isFirebaseEnabled()) {
    await saveVoiceSessionToFirestore(enriched);
  }
  return enriched;
}

export async function getVoiceSessionAsync(
  sessionId: string
): Promise<StoredVoiceSession | null> {
  const local = getVoiceSession(sessionId);
  if (local) return local;

  const db = getFirestoreInstance();
  if (!db) return null;
  try {
    const doc = await db.collection(COLLECTIONS.VOICE_SESSIONS).doc(sessionId).get();
    if (!doc.exists) return null;
    return doc.data() as StoredVoiceSession;
  } catch (err) {
    console.error('[VoiceSessionStore] Failed to read session from Firestore:', err);
    return null;
  }
}

export async function recordVoiceAnswerTurnAsync(params: {
  sessionId: string;
  turnIndex: number;
  userAnswer: string;
  metrics: SpeechTurnMetrics;
  hasAudio: boolean;
}): Promise<void> {
  if (getVoiceSession(params.sessionId)) {
    recordVoiceAnswerTurn(params);
  }
  if (!isFirebaseEnabled()) return;
  const session = await getVoiceSessionAsync(params.sessionId);
  if (!session) return;
  const updatedTurns = session.turns.map((t) =>
    t.turnIndex === params.turnIndex
      ? { ...t, userAnswer: params.userAnswer, metrics: params.metrics, hasAudio: params.hasAudio }
      : t
  );
  await saveVoiceSessionToFirestore({ ...session, turns: updatedTurns });
}

export async function appendVoiceQuestionTurnAsync(params: {
  sessionId: string;
  turnIndex: number;
  question: string;
  idealAnswer: string;
  isFollowUp: boolean;
}): Promise<void> {
  if (getVoiceSession(params.sessionId)) {
    appendVoiceQuestionTurn(params);
  }
  if (!isFirebaseEnabled()) return;
  const session = await getVoiceSessionAsync(params.sessionId);
  if (!session) return;
  const nextTurn: StoredVoiceTurn = {
    id: params.turnIndex + 1,
    sessionId: params.sessionId,
    turnIndex: params.turnIndex,
    question: params.question,
    idealAnswer: params.idealAnswer,
    isFollowUp: params.isFollowUp,
    userAnswer: null,
    metrics: null,
    hasAudio: false,
    createdAt: new Date().toISOString(),
  };
  const exists = session.turns.some((t) => t.turnIndex === params.turnIndex);
  const updatedTurns = exists
    ? session.turns.map((t) => (t.turnIndex === params.turnIndex ? nextTurn : t))
    : [...session.turns, nextTurn];
  await saveVoiceSessionToFirestore({ ...session, turns: updatedTurns });
}

export async function completeVoiceSessionAsync(
  sessionId: string,
  report: VoiceSessionReport
): Promise<void> {
  if (getVoiceSession(sessionId)) {
    completeVoiceSession(sessionId, report);
  }
  if (!isFirebaseEnabled()) return;
  const session = await getVoiceSessionAsync(sessionId);
  if (!session) return;
  await saveVoiceSessionToFirestore({
    ...session,
    status: 'completed',
    completedAt: report.completedAt,
    report,
  });
}

export async function listCompletedVoiceReportsAsync(
  limit = 20,
  userId?: string,
  userEmail?: string
): Promise<VoiceSessionReport[]> {
  if (!userId && !userEmail) {
    return [];
  }
  const sessions = await listCompletedVoiceSessionsAsync(userId, userEmail);
  const reports = sessions
    .map((s) => s.report)
    .filter((r): r is VoiceSessionReport => Boolean(r));
  reports.sort((a, b) => (a.completedAt || '').localeCompare(b.completedAt || ''));
  return reports.slice(-limit);
}

export async function listCompletedVoiceSessionsAsync(
  userId?: string,
  userEmail?: string
): Promise<StoredVoiceSession[]> {
  const targetEmail = userEmail?.trim().toLowerCase();
  const byId = new Map<string, StoredVoiceSession>();

  const dbLocal = getDb();
  const localIds = dbLocal
    .prepare(`SELECT id FROM voice_sessions WHERE status = 'completed' AND report_json IS NOT NULL`)
    .all() as Array<{ id: string }>;
  for (const row of localIds) {
    const s = getVoiceSession(row.id);
    if (s && s.report) byId.set(s.id, s);
  }

  if (isFirebaseEnabled()) {
    const db = getFirestoreInstance();
    if (db) {
      try {
        const snap = await db
          .collection(COLLECTIONS.VOICE_SESSIONS)
          .where('status', '==', 'completed')
          .get();
        snap.forEach((doc) => {
          const data = doc.data() as StoredVoiceSession;
          if (data.report) {
            byId.set(data.id, data);
          }
        });
      } catch (err) {
        console.error('[VoiceSessionStore] Failed to list completed sessions from Firestore:', err);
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
