import React, { useState } from 'react';
import { X, Mail, Lock, UserCheck, LogOut, CheckCircle2, AlertCircle, Sparkles, RefreshCw, KeyRound, ExternalLink } from 'lucide-react';
import { useSupabaseAuth } from '../context/SupabaseAuthContext';
import { getSupabaseConfig, saveSupabaseConfig } from '../services/supabase';

interface AccountModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSyncSuccess?: () => void;
}

const AccountModal: React.FC<AccountModalProps> = ({ isOpen, onClose, onSyncSuccess }) => {
  const { user, isConfigured, isSyncing, signIn, signUp, logout, syncCloud, refreshConfig } = useSupabaseAuth();
  
  const [authMode, setAuthMode] = useState<'login' | 'signup'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Config setup state
  const [showConfig, setShowConfig] = useState(!isConfigured);
  const [supabaseUrl, setSupabaseUrl] = useState(() => getSupabaseConfig()?.url || '');
  const [supabaseKey, setSupabaseKey] = useState(() => getSupabaseConfig()?.anonKey || '');

  if (!isOpen) return null;

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email.trim() || !password.trim()) {
      setError('Please enter both email and password.');
      return;
    }

    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    setIsSubmitting(true);
    try {
      if (authMode === 'signup') {
        const res = await signUp(email, password);
        if (!res.success) {
          setError(res.error || 'Failed to create account.');
        } else {
          setSuccess('Account created! Your chats and exams are now synced.');
          if (onSyncSuccess) onSyncSuccess();
          setTimeout(() => onClose(), 1200);
        }
      } else {
        const res = await signIn(email, password);
        if (!res.success) {
          setError(res.error || 'Failed to sign in. Please check your credentials.');
        } else {
          setSuccess('Signed in successfully! Cloud chats loaded.');
          if (onSyncSuccess) onSyncSuccess();
          setTimeout(() => onClose(), 1000);
        }
      }
    } catch (err: any) {
      setError(err?.message || 'Authentication error.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSaveConfig = () => {
    if (!supabaseUrl.trim() || !supabaseKey.trim()) {
      setError('Please enter both Supabase Project URL and Anon API Key.');
      return;
    }
    saveSupabaseConfig(supabaseUrl.trim(), supabaseKey.trim());
    refreshConfig();
    setShowConfig(false);
    setSuccess('Supabase connected successfully!');
  };

  const handleManualSync = async () => {
    setError('');
    setSuccess('');
    const ok = await syncCloud();
    if (ok) {
      setSuccess('All study chats and documents synced to cloud!');
    } else {
      setError('Failed to sync. Please try again.');
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-surface border border-border rounded-2xl shadow-2xl w-full max-w-md overflow-hidden flex flex-col">
        {/* Header */}
        <div className="flex items-center justify-between p-5 border-b border-border">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
              <Sparkles size={20} />
            </div>
            <div>
              <h2 className="text-base font-bold text-textMain">Account & Cloud Sync</h2>
              <p className="text-xs text-textMuted">ChatGPT-style cross-device study profile</p>
            </div>
          </div>
          <button onClick={onClose} className="text-textMuted hover:text-textMain transition-colors">
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="p-6 space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-error/10 border border-error/20 text-error text-xs flex items-start gap-2">
              <AlertCircle size={16} className="shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {success && (
            <div className="p-3 rounded-xl bg-success/10 border border-success/20 text-success text-xs flex items-start gap-2">
              <CheckCircle2 size={16} className="shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}

          {/* If Supabase is NOT configured yet */}
          {(!isConfigured || showConfig) && (
            <div className="space-y-3 p-4 bg-background border border-border rounded-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-1.5 text-xs font-bold text-textMain">
                  <KeyRound size={15} className="text-primary" /> Connect Supabase (Free)
                </div>
                <a
                  href="https://supabase.com"
                  target="_blank"
                  rel="noreferrer"
                  className="text-[11px] text-primary hover:underline flex items-center gap-1"
                >
                  Get Keys <ExternalLink size={12} />
                </a>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-textMuted mb-1">Project URL</label>
                <input
                  type="text"
                  placeholder="https://xyzcompany.supabase.co"
                  value={supabaseUrl}
                  onChange={(e) => setSupabaseUrl(e.target.value)}
                  className="input-field text-xs font-mono"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-textMuted mb-1">Anon Public Key</label>
                <input
                  type="password"
                  placeholder="eyJhbGciOiJIUzI1NiIsIn..."
                  value={supabaseKey}
                  onChange={(e) => setSupabaseKey(e.target.value)}
                  className="input-field text-xs font-mono"
                />
              </div>

              <button
                onClick={handleSaveConfig}
                className="w-full btn-primary text-xs py-2 font-semibold flex items-center justify-center gap-1.5"
              >
                <span>Save & Connect Supabase</span>
              </button>
            </div>
          )}

          {/* If Logged In */}
          {user ? (
            <div className="space-y-4">
              <div className="p-4 bg-surfaceHover/60 border border-border rounded-xl space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs text-textMuted">Active Profile</span>
                  <span className="text-[10px] px-2 py-0.5 rounded-full bg-success/20 text-success border border-success/30 font-semibold flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-success animate-pulse" /> Cloud Synced
                  </span>
                </div>
                <div className="text-sm font-bold text-textMain flex items-center gap-2">
                  <Mail size={16} className="text-primary" />
                  <span>{user.email}</span>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={handleManualSync}
                  disabled={isSyncing}
                  className="btn-primary text-xs py-2.5 flex items-center justify-center gap-1.5"
                >
                  <RefreshCw size={14} className={isSyncing ? 'animate-spin' : ''} />
                  <span>{isSyncing ? 'Syncing...' : 'Sync Cloud Now'}</span>
                </button>

                <button
                  onClick={logout}
                  className="btn-secondary text-xs py-2.5 flex items-center justify-center gap-1.5 text-error hover:border-error/40"
                >
                  <LogOut size={14} />
                  <span>Sign Out</span>
                </button>
              </div>
            </div>
          ) : isConfigured && (
            /* If Not Logged In -> Show Login/Signup */
            <div className="space-y-4">
              <div className="flex border-b border-border">
                <button
                  onClick={() => setAuthMode('login')}
                  className={`flex-1 py-2.5 text-xs font-bold transition-colors ${
                    authMode === 'login' ? 'text-primary border-b-2 border-primary' : 'text-textMuted hover:text-textMain'
                  }`}
                >
                  Sign In
                </button>
                <button
                  onClick={() => setAuthMode('signup')}
                  className={`flex-1 py-2.5 text-xs font-bold transition-colors ${
                    authMode === 'signup' ? 'text-primary border-b-2 border-primary' : 'text-textMuted hover:text-textMain'
                  }`}
                >
                  Create Account
                </button>
              </div>

              <form onSubmit={handleAuthSubmit} className="space-y-3">
                <div>
                  <label className="block text-xs font-semibold text-textMain mb-1">Email Address</label>
                  <div className="relative">
                    <Mail size={16} className="absolute left-3 top-3 text-textMuted" />
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="name@example.com"
                      className="input-field pl-9 text-xs"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-textMain mb-1">Password</label>
                  <div className="relative">
                    <Lock size={16} className="absolute left-3 top-3 text-textMuted" />
                    <input
                      type="password"
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="input-field pl-9 text-xs"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full btn-primary text-xs py-2.5 font-bold flex items-center justify-center gap-2 shadow-md hover:shadow-primary/20"
                >
                  <UserCheck size={16} />
                  <span>{isSubmitting ? 'Processing...' : (authMode === 'signup' ? 'Create Account' : 'Sign In')}</span>
                </button>
              </form>

              <div className="text-center">
                <button
                  onClick={() => setShowConfig(!showConfig)}
                  className="text-[11px] text-textMuted hover:text-primary transition-colors"
                >
                  {showConfig ? 'Hide Supabase Config' : '⚙️ Configure Supabase Keys'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AccountModal;
