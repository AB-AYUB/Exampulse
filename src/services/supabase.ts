import { createClient, SupabaseClient, User } from '@supabase/supabase-js';
import { ChatSession, DocumentData, ExamData, UserExamAttempt } from '../types';

export interface SupabaseConfig {
  url: string;
  anonKey: string;
}

export const normalizeSupabaseUrl = (inputUrl: string): string => {
  let clean = inputUrl.trim();
  if (clean.includes('/dashboard/project/')) {
    const match = clean.match(/\/dashboard\/project\/([a-zA-Z0-9_-]+)/);
    if (match && match[1]) {
      return `https://${match[1]}.supabase.co`;
    }
  }
  if (!clean.startsWith('http://') && !clean.startsWith('https://')) {
    clean = `https://${clean}`;
  }
  return clean.replace(/\/+$/, '');
};

export const getSupabaseConfig = (): SupabaseConfig | null => {
  const envUrl = import.meta.env.VITE_SUPABASE_URL || '';
  const envKey = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

  if (envUrl && envKey) {
    return { url: normalizeSupabaseUrl(envUrl), anonKey: envKey.trim() };
  }

  try {
    const custom = localStorage.getItem('custom_supabase_config');
    if (custom) {
      const parsed = JSON.parse(custom);
      if (parsed.url && parsed.anonKey) {
        return {
          url: normalizeSupabaseUrl(parsed.url),
          anonKey: parsed.anonKey.trim()
        };
      }
    }
  } catch (e) {
    console.warn('Failed to parse custom supabase config:', e);
  }

  return null;
};

export const saveSupabaseConfig = (url: string, anonKey: string): void => {
  if (url.trim() && anonKey.trim()) {
    const normalizedUrl = normalizeSupabaseUrl(url);
    localStorage.setItem('custom_supabase_config', JSON.stringify({ 
      url: normalizedUrl, 
      anonKey: anonKey.trim() 
    }));
  } else {
    localStorage.removeItem('custom_supabase_config');
  }
};

let clientInstance: SupabaseClient | null = null;

export const getSupabaseClient = (): SupabaseClient | null => {
  const config = getSupabaseConfig();
  if (!config || !config.url || !config.anonKey) {
    return null;
  }

  if (!clientInstance) {
    try {
      clientInstance = createClient(config.url, config.anonKey, {
        auth: {
          persistSession: true,
          autoRefreshToken: true
        }
      });
    } catch (err) {
      console.warn('Failed to create Supabase client:', err);
      clientInstance = null;
    }
  }

  return clientInstance;
};

export const resetSupabaseClient = (): void => {
  clientInstance = null;
};

// Supabase Auth Methods
export const signUpWithEmail = async (email: string, password: string): Promise<{ user: User | null; error?: string }> => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured. Please enter your Supabase URL & Anon Key in AI Settings.');
  }

  const { data, error } = await supabase.auth.signUp({
    email: email.trim(),
    password: password.trim()
  });

  if (error) {
    return { user: null, error: error.message };
  }

  return { user: data.user };
};

export const signInWithEmail = async (email: string, password: string): Promise<{ user: User | null; error?: string }> => {
  const supabase = getSupabaseClient();
  if (!supabase) {
    throw new Error('Supabase is not configured. Please enter your Supabase URL & Anon Key in AI Settings.');
  }

  const { data, error } = await supabase.auth.signInWithPassword({
    email: email.trim(),
    password: password.trim()
  });

  if (error) {
    return { user: null, error: error.message };
  }

  return { user: data.user };
};

export const signOutUser = async (): Promise<void> => {
  const supabase = getSupabaseClient();
  if (supabase) {
    await supabase.auth.signOut();
  }
};

export const getCurrentUser = async (): Promise<User | null> => {
  const supabase = getSupabaseClient();
  if (!supabase) return null;
  const { data } = await supabase.auth.getUser();
  return data.user || null;
};

/**
 * Saves user study data into secure Supabase cloud profile
 */
export const saveStudyDataToSupabase = async (payload: {
  sessions: Record<string, ChatSession>;
  docs: Record<string, DocumentData>;
  exams: Record<string, ExamData>;
  attempts: Record<string, UserExamAttempt>;
}): Promise<boolean> => {
  const supabase = getSupabaseClient();
  if (!supabase) return false;

  try {
    // Sanitize payload: strip large base64 blobs to keep sync fast (<100ms)
    const sanitizedDocs: Record<string, DocumentData> = {};
    Object.entries(payload.docs).forEach(([id, doc]) => {
      sanitizedDocs[id] = {
        id: doc.id,
        name: doc.name,
        ...(doc.mimeType ? { mimeType: doc.mimeType } : {}),
        ...(typeof doc.sizeBytes === 'number' ? { sizeBytes: doc.sizeBytes } : {}),
        ...(doc.textContent ? { textContent: doc.textContent.substring(0, 15000) } : {}),
        ...(typeof doc.pageCount === 'number' ? { pageCount: doc.pageCount } : {}),
        extractedAt: doc.extractedAt
      };
    });

    const cleanPayload = {
      sessions: payload.sessions,
      docs: sanitizedDocs,
      exams: payload.exams,
      attempts: payload.attempts,
      updatedAt: Date.now()
    };

    const { error } = await supabase.auth.updateUser({
      data: {
        study_storage: cleanPayload
      }
    });

    return !error;
  } catch (e) {
    console.warn('Supabase cloud sync error:', e);
    return false;
  }
};

/**
 * Loads user study data from Supabase cloud profile
 */
export const loadStudyDataFromSupabase = (user: User): {
  sessions: Record<string, ChatSession>;
  docs: Record<string, DocumentData>;
  exams: Record<string, ExamData>;
  attempts: Record<string, UserExamAttempt>;
} | null => {
  try {
    const studyStorage = user.user_metadata?.study_storage;
    if (studyStorage && studyStorage.sessions) {
      return {
        sessions: studyStorage.sessions || {},
        docs: studyStorage.docs || {},
        exams: studyStorage.exams || {},
        attempts: studyStorage.attempts || {}
      };
    }
  } catch (e) {
    console.warn('Error reading study storage:', e);
  }
  return null;
};
