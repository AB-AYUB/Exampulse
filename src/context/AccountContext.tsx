import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { loadAccountFromCloud, saveAccountToCloud } from '../services/accountSyncService';
import { getSessions, getDocuments, getExams, getAttempts, setActiveStorageUser } from '../utils/storage';

export interface AccountSession {
  email: string;
  pin: string;
}

interface AccountContextType {
  account: AccountSession | null;
  isSyncing: boolean;
  login: (email: string, pin: string) => Promise<{ success: boolean; error?: string }>;
  logout: () => void;
  syncNow: () => Promise<boolean>;
}

const AccountContext = createContext<AccountContextType | undefined>(undefined);

export const AccountProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [account, setAccount] = useState<AccountSession | null>(() => {
    try {
      const saved = localStorage.getItem('active_user_account');
      return saved ? JSON.parse(saved) : null;
    } catch {
      return null;
    }
  });

  const [isSyncing, setIsSyncing] = useState(false);

  useEffect(() => {
    if (account) {
      localStorage.setItem('active_user_account', JSON.stringify(account));
      setActiveStorageUser(account.email);
    } else {
      localStorage.removeItem('active_user_account');
      setActiveStorageUser('guest');
    }
  }, [account]);

  const login = async (email: string, pin: string): Promise<{ success: boolean; error?: string }> => {
    setIsSyncing(true);
    try {
      const res = await loadAccountFromCloud(email, pin);
      if (!res.success) {
        return { success: false, error: res.error || 'Authentication failed' };
      }

      const newAccount: AccountSession = { email: email.trim().toLowerCase(), pin: pin.trim() };
      setActiveStorageUser(newAccount.email);

      // If cloud data exists, update local storage
      if (res.data) {
        if (Object.keys(res.data.sessions).length > 0) {
          localStorage.setItem(`mcq_app_${newAccount.email}_sessions`, JSON.stringify(res.data.sessions));
        }
        if (Object.keys(res.data.docs).length > 0) {
          localStorage.setItem(`mcq_app_${newAccount.email}_docs`, JSON.stringify(res.data.docs));
        }
        if (Object.keys(res.data.exams).length > 0) {
          localStorage.setItem(`mcq_app_${newAccount.email}_exams`, JSON.stringify(res.data.exams));
        }
        if (Object.keys(res.data.attempts).length > 0) {
          localStorage.setItem(`mcq_app_${newAccount.email}_attempts`, JSON.stringify(res.data.attempts));
        }
      }

      setAccount(newAccount);
      return { success: true };
    } catch (err: any) {
      return { success: false, error: err?.message || 'Failed to connect account' };
    } finally {
      setIsSyncing(false);
    }
  };

  const logout = () => {
    setAccount(null);
    setActiveStorageUser('guest');
  };

  const syncNow = async (): Promise<boolean> => {
    if (!account) return false;
    setIsSyncing(true);
    try {
      const payload = {
        sessions: getSessions(),
        docs: getDocuments(),
        exams: getExams(),
        attempts: getAttempts()
      };
      await saveAccountToCloud(account.email, account.pin, payload);
      return true;
    } catch {
      return false;
    } finally {
      setIsSyncing(false);
    }
  };

  return (
    <AccountContext.Provider value={{ account, isSyncing, login, logout, syncNow }}>
      {children}
    </AccountContext.Provider>
  );
};

export const useAccount = (): AccountContextType => {
  const context = useContext(AccountContext);
  if (!context) {
    throw new Error('useAccount must be used within an AccountProvider');
  }
  return context;
};
