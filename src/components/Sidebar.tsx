import React from 'react';
import { PlusCircle, MessageSquare, Settings, Sparkles, Trash2, User, CheckCircle2 } from 'lucide-react';
import { ChatSession } from '../types';
import { getGeminiApiKey, getGeminiModel } from '../engine/geminiService';
import { useSupabaseAuth } from '../context/SupabaseAuthContext';

interface SidebarProps {
  sessions: ChatSession[];
  activeSessionId: string | null;
  onSelectSession: (id: string) => void;
  onNewSession: () => void;
  onDeleteSession: (id: string) => void;
  onOpenSettings: () => void;
  onOpenAccount: () => void;
}

const Sidebar: React.FC<SidebarProps> = ({ 
  sessions, 
  activeSessionId, 
  onSelectSession, 
  onNewSession,
  onDeleteSession,
  onOpenSettings,
  onOpenAccount
}) => {
  const { user } = useSupabaseAuth();
  const hasApiKey = Boolean(getGeminiApiKey());
  const activeModel = getGeminiModel();

  return (
    <div className="w-64 bg-surface h-screen flex flex-col border-r border-border shrink-0">
      <div className="p-4 flex items-center justify-between border-b border-border">
        <h1 className="text-xl font-bold bg-gradient-to-r from-primary to-accent bg-clip-text text-transparent flex items-center gap-2">
          <Sparkles size={20} className="text-primary" /> IntelliMCQ
        </h1>
      </div>
      
      <div className="p-4">
        <button 
          onClick={onNewSession}
          className="w-full flex items-center justify-center gap-2 btn-primary shadow-md hover:shadow-primary/20"
        >
          <PlusCircle size={18} />
          <span>New Chat</span>
        </button>
      </div>

      <div className="flex-1 overflow-y-auto px-2 pb-4 space-y-1">
        <div className="text-xs font-semibold text-textMuted uppercase px-2 mb-2 mt-4 tracking-wider">
          Recent Chats
        </div>
        {sessions.length === 0 ? (
          <div className="text-xs text-textMuted px-3 py-2 italic">
            No chats yet
          </div>
        ) : (
          sessions.map((session) => (
            <div key={session.id} className="group relative flex items-center">
              <button
                onClick={() => onSelectSession(session.id)}
                className={`w-full text-left px-3 py-2 pr-8 rounded-lg flex items-center gap-3 transition-colors ${
                  activeSessionId === session.id 
                    ? 'bg-primary/20 text-primary font-medium' 
                    : 'text-textMuted hover:bg-surfaceHover hover:text-textMain'
                }`}
              >
                <MessageSquare size={16} className="shrink-0" />
                <span className="truncate flex-1 text-sm">{session.title || 'Untitled Session'}</span>
              </button>
              
              <button
                onClick={(e) => {
                  e.stopPropagation();
                  onDeleteSession(session.id);
                }}
                title="Delete Chat"
                className="absolute right-2 p-1 text-textMuted hover:text-error opacity-0 group-hover:opacity-100 transition-opacity rounded hover:bg-surfaceHover/80"
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))
        )}
      </div>

      {/* Footer Area with Profile Account & AI Settings */}
      <div className="p-3 border-t border-border flex flex-col gap-2 bg-background/50">
        {/* User Account / Profile Button */}
        <button
          onClick={onOpenAccount}
          className={`w-full py-2.5 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between transition-all shadow-sm group ${
            user 
              ? 'bg-surface hover:bg-surfaceHover border-border text-textMain' 
              : 'bg-primary/10 hover:bg-primary/20 border-primary/30 text-primary'
          }`}
        >
          <div className="flex items-center gap-2 overflow-hidden">
            <div className={`w-6 h-6 rounded-full flex items-center justify-center shrink-0 ${
              user ? 'bg-primary text-white font-bold text-[10px]' : 'bg-primary/20 text-primary'
            }`}>
              {user ? (user.email?.[0].toUpperCase() || 'U') : <User size={14} />}
            </div>
            <span className="truncate max-w-[120px] text-left">
              {user ? user.email : 'Sign In / Profile'}
            </span>
          </div>

          {user && (
            <span className="w-2 h-2 rounded-full bg-success shrink-0" title="Cloud Synced" />
          )}
        </button>

        {/* AI Settings Button */}
        <button 
          onClick={onOpenSettings}
          className="flex items-center justify-between text-xs text-textMuted hover:text-textMain transition-colors px-2 py-1.5 rounded-lg hover:bg-surfaceHover"
        >
          <div className="flex items-center gap-2 overflow-hidden pr-1">
            <Settings size={15} className="shrink-0" />
            <span className="truncate">AI Settings</span>
          </div>
          <span 
            className={`text-[10px] px-1.5 py-0.5 rounded font-mono truncate max-w-[80px] ${
              hasApiKey ? 'bg-success/20 text-success border border-success/30' : 'bg-primary/20 text-primary'
            }`}
            title={hasApiKey ? activeModel : 'Local'}
          >
            {hasApiKey ? activeModel : 'Local'}
          </span>
        </button>
      </div>
    </div>
  );
};

export default Sidebar;
