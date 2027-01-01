import { ChatSession, DocumentData, ExamData, UserExamAttempt } from '../types';

const STORAGE_PREFIX = 'mcq_app_';
let activeUserId: string = 'guest';

// Storage Key Helper
const getUserKey = (key: string): string => {
  return `${STORAGE_PREFIX}${activeUserId}_${key}`;
};

const getParsedItem = <T>(key: string, defaultValue: T): T => {
  try {
    const userKey = getUserKey(key);
    let item = localStorage.getItem(userKey);
    
    // Auto-migrate legacy storage keys if guest has no data yet
    if (!item && activeUserId === 'guest') {
      const legacyKey = `mcq_platform_${key === 'docs' ? 'documents' : key}`;
      const legacyItem = localStorage.getItem(legacyKey);
      if (legacyItem) {
        item = legacyItem;
        localStorage.setItem(userKey, legacyItem);
      }
    }

    return item ? JSON.parse(item) : defaultValue;
  } catch (error) {
    console.error(`Error parsing ${key} from localStorage`, error);
    return defaultValue;
  }
};

const setItem = <T>(key: string, value: T): void => {
  try {
    localStorage.setItem(getUserKey(key), JSON.stringify(value));
  } catch (error) {
    console.warn(`localStorage quota notice for ${key}`);
  }
};

// In-memory runtime cache (holds full file data without 5MB quota limits)
let inMemoryDocs: Record<string, DocumentData> = getParsedItem<Record<string, DocumentData>>('docs', {});
let inMemorySessions: Record<string, ChatSession> = getParsedItem<Record<string, ChatSession>>('sessions', {});
let inMemoryExams: Record<string, ExamData> = getParsedItem<Record<string, ExamData>>('exams', {});
let inMemoryAttempts: Record<string, UserExamAttempt> = getParsedItem<Record<string, UserExamAttempt>>('attempts', {});

export const setActiveStorageUser = (uid: string | null): void => {
  activeUserId = uid || 'guest';
  inMemoryDocs = getParsedItem<Record<string, DocumentData>>('docs', {});
  inMemorySessions = getParsedItem<Record<string, ChatSession>>('sessions', {});
  inMemoryExams = getParsedItem<Record<string, ExamData>>('exams', {});
  inMemoryAttempts = getParsedItem<Record<string, UserExamAttempt>>('attempts', {});
};

// Documents
export const saveDocument = (docItem: DocumentData) => {
  // Always keep full document and binary/base64 in memory
  inMemoryDocs[docItem.id] = docItem;

  // Lightweight version for localStorage to prevent quota overflow
  const lightweightDoc: DocumentData = {
    id: docItem.id,
    name: docItem.name,
    ...(docItem.mimeType ? { mimeType: docItem.mimeType } : {}),
    ...(typeof docItem.sizeBytes === 'number' ? { sizeBytes: docItem.sizeBytes } : {}),
    ...(docItem.textContent ? { textContent: docItem.textContent.substring(0, 10000) } : {}),
    ...(docItem.fileData?.fileUri
      ? {
          fileData: {
            mimeType: docItem.fileData.mimeType,
            fileUri: docItem.fileData.fileUri
          }
        }
      : {}),
    ...(typeof docItem.pageCount === 'number' ? { pageCount: docItem.pageCount } : {}),
    extractedAt: docItem.extractedAt
  };

  const docs = getParsedItem<Record<string, DocumentData>>('docs', {});
  setItem('docs', { ...docs, [docItem.id]: lightweightDoc });
};

/**
 * Returns all document IDs linked to a chat session, supporting both
 * the new multi-document `documentIds` array and legacy `documentId`.
 */
export const getSessionDocumentIds = (session: ChatSession | null | undefined): string[] => {
  if (!session) return [];
  const ids: string[] = [];
  if (Array.isArray(session.documentIds)) {
    for (const id of session.documentIds) {
      if (id && !ids.includes(id)) ids.push(id);
    }
  }
  if (session.documentId && !ids.includes(session.documentId)) {
    ids.push(session.documentId);
  }
  return ids;
};

export const getDocument = (id: string): DocumentData | null => {
  if (inMemoryDocs[id]) {
    return inMemoryDocs[id];
  }
  const docs = getDocuments();
  return docs[id] || null;
};

export const getDocuments = (): Record<string, DocumentData> => {
  if (inMemoryDocs && Object.keys(inMemoryDocs).length > 0) {
    return inMemoryDocs;
  }
  return getParsedItem<Record<string, DocumentData>>('docs', {});
};

// Sessions
export const saveSession = (session: ChatSession) => {
  inMemorySessions[session.id] = session;
  const sessions = getSessions();
  setItem('sessions', { ...sessions, [session.id]: session });
};

export const getSession = (id: string): ChatSession | null => {
  if (inMemorySessions[id]) return inMemorySessions[id];
  const sessions = getSessions();
  return sessions[id] || null;
};

export const getSessions = (): Record<string, ChatSession> => {
  if (inMemorySessions && Object.keys(inMemorySessions).length > 0) {
    return inMemorySessions;
  }
  return getParsedItem<Record<string, ChatSession>>('sessions', {});
};

export const deleteSession = (id: string) => {
  delete inMemorySessions[id];
  const sessions = getSessions();
  delete sessions[id];
  setItem('sessions', sessions);
};

// Exams
export const saveExam = (exam: ExamData) => {
  inMemoryExams[exam.id] = exam;
  const exams = getExams();
  setItem('exams', { ...exams, [exam.id]: exam });
};

export const getExam = (id: string): ExamData | null => {
  if (inMemoryExams[id]) return inMemoryExams[id];
  const exams = getExams();
  return exams[id] || null;
};

export const getExams = (): Record<string, ExamData> => {
  if (inMemoryExams && Object.keys(inMemoryExams).length > 0) {
    return inMemoryExams;
  }
  return getParsedItem<Record<string, ExamData>>('exams', {});
};

// Attempts
export const saveAttempt = (attempt: UserExamAttempt) => {
  inMemoryAttempts[attempt.id] = attempt;
  const attempts = getAttempts();
  setItem('attempts', { ...attempts, [attempt.id]: attempt });
};

export const getAttempt = (id: string): UserExamAttempt | null => {
  if (inMemoryAttempts[id]) return inMemoryAttempts[id];
  const attempts = getAttempts();
  return attempts[id] || null;
};

export const getAttempts = (): Record<string, UserExamAttempt> => {
  if (inMemoryAttempts && Object.keys(inMemoryAttempts).length > 0) {
    return inMemoryAttempts;
  }
  return getParsedItem<Record<string, UserExamAttempt>>('attempts', {});
};

export const getAttemptsForExam = (examId: string): UserExamAttempt[] => {
  const attempts = getAttempts();
  return Object.values(attempts).filter((a) => a.examId === examId);
};
