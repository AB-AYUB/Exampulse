import React, { useState, useRef, useEffect } from 'react';
import {
  Send,
  FileText,
  Image as ImageIcon,
  Brain,
  Loader2,
  Trash2,
  UploadCloud,
  RotateCcw,
  Award,
  AlertCircle,
  BookOpen,
  Sparkles,
  Lightbulb,
  Plus,
  X
} from 'lucide-react';
import { ChatSession, ChatMessage, DocumentData, QuestionSourceMode } from '../types';
import { QUESTION_MODE_OPTIONS, QUESTION_MODE_MAP, DEFAULT_QUESTION_MODE } from '../constants/questionModes';
import MathRenderer from './MathRenderer';

interface ChatInterfaceProps {
  session: ChatSession;
  documents: DocumentData[];
  questionMode: QuestionSourceMode;
  onChangeQuestionMode: (mode: QuestionSourceMode) => void;
  onRemoveDocument: (docId: string) => void;
  onSendMessage: (content: string) => void;
  onOpenUploader: () => void;
  onStartExam: (examId: string) => void;
  onViewResults?: (attemptId: string, examId: string) => void;
  onPracticeMistakes?: (attemptId: string) => void;
  onDeleteChat?: () => void;
  isGenerating: boolean;
}

const isImageDoc = (doc: DocumentData): boolean => {
  const mime = doc.mimeType || doc.fileData?.mimeType || '';
  if (mime.startsWith('image/')) return true;
  return /\.(png|jpe?g|webp)$/i.test(doc.name);
};

const getModeIcon = (mode: QuestionSourceMode, size = 14) => {
  switch (mode) {
    case 'source_only':
      return <BookOpen size={size} />;
    case 'source_plus_new':
      return <Sparkles size={size} />;
    case 'intellectual_new':
      return <Lightbulb size={size} />;
  }
};

