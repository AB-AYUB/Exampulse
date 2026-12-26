import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User } from '@supabase/supabase-js';
import { 
  getSupabaseClient, 
  getSupabaseConfig, 
  resetSupabaseClient,
  signInWithEmail, 
  signUpWithEmail, 
  signOutUser,
  saveStudyDataToSupabase,
  loadStudyDataFromSupabase
} from '../services/supabase';
import { getSessions, getDocuments, getExams, getAttempts, saveSession, saveDocument, saveExam, saveAttempt, setActiveStorageUser } from '../utils/storage';

interface SupabaseAuthContextType {
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  isSyncing: boolean;
  signIn: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  signUp: (email: string, pass: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => Promise<void>;
  syncCloud: () => Promise<boolean>;
  refreshConfig: () => void;
}

const SupabaseAuthContext = createContext<SupabaseAuthContextType | undefined>(undefined);

export const SupabaseAuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isConfigured, setIsConfigured] = useState<boolean>(Boolean(getSupabaseConfig()));
  const [isSyncing, setIsSyncing] = useState<boolean>(false);

  const initAuth = () => {
    const supabase = getSupabaseClient();
    setIsConfigured(Boolean(getSupabaseConfig()));

    if (!supabase) {
      setUser(null);
      setLoading(false);
      return () => {};
    }

    // Get current session
    supabase.auth.getSession().then(({ data }) => {
      const currentUser = data.session?.user || null;
      setUser(currentUser);
      if (currentUser) {
        setActiveStorageUser(currentUser.id);
        const cloudData = loadStudyDataFromSupabase(currentUser);
        if (cloudData) {
          if (cloudData.sessions) Object.values(cloudData.sessions).forEach((s) => saveSession(s));
          if (cloudData.docs) Object.values(cloudData.docs).forEach((d) => saveDocument(d));
          if (cloudData.exams) Object.values(cloudData.exams).forEach((e) => saveExam(e));
          if (cloudData.attempts) Object.values(cloudData.attempts).forEach((a) => saveAttempt(a));
        }
      } else {
        setActiveStorageUser('guest');
      }
      setLoading(false);
    });

    // Listen for auth changes
    const { data: authListener } = supabase.auth.onAuthStateChange((_event, session) => {
      const currentUser = session?.user || null;
      setUser(currentUser);
      if (currentUser) {
        setActiveStorageUser(currentUser.id);
        const cloudData = loadStudyDataFromSupabase(currentUser);
        if (cloudData) {
          if (cloudData.sessions) Object.values(cloudData.sessions).forEach((s) => saveSession(s));
          if (cloudData.docs) Object.values(cloudData.docs).forEach((d) => saveDocument(d));
          if (cloudData.exams) Object.values(cloudData.exams).forEach((e) => saveExam(e));
          if (cloudData.attempts) Object.values(cloudData.attempts).forEach((a) => saveAttempt(a));
        }
      } else {
        setActiveStorageUser('guest');
      }
      setLoading(false);
    });

    return () => {
      authListener?.subscription.unsubscribe();
    };
  };

  useEffect(() => {
    const unsubscribe = initAuth();
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const refreshConfig = () => {
    resetSupabaseClient();
    initAuth();
  };

  const signIn = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    setIsSyncing(true);
    try {
      const res = await signInWithEmail(email, pass);
      if (res.error) {
        return { success: false, error: res.error };
      }
      if (res.user) {
        setUser(res.user);
        setActiveStorageUser(res.user.id);
        const cloudData = loadStudyDataFromSupabase(res.user);
        if (cloudData) {
          if (cloudData.sessions) Object.values(cloudData.sessions).forEach((s) => saveSession(s));
          if (cloudData.docs) Object.values(cloudData.docs).forEach((d) => saveDocument(d));
          if (cloudData.exams) Object.values(cloudData.exams).forEach((e) => saveExam(e));
          if (cloudData.attempts) Object.values(cloudData.attempts).forEach((a) => saveAttempt(a));
        }
      }
      return { success: true };
    } finally {
      setIsSyncing(false);
    }
  };

  const signUp = async (email: string, pass: string): Promise<{ success: boolean; error?: string }> => {
    setIsSyncing(true);
    try {
      const res = await signUpWithEmail(email, pass);
      if (res.error) {
        return { success: false, error: res.error };
      }
      if (res.user) {
        setUser(res.user);
        setActiveStorageUser(res.user.id);
        // Upload initial local data to the new user cloud profile
        await syncCloud();
      }
      return { success: true };
    } finally {
      setIsSyncing(false);
    }
  };

  const logout = async (): Promise<void> => {
    await signOutUser();
    setUser(null);
    setActiveStorageUser('guest');
  };

  const syncCloud = async (): Promise<boolean> => {
    if (!user) return false;
    setIsSyncing(true);
    try {
      const payload = {
        sessions: getSessions(),
        docs: getDocuments(),
        exams: getExams(),
        attempts: getAttempts()
      };
      return await saveStudyDataToSupabase(payload);
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <SupabaseAuthContext.Provider value={{ 
      user, 
      loading, 
      isConfigured, 
      isSyncing, 
      signIn, 
      signUp, 
      logout, 
      syncCloud, 
      refreshConfig 
    }}>
      {children}
    </SupabaseAuthContext.Provider>
  );
};

export const useSupabaseAuth = (): SupabaseAuthContextType => {
  const context = useContext(SupabaseAuthContext);
  if (!context) {
    throw new Error('useSupabaseAuth must be used within a SupabaseAuthProvider');
  }
  return context;
};
