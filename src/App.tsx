import React, { useState, useEffect } from 'react';
import Sidebar from './components/Sidebar';
import ChatInterface from './components/ChatInterface';
import DocumentUploadModal from './components/DocumentUploadModal';
import SettingsModal from './components/SettingsModal';
import AccountModal from './components/AccountModal';
import ExamRunner from './components/ExamRunner';
import ExamResultsView from './components/ExamResultsView';
import { ChatSession, DocumentData, ExamData, UserExamAttempt, ChatMessage } from './types';
import { 
  getSessions, saveSession, deleteSession, getDocument, saveDocument, 
  saveExam, getExam, saveAttempt, getAttempt 
} from './utils/storage';
import { generateExam } from './engine/mcqGenerator';
import { useSupabaseAuth } from './context/SupabaseAuthContext';

function App() {
  const { user, syncCloud } = useSupabaseAuth();
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isUploaderOpen, setIsUploaderOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [isGenerating, setIsGenerating] = useState(false);

  // Initialize sessions
  const [sessions, setSessions] = useState<Record<string, ChatSession>>(() => {
    const loaded = getSessions();
    if (Object.keys(loaded).length === 0) {
      const defaultSession: ChatSession = {
        id: Date.now().toString(),
        title: 'New Session',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
        exams: []
      };
      saveSession(defaultSession);
      return { [defaultSession.id]: defaultSession };
    }
    return loaded;
  });

  const [activeSessionId, setActiveSessionId] = useState<string | null>(() => {
    const loaded = getSessions();
    const keys = Object.keys(loaded);
    return keys.length > 0 ? keys[keys.length - 1] : null;
  });
  
  // App Modes: 'chat' | 'exam' | 'results'
  const [appMode, setAppMode] = useState<'chat' | 'exam' | 'results'>('chat');
  const [activeExamId, setActiveExamId] = useState<string | null>(null);
  const [activeAttemptId, setActiveAttemptId] = useState<string | null>(null);

  // Reload sessions helper
  const reloadData = () => {
    const loaded = getSessions();
    const keys = Object.keys(loaded);
    if (keys.length > 0) {
      setSessions(loaded);
      setActiveSessionId(keys[keys.length - 1]);
    } else {
      const defaultSession: ChatSession = {
        id: Date.now().toString(),
        title: 'New Session',
        createdAt: Date.now(),
        updatedAt: Date.now(),
        messages: [],
        exams: []
      };
      saveSession(defaultSession);
      setSessions({ [defaultSession.id]: defaultSession });
      setActiveSessionId(defaultSession.id);
    }
  };

  // When user logs in/out, refresh sessions
  useEffect(() => {
    reloadData();
  }, [user]);

  const handleNewSession = () => {
    const newSession: ChatSession = {
      id: Date.now().toString(),
      title: 'New Session',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      messages: [],
      exams: []
    };
    saveSession(newSession);
    setSessions(prev => ({ ...prev, [newSession.id]: newSession }));
    setActiveSessionId(newSession.id);
    setAppMode('chat');
    syncCloud();
  };

  const handleDeleteSession = (id: string) => {
    deleteSession(id);
    const updated = { ...sessions };
    delete updated[id];
    setSessions(updated);

    if (activeSessionId === id) {
      const remainingKeys = Object.keys(updated);
      if (remainingKeys.length > 0) {
        setActiveSessionId(remainingKeys[remainingKeys.length - 1]);
      } else {
        const newSession: ChatSession = {
          id: Date.now().toString(),
          title: 'New Session',
          createdAt: Date.now(),
          updatedAt: Date.now(),
          messages: [],
          exams: []
        };
        saveSession(newSession);
        setSessions({ [newSession.id]: newSession });
        setActiveSessionId(newSession.id);
      }
      setAppMode('chat');
    }
    syncCloud();
  };

  const handleDocumentUpload = (docData: DocumentData) => {
    saveDocument(docData);
    setIsUploaderOpen(false);

    if (activeSessionId) {
      const active = sessions[activeSessionId];
      if (active) {
        const updatedSession = { 
          ...active, 
          title: docData.name,
          documentId: docData.id,
          updatedAt: Date.now() 
        };
        saveSession(updatedSession);
        setSessions(prev => ({ ...prev, [activeSessionId]: updatedSession }));
      }
    }
    syncCloud();
  };

  const handleSendMessage = async (content: string) => {
    if (!activeSessionId || !sessions[activeSessionId]) return;
    const session = sessions[activeSessionId];
    
    // Optimistic user message
    const userMsg: ChatMessage = { id: `msg_${Date.now()}`, role: 'user', content, timestamp: Date.now() };
    const updatedSession = {
      ...session,
      messages: [...session.messages, userMsg],
      updatedAt: Date.now()
    };
    setSessions(prev => ({ ...prev, [activeSessionId]: updatedSession }));
    setIsGenerating(true);

    try {
      const docInput = session.documentId ? (getDocument(session.documentId) || '') : '';
      
      const newExam = await generateExam(content, docInput, session.exams);
      saveExam(newExam);

      const assistantMsg: ChatMessage = { 
        id: `msg_${Date.now()+1}`, 
        role: 'assistant', 
        content: `I've analyzed your study document using Gemini Multimodal API and generated a **${newExam.questions.length}-question mixed examination** based on your request!\n\n` +
                 `• **Direct Questions**: Factual definitions, word meanings, and formulas.\n` +
                 `• **Creative / Conceptual Questions**: Contextual completions, scenarios, and reasoning.`, 
        timestamp: Date.now(),
        examId: newExam.id
      };
      
      const finalSession = {
        ...updatedSession,
        messages: [...updatedSession.messages, assistantMsg],
        exams: [...updatedSession.exams, newExam.id],
        updatedAt: Date.now()
      };
      saveSession(finalSession);
      setSessions(prev => ({ ...prev, [activeSessionId]: finalSession }));
      syncCloud();
    } catch (e: any) {
      console.error(e);
      const errorMsg: ChatMessage = {
        id: `msg_${Date.now()+1}`,
        role: 'assistant',
        content: `⚠️ **Unable to generate exam**: ${e?.message || 'Please make sure study material has been added.'}`,
        timestamp: Date.now()
      };
      const finalSession = {
        ...updatedSession,
        messages: [...updatedSession.messages, errorMsg],
        updatedAt: Date.now()
      };
      saveSession(finalSession);
      setSessions(prev => ({ ...prev, [activeSessionId]: finalSession }));
    } finally {
      setIsGenerating(false);
    }
  };

  const handleStartExam = (examId: string) => {
    setActiveExamId(examId);
    setAppMode('exam');
  };

  const handleSubmitExam = (attempt: UserExamAttempt) => {
    saveAttempt(attempt);
    setActiveAttemptId(attempt.id);
    setActiveExamId(attempt.examId);

    // Save mistake record & exam completion into the Chat Session
    if (activeSessionId && sessions[activeSessionId]) {
      const session = sessions[activeSessionId];
      const exam = getExam(attempt.examId);
      const missedQuestions = exam ? exam.questions.filter(q => attempt.answers[q.id] !== q.correctAnswer) : [];
      const percentage = Math.round((attempt.score / attempt.totalQuestions) * 100);
      const mistakeCount = missedQuestions.length;

      const resultMsg: ChatMessage = {
        id: `msg_result_${Date.now()}`,
        role: 'assistant',
        content: `📊 **Exam Completed: ${exam?.title || 'Examination'}**\n\n` +
                 `• **Score**: ${attempt.score} / ${attempt.totalQuestions} (${percentage}%)\n` +
                 `• **Correct**: ${attempt.score} ✅\n` +
                 `• **Incorrect / Missed**: ${mistakeCount} ❌\n\n` +
                 (mistakeCount > 0 
                   ? `You have **${mistakeCount} mistaken questions** saved below. You can review your mistakes or generate a targeted practice exam anytime!`
                   : `🎉 **Perfect Score!** You answered every question correctly!`),
        timestamp: Date.now(),
        examId: attempt.examId,
        attemptId: attempt.id,
        mistakeCount
      };

      const updatedSession = {
        ...session,
        messages: [...session.messages, resultMsg],
        updatedAt: Date.now()
      };
      saveSession(updatedSession);
      setSessions(prev => ({ ...prev, [activeSessionId]: updatedSession }));
      syncCloud();
    }

    setAppMode('results');
  };

  const handlePracticeMistakes = (targetAttemptId?: string) => {
    if (!activeSessionId || !sessions[activeSessionId]) return;
    const attId = targetAttemptId || activeAttemptId;
    if (!attId) return;

    const attempt = getAttempt(attId);
    if (!attempt) return;

    const exam = getExam(attempt.examId);
    if (!exam) return;

    const missedQuestions = exam.questions.filter(q => attempt.answers[q.id] !== q.correctAnswer);
    if (missedQuestions.length === 0) {
      setAppMode('chat');
      handleSendMessage('Generate more practice questions');
      return;
    }

    const practiceExam: ExamData = {
      id: `exam_mistakes_${Date.now()}`,
      title: `Mistakes Practice Exam (${missedQuestions.length} Questions)`,
      questions: missedQuestions.map((q, idx) => ({
        ...q,
        id: `q_mistake_${Date.now()}_${idx}`
      })),
      createdAt: Date.now()
    };
    saveExam(practiceExam);

    const session = sessions[activeSessionId];
    const assistantMsg: ChatMessage = {
      id: `msg_mistakes_${Date.now()}`,
      role: 'assistant',
      content: `🎯 **Targeted Mistake Practice Ready!**\n\nI have gathered your **${missedQuestions.length} mistaken questions** into a targeted re-take exam so you can master your weak areas.`,
      timestamp: Date.now(),
      examId: practiceExam.id
    };

    const updatedSession = {
      ...session,
      messages: [...session.messages, assistantMsg],
      exams: [...session.exams, practiceExam.id],
      updatedAt: Date.now()
    };
    saveSession(updatedSession);
    setSessions(prev => ({ ...prev, [activeSessionId]: updatedSession }));
    syncCloud();

    setAppMode('chat');
  };

  const handleViewResults = (attemptId: string, examId: string) => {
    setActiveAttemptId(attemptId);
    setActiveExamId(examId);
    setAppMode('results');
  };

  const activeSession = (activeSessionId && sessions[activeSessionId]) 
    ? sessions[activeSessionId] 
    : (Object.values(sessions)[0] || null);
  const activeExam = activeExamId ? getExam(activeExamId) : null;
  const activeAttempt = activeAttemptId ? getAttempt(activeAttemptId) : null;

  return (
    <div className="flex h-screen w-full bg-background overflow-hidden text-textMain font-sans">
      <Sidebar 
        sessions={Object.values(sessions).sort((a,b) => b.updatedAt - a.updatedAt)} 
        activeSessionId={activeSession?.id || activeSessionId} 
        onSelectSession={(id) => { setActiveSessionId(id); setAppMode('chat'); }}
        onNewSession={handleNewSession}
        onDeleteSession={handleDeleteSession}
        onOpenSettings={() => setIsSettingsOpen(true)}
        onOpenAccount={() => setIsAccountOpen(true)}
      />
      
      <main className="flex-1 flex flex-col relative h-full bg-background overflow-hidden">
        {appMode === 'chat' && (
          activeSession ? (
            <ChatInterface 
              session={activeSession}
              onSendMessage={handleSendMessage}
              onOpenUploader={() => setIsUploaderOpen(true)}
              onStartExam={handleStartExam}
              onViewResults={handleViewResults}
              onPracticeMistakes={handlePracticeMistakes}
              onDeleteChat={() => handleDeleteSession(activeSession.id)}
              isGenerating={isGenerating}
            />
          ) : (
            <div className="flex-1 flex items-center justify-center">
              <button onClick={handleNewSession} className="btn-primary">Start a New Session</button>
            </div>
          )
        )}

        {appMode === 'exam' && activeExam && (
          <ExamRunner 
            exam={activeExam}
            onSubmit={handleSubmitExam}
            onCancel={() => setAppMode('chat')}
          />
        )}

        {appMode === 'results' && activeExam && activeAttempt && (
          <ExamResultsView 
            exam={activeExam}
            attempt={activeAttempt}
            onBackToChat={() => setAppMode('chat')}
            onPracticeMistakes={() => handlePracticeMistakes(activeAttempt.id)}
          />
        )}
      </main>

      {isUploaderOpen && (
        <DocumentUploadModal 
          onClose={() => setIsUploaderOpen(false)}
          onUploadSuccess={handleDocumentUpload}
        />
      )}

      <SettingsModal 
        isOpen={isSettingsOpen}
        onClose={() => setIsSettingsOpen(false)}
      />

      <AccountModal 
        isOpen={isAccountOpen}
        onClose={() => setIsAccountOpen(false)}
        onSyncSuccess={reloadData}
      />
    </div>
  );
}

export default App;
