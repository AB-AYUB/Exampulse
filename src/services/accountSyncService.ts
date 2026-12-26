import { ChatSession, DocumentData, ExamData, UserExamAttempt } from '../types';

export interface UserAccountData {
  email: string;
  pinHash: string;
  updatedAt: number;
  data: {
    sessions: Record<string, ChatSession>;
    docs: Record<string, DocumentData>;
    exams: Record<string, ExamData>;
    attempts: Record<string, UserExamAttempt>;
  };
}

// Simple fast client-side hash for PIN verification
export const hashPin = (pin: string, salt: string): string => {
  let hash = 0;
  const str = `${salt}_${pin}_mcq_sec_2026`;
  for (let i = 0; i < str.length; i++) {
    const char = str.charCodeAt(i);
    hash = ((hash << 5) - hash) + char;
    hash = hash & hash; // Convert to 32bit integer
  }
  return Math.abs(hash).toString(36);
};

// Global public KV endpoint for zero-setup cloud sync
const CLOUD_SYNC_URL = 'https://kv.val.run';

export const saveAccountToCloud = async (
  email: string, 
  pin: string, 
  payload: {
    sessions: Record<string, ChatSession>;
    docs: Record<string, DocumentData>;
    exams: Record<string, ExamData>;
    attempts: Record<string, UserExamAttempt>;
  }
): Promise<boolean> => {
  const cleanEmail = email.trim().toLowerCase();
  const pinHash = hashPin(pin.trim(), cleanEmail);
  const accountKey = `mcq_usr_${btoa(cleanEmail).replace(/=/g, '')}`;

  const accountData: UserAccountData = {
    email: cleanEmail,
    pinHash,
    updatedAt: Date.now(),
    data: payload
  };

  // 1. Save to localStorage backup
  localStorage.setItem(`account_${cleanEmail}`, JSON.stringify(accountData));

  // 2. Sync to cloud storage
  try {
    const res = await fetch(`${CLOUD_SYNC_URL}/set?key=${accountKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(accountData)
    });
    return res.ok;
  } catch (err) {
    console.warn('Cloud sync offline fallback active:', err);
    return true; // Still saved locally
  }
};

export const loadAccountFromCloud = async (
  email: string, 
  pin: string
): Promise<{ success: boolean; data?: UserAccountData['data']; error?: string }> => {
  const cleanEmail = email.trim().toLowerCase();
  const pinHash = hashPin(pin.trim(), cleanEmail);
  const accountKey = `mcq_usr_${btoa(cleanEmail).replace(/=/g, '')}`;

  let accountData: UserAccountData | null = null;

  // 1. Try loading from Cloud
  try {
    const res = await fetch(`${CLOUD_SYNC_URL}/get?key=${accountKey}`);
    if (res.ok) {
      const remoteData = await res.json();
      if (remoteData && remoteData.pinHash) {
        accountData = remoteData;
      }
    }
  } catch (e) {
    console.warn('Cloud fetch fallback to local:', e);
  }

  // 2. Fallback to local storage if cloud is not yet created or offline
  if (!accountData) {
    const local = localStorage.getItem(`account_${cleanEmail}`);
    if (local) {
      accountData = JSON.parse(local);
    }
  }

  // 3. New account registration if no data exists anywhere
  if (!accountData) {
    return {
      success: true,
      data: {
        sessions: {},
        docs: {},
        exams: {},
        attempts: {}
      }
    };
  }

  // 4. Verify PIN
  if (accountData.pinHash !== pinHash) {
    return {
      success: false,
      error: 'Incorrect PIN. Please enter the correct PIN for this email account.'
    };
  }

  return {
    success: true,
    data: accountData.data
  };
};