const ChatInterface: React.FC<ChatInterfaceProps> = ({
  session,
  documents,
  questionMode,
  onChangeQuestionMode,
  onRemoveDocument,
  onSendMessage,
  onOpenUploader,
  onStartExam,
  onViewResults,
  onPracticeMistakes,
  onDeleteChat,
  isGenerating
}) => {
  const [input, setInput] = useState('');
  const messagesEndRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [session.messages, isGenerating]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (input.trim() && !isGenerating && hasDocuments) {
      onSendMessage(input.trim());
      setInput('');
    }
  };

  const hasDocuments = documents.length > 0;
  const activeModeInfo = QUESTION_MODE_MAP[questionMode] || QUESTION_MODE_MAP[DEFAULT_QUESTION_MODE];

  return (
    <div className="flex-1 flex flex-col bg-background h-screen min-w-0">
      {/* Header */}
      <div className="h-14 border-b border-border flex items-center px-6 justify-between shrink-0 bg-surface/50 backdrop-blur-md gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <h2 className="font-semibold text-textMain truncate">{session.title || 'New Session'}</h2>
          {hasDocuments ? (
            <span className="px-2 py-0.5 rounded-full bg-success/10 text-success text-xs font-medium flex items-center gap-1 border border-success/20 shrink-0">
              <FileText size={12} />
              {documents.length} Source{documents.length > 1 ? 's' : ''} Loaded
            </span>
          ) : (
            <span className="px-2 py-0.5 rounded-full bg-error/10 text-error text-xs font-medium flex items-center gap-1 border border-error/20 shrink-0">
              <FileText size={12} /> No Sources
            </span>
          )}
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={onOpenUploader}
            className={`${hasDocuments ? 'btn-secondary' : 'btn-primary'} text-xs sm:text-sm px-3 py-1.5 flex items-center gap-2`}
          >
            <UploadCloud size={15} />
            {hasDocuments ? 'Add Files' : 'Add Material'}
          </button>
          {onDeleteChat && (
            <button
              onClick={onDeleteChat}
              title="Delete this chat"
              className="p-2 text-textMuted hover:text-error rounded-lg hover:bg-surface transition-colors"
            >
              <Trash2 size={16} />
            </button>
          )}
        </div>
      </div>

      {/* Attached Sources Bar */}
      {hasDocuments && (
        <div className="px-4 py-2 border-b border-border bg-surface/30 flex items-center gap-2 overflow-x-auto shrink-0">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-textMuted shrink-0 pr-1">
            Sources:
          </span>
          {documents.map((doc) => {
            const img = isImageDoc(doc);
            return (
              <div
                key={doc.id}
                className="flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-background border border-border text-xs text-textMain shrink-0 max-w-[220px]"
                title={doc.name}
              >
                {img ? (
                  <ImageIcon size={12} className="text-accent shrink-0" />
                ) : (
                  <FileText size={12} className="text-primary shrink-0" />
                )}
                <span className="truncate">{doc.name}</span>
                <button
                  onClick={() => onRemoveDocument(doc.id)}
                  title={`Remove ${doc.name}`}
                  className="ml-0.5 text-textMuted hover:text-error transition-colors shrink-0"
                >
                  <X size={12} />
                </button>
              </div>
            );
          })}
          <button
            onClick={onOpenUploader}
            title="Add more PDFs or images to this chat"
            className="flex items-center gap-1 px-2.5 py-1 rounded-full border border-dashed border-primary/50 text-xs text-primary hover:bg-primary/10 transition-colors shrink-0"
          >
            <Plus size={12} /> Add more
          </button>
        </div>
      )}

      {/* Messages */}
      <div className="flex-1 overflow-y-auto p-6 space-y-6">
        {session.messages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-xl mx-auto">
            <div className="w-16 h-16 rounded-2xl bg-primary/20 flex items-center justify-center mb-6 border border-primary/30">
              <Brain size={32} className="text-primary" />
            </div>
            <h2 className="text-2xl font-bold text-textMain mb-2">ExamPulse</h2>
            <p className="text-textMuted mb-6 text-sm">
              Upload one or multiple PDFs, images, or notes into this chat, choose your question style below, and generate your custom exam.
            </p>
            {!hasDocuments && (
              <button onClick={onOpenUploader} className="btn-primary flex items-center gap-2 mb-4">
                <UploadCloud size={18} /> Upload PDFs, Images, or Notes
              </button>
            )}
            <div className="mt-4 grid grid-cols-2 gap-3 w-full text-left">
              <button
                onClick={() => hasDocuments && onSendMessage('Create 20 MCQs')}
                disabled={!hasDocuments || isGenerating}
                className="p-3 bg-surface border border-border rounded-lg hover:border-primary/50 text-sm text-textMuted hover:text-textMain transition-colors disabled:opacity-50"
              >
                "Create 20 MCQs"
              </button>
              <button
                onClick={() => hasDocuments && onSendMessage('Create 30 difficult MCQs')}
                disabled={!hasDocuments || isGenerating}
                className="p-3 bg-surface border border-border rounded-lg hover:border-primary/50 text-sm text-textMuted hover:text-textMain transition-colors disabled:opacity-50"
              >
                "Create 30 difficult MCQs"
              </button>
              <button
                onClick={() => hasDocuments && onSendMessage('Create 10 conceptual MCQs')}
                disabled={!hasDocuments || isGenerating}
                className="p-3 bg-surface border border-border rounded-lg hover:border-primary/50 text-sm text-textMuted hover:text-textMain transition-colors disabled:opacity-50"
              >
                "Create 10 conceptual MCQs"
              </button>
              <button
                onClick={() => hasDocuments && onSendMessage('Create 50 MCQs')}
                disabled={!hasDocuments || isGenerating}
                className="p-3 bg-surface border border-border rounded-lg hover:border-primary/50 text-sm text-textMuted hover:text-textMain transition-colors disabled:opacity-50"
              >
                "Create 50 MCQs"
              </button>
            </div>
          </div>
        ) : (
          session.messages.map((msg: ChatMessage) => {
            const msgModeInfo = msg.questionMode ? QUESTION_MODE_MAP[msg.questionMode] : null;
            return (
              <div
                key={msg.id}
                className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-2xl rounded-2xl p-4 ${
                    msg.role === 'user'
                      ? 'bg-primary text-white rounded-br-none'
                      : 'bg-surface border border-border text-textMain rounded-bl-none shadow-sm'
                  }`}
                >
                  <div className="text-sm whitespace-pre-wrap">
                    <MathRenderer content={msg.content} />
                  </div>

                  {/* Exam Ready Card */}
                  {msg.examId && !msg.attemptId && (
                    <div className="mt-4 p-4 rounded-xl bg-background/50 border border-border flex items-center justify-between gap-4">
                      <div>
                        <div className="font-semibold text-textMain text-sm">Examination Ready</div>
                        <div className="text-xs text-textMuted">
                          {msgModeInfo ? msgModeInfo.badgeText : 'Mixed Direct & Creative Questions'}
                          {typeof msg.sourceCount === 'number' && msg.sourceCount > 0
                            ? ` • ${msg.sourceCount} source${msg.sourceCount > 1 ? 's' : ''}`
                            : ''}
                        </div>
                      </div>
                      <button
                        onClick={() => onStartExam(msg.examId!)}
                        className="btn-primary text-xs px-4 py-2 shrink-0"
                      >
                        Start Exam
                      </button>
                    </div>
                  )}

                  {/* Exam Result & Mistake Review Card */}
                  {msg.attemptId && (
                    <div className="mt-4 p-4 rounded-xl bg-background border border-border flex flex-col gap-3">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-semibold text-textMain flex items-center gap-1.5">
                          <Award size={14} className="text-primary" /> Exam Record Saved
                        </span>
                        {typeof msg.mistakeCount === 'number' && msg.mistakeCount > 0 ? (
                          <span className="text-xs px-2 py-0.5 rounded bg-error/10 border border-error/20 text-error font-medium flex items-center gap-1">
                            <AlertCircle size={12} /> {msg.mistakeCount} Mistake{msg.mistakeCount > 1 ? 's' : ''}
                          </span>
                        ) : (
                          <span className="text-xs px-2 py-0.5 rounded bg-success/10 border border-success/20 text-success font-medium">
                            100% Correct
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2 pt-1">
                        {onViewResults && msg.examId && (
                          <button
                            onClick={() => onViewResults(msg.attemptId!, msg.examId!)}
                            className="btn-secondary text-xs py-1.5 px-3 flex-1 flex items-center justify-center gap-1.5"
                          >
                            <FileText size={12} /> Review Mistakes
                          </button>
                        )}

                        {onPracticeMistakes && typeof msg.mistakeCount === 'number' && msg.mistakeCount > 0 && (
                          <button
                            onClick={() => onPracticeMistakes(msg.attemptId!)}
                            className="btn-primary text-xs py-1.5 px-3 flex-1 flex items-center justify-center gap-1.5 bg-primary shadow-sm"
                          >
                            <RotateCcw size={12} /> Practice Mistakes ({msg.mistakeCount})
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            );
          })
        )}

        {isGenerating && (
          <div className="flex justify-start">
            <div className="bg-surface border border-border rounded-2xl rounded-bl-none p-4 flex items-center gap-3 shadow-sm">
              <Loader2 className="animate-spin text-primary" size={18} />
              <span className="text-sm text-textMuted font-medium">
                Analyzing {documents.length} source{documents.length > 1 ? 's' : ''} & generating{' '}
                {activeModeInfo.shortLabel.toLowerCase()} MCQs...
              </span>
            </div>
          </div>
        )}
        <div ref={messagesEndRef} />
      </div>

      {/* Mode Selector + Input Area */}
      <div className="p-4 border-t border-border bg-surface/30 space-y-3 shrink-0">
        {/* 3 Question Source Modes */}
        <div className="max-w-4xl mx-auto">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {QUESTION_MODE_OPTIONS.map((option) => {
              const isActive = option.id === questionMode;
              return (
                <button
                  key={option.id}
                  type="button"
                  onClick={() => onChangeQuestionMode(option.id)}
                  disabled={isGenerating}
                  className={`text-left px-3 py-2 rounded-xl border transition-all flex items-start gap-2.5 disabled:opacity-50 ${
                    isActive
                      ? option.id === 'intellectual_new'
                        ? 'bg-accent/15 border-accent text-textMain shadow-sm'
                        : option.id === 'source_only'
                          ? 'bg-success/15 border-success text-textMain shadow-sm'
                          : 'bg-primary/15 border-primary text-textMain shadow-sm'
                      : 'bg-background/60 border-border text-textMuted hover:bg-surfaceHover hover:text-textMain'
                  }`}
                >
                  <span
                    className={`mt-0.5 shrink-0 ${
                      isActive
                        ? option.id === 'intellectual_new'
                          ? 'text-accent'
                          : option.id === 'source_only'
                            ? 'text-success'
                            : 'text-primary'
                        : 'text-textMuted'
                    }`}
                  >
                    {getModeIcon(option.id, 15)}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-semibold leading-tight truncate">{option.label}</div>
                    <div className="text-[11px] text-textMuted leading-snug mt-0.5 line-clamp-2">
                      {option.description}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Message Input */}
        <form onSubmit={handleSubmit} className="flex gap-2 max-w-4xl mx-auto">
          <button
            type="button"
            onClick={onOpenUploader}
            disabled={isGenerating}
            title="Upload more PDFs or images"
            className="btn-secondary px-3 flex items-center justify-center shrink-0 disabled:opacity-50"
          >
            <Plus size={18} />
          </button>
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={
              hasDocuments
                ? `Mode: ${activeModeInfo.shortLabel} — e.g., 'Create 20 MCQs'...`
                : 'Add one or more PDFs, images, or notes first...'
            }
            disabled={isGenerating || !hasDocuments}
            className="flex-1 input-field disabled:opacity-50"
          />
          <button
            type="submit"
            disabled={!input.trim() || isGenerating || !hasDocuments}
            className="btn-primary disabled:opacity-50 flex items-center gap-2 shrink-0"
          >
            <Send size={18} />
          </button>
        </form>
      </div>
    </div>
  );
};

export default ChatInterface;
