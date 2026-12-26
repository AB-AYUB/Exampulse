import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { User, onAuthStateChanged } from 'firebase/auth';
import { getFirebaseAuth, loginWithGoogle, logoutUser, getSavedFirebaseConfig, initFirebase } from '../services/firebase';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isConfigured: boolean;
  signInWithGoogle: () => Promise<void>;
  logout: () => Promise<void>;
  refreshConfig: () => void;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState<boolean>(true);
  const [isConfigured, setIsConfigured] = useState<boolean>(Boolean(getSavedFirebaseConfig()));

  const setupAuthListener = () => {
    const auth = getFirebaseAuth();
    if (auth) {
      setIsConfigured(true);
      return onAuthStateChanged(auth, (currentUser) => {
        setUser(currentUser);
        setLoading(false);
      });
    } else {
      setIsConfigured(false);
      setUser(null);
      setLoading(false);
      return () => {};
    }
  };

  useEffect(() => {
    const unsubscribe = setupAuthListener();
    return () => {
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const refreshConfig = () => {
    initFirebase();
    setupAuthListener();
  };

  const signInWithGoogle = async () => {
    setLoading(true);
    try {
      const loggedUser = await loginWithGoogle();
      setUser(loggedUser);
    } finally {
      setLoading(false);
    }
  };

  const logout = async () => {
    setLoading(true);
    try {
      await logoutUser();
      setUser(null);
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthContext.Provider value={{ user, loading, isConfigured, signInWithGoogle, logout, refreshConfig }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = (): AuthContextType => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
