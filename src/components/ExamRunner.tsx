import React, { useState, useEffect, useRef } from 'react';
import { Clock, AlertTriangle, Play, Sparkles, ArrowLeft, Infinity as InfinityIcon } from 'lucide-react';
import { ExamData, UserExamAttempt } from '../types';
import MathRenderer from './MathRenderer';

interface ExamRunnerProps {
  exam: ExamData;
  onSubmit: (attempt: UserExamAttempt) => void;
  onCancel: () => void;
}

const ExamRunner: React.FC<ExamRunnerProps> = ({ exam, onSubmit, onCancel }) => {
  // Pre-exam Timer Customization States
  const [isStarted, setIsStarted] = useState(false);
  const defaultMinutes = Math.max(5, Math.ceil(exam.questions.length * 0.75));
  const [selectedMinutes, setSelectedMinutes] = useState<number | null>(defaultMinutes);
  const [customInput, setCustomInput] = useState(defaultMinutes.toString());
  const [isUntimed, setIsUntimed] = useState(false);

  // Active Exam States
  const [answers, setAnswers] = useState<Record<string, 'A' | 'B' | 'C' | 'D'>>({});
  const [timeLeft, setTimeLeft] = useState<number>(defaultMinutes * 60);
  const [elapsedTime, setElapsedTime] = useState<number>(0);
  const [showSubmitConfirm, setShowSubmitConfirm] = useState(false);
  const answersRef = useRef(answers);

  useEffect(() => {
    answersRef.current = answers;
  }, [answers]);

  // Timer Tick
  useEffect(() => {
    if (!isStarted) return;

    const timer = setInterval(() => {
      if (isUntimed) {
        setElapsedTime(prev => prev + 1);
      } else {
        setTimeLeft(prev => {
          if (prev <= 1) {
            clearInterval(timer);
            return 0;
          }
          return prev - 1;
        });
      }
    }, 1000);

    return () => clearInterval(timer);
  }, [isStarted, isUntimed]);

  // Auto-submit when time is up
  useEffect(() => {
    if (isStarted && !isUntimed && timeLeft === 0) {
      forceSubmit();
    }
  }, [timeLeft, isStarted, isUntimed]);

  const handleStartExam = () => {
    if (isUntimed) {
      setElapsedTime(0);
    } else {
      const minutes = selectedMinutes || parseInt(customInput, 10) || 10;
      setTimeLeft(minutes * 60);
    }
    setIsStarted(true);
  };

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  const handleSelectOption = (questionId: string, option: 'A' | 'B' | 'C' | 'D') => {
    setAnswers(prev => ({
      ...prev,
      [questionId]: option
    }));
  };

  const calculateScore = (currentAnswers: Record<string, 'A' | 'B' | 'C' | 'D'>) => {
    let score = 0;
    exam.questions.forEach(q => {
      if (currentAnswers[q.id] === q.correctAnswer) {
        score++;
      }
    });
    return score;
  };

  const forceSubmit = () => {
    const attempt: UserExamAttempt = {
      id: `attempt_${Date.now()}`,
      examId: exam.id,
      answers: answersRef.current,
      score: calculateScore(answersRef.current),
      totalQuestions: exam.questions.length,
      completedAt: Date.now()
    };
    onSubmit(attempt);
  };

  const handleSubmit = () => {
    const unansweredCount = exam.questions.length - Object.keys(answers).length;
    if (unansweredCount > 0 && !showSubmitConfirm) {
      setShowSubmitConfirm(true);
      return;
    }
    forceSubmit();
  };

  const scrollToQuestion = (idx: number) => {
    const element = document.getElementById(`question-${idx}`);
    if (element) {
      element.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const answeredCount = Object.keys(answers).length;
  const progressPercent = (answeredCount / exam.questions.length) * 100;
  const isTimeCritical = !isUntimed && timeLeft < 60;

  // PRE-EXAM CUSTOMIZATION SCREEN
  if (!isStarted) {
    const presets = [5, 10, 15, 20, 30, 45, 60];
    const currentMins = isUntimed ? 0 : (selectedMinutes || parseInt(customInput, 10) || 10);
    const paceSeconds = !isUntimed && currentMins > 0 ? Math.round((currentMins * 60) / exam.questions.length) : null;

    return (
      <div className="flex-1 flex items-center justify-center bg-background p-6">
        <div className="bg-surface border border-border rounded-2xl shadow-2xl max-w-xl w-full p-8 space-y-6">
          <div className="flex items-center justify-between border-b border-border pb-4">
            <div className="flex items-center gap-3">
              <button 
                onClick={onCancel}
                className="p-2 text-textMuted hover:text-textMain rounded-lg hover:bg-surfaceHover transition-colors"
                title="Back to Chat"
              >
                <ArrowLeft size={20} />
              </button>
              <div>
                <h2 className="text-xl font-bold text-textMain">{exam.title}</h2>
                <span className="text-xs text-textMuted">{exam.questions.length} Multiple Choice Questions</span>
              </div>
            </div>
            <div className="w-10 h-10 rounded-xl bg-primary/20 flex items-center justify-center text-primary">
              <Sparkles size={20} />
            </div>
          </div>

          {/* Time Customization Box */}
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <label className="text-sm font-semibold text-textMain flex items-center gap-2">
                <Clock size={16} className="text-primary" />
                Set Exam Duration
              </label>
              {paceSeconds && (
                <span className="text-xs text-textMuted font-mono">
                  ~{paceSeconds}s per question
                </span>
              )}
            </div>

            {/* Quick Presets */}
            <div className="grid grid-cols-4 gap-2">
              {presets.map((mins) => (
                <button
                  key={mins}
                  type="button"
                  onClick={() => {
                    setSelectedMinutes(mins);
                    setCustomInput(mins.toString());
                    setIsUntimed(false);
                  }}
                  className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all ${
                    !isUntimed && selectedMinutes === mins
                      ? 'border-primary bg-primary/20 text-primary shadow-sm'
                      : 'border-border bg-background text-textMuted hover:bg-surfaceHover hover:text-textMain'
                  }`}
                >
                  {mins} Mins
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setIsUntimed(true);
                  setSelectedMinutes(null);
                }}
                className={`py-2 px-3 rounded-lg border text-xs font-semibold transition-all flex items-center justify-center gap-1 ${
                  isUntimed
                    ? 'border-accent bg-accent/20 text-accent shadow-sm'
                    : 'border-border bg-background text-textMuted hover:bg-surfaceHover hover:text-textMain'
                }`}
              >
                <InfinityIcon size={14} /> Untimed
              </button>
            </div>

            {/* Custom Minutes Input */}
            {!isUntimed && (
              <div className="pt-2">
                <label className="block text-xs font-medium text-textMuted mb-1.5">
                  Or enter custom duration (minutes):
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min="1"
                    max="300"
                    value={customInput}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCustomInput(val);
                      const parsed = parseInt(val, 10);
                      if (parsed > 0) {
                        setSelectedMinutes(parsed);
                      }
                    }}
                    className="input-field w-32 font-mono text-sm py-2"
                    placeholder="Minutes"
                  />
                  <span className="text-sm text-textMuted">Minutes ({parseInt(customInput, 10) * 60 || 0} seconds)</span>
                </div>
              </div>
            )}
          </div>

          {/* Exam Summary Notice */}
          <div className="p-4 bg-background border border-border rounded-xl text-xs space-y-1.5 text-textMuted">
            <div className="flex justify-between text-textMain font-medium">
              <span>Total Questions:</span>
              <span>{exam.questions.length}</span>
            </div>
            <div className="flex justify-between text-textMain font-medium">
              <span>Time Allowed:</span>
              <span>{isUntimed ? 'No Time Limit (Practice Mode)' : `${currentMins} Minutes`}</span>
            </div>
          </div>

          {/* Actions */}
          <div className="flex gap-3 pt-2">
            <button
              onClick={onCancel}
              className="btn-secondary flex-1 py-3"
            >
              Cancel
            </button>
            <button
              onClick={handleStartExam}
              className="btn-primary flex-1 py-3 flex items-center justify-center gap-2 text-base font-semibold shadow-lg shadow-primary/20"
            >
              <Play size={18} />
              Start Exam Now
            </button>
          </div>
        </div>
      </div>
    );
  }

  // ACTIVE EXAM VIEW
  return (
    <div className="flex-1 flex flex-col h-screen bg-background">
      {/* Header */}
      <div className="h-16 border-b border-border flex items-center justify-between px-6 bg-surface shrink-0">
        <div className="flex items-center gap-4">
          <button onClick={onCancel} className="text-textMuted hover:text-textMain transition-colors text-sm">
            Exit
          </button>
          <div className="h-6 w-px bg-border" />
          <h2 className="font-semibold truncate max-w-sm text-sm md:text-base">{exam.title}</h2>
        </div>

        {/* Timer */}
        <div className="flex items-center gap-4">
          {isUntimed ? (
            <div className="flex items-center gap-2 text-accent font-mono text-base px-3 py-1 bg-accent/10 border border-accent/20 rounded-lg">
              <Clock size={16} />
              <span>{formatTime(elapsedTime)}</span>
              <span className="text-xs font-sans text-accent/80 font-normal">(Untimed)</span>
            </div>
          ) : (
            <div className={`flex items-center gap-2 font-mono text-base px-3 py-1 rounded-lg border ${
              isTimeCritical 
                ? 'text-error border-error/30 bg-error/10 font-bold animate-pulse' 
                : 'text-textMain border-border bg-background'
            }`}>
              <Clock size={16} className={isTimeCritical ? 'text-error' : 'text-primary'} />
              <span>{formatTime(timeLeft)}</span>
            </div>
          )}

          <button 
            onClick={handleSubmit}
            className="btn-primary text-sm px-4 py-2 flex items-center gap-2"
          >
            Submit Exam
          </button>
        </div>
      </div>

      <div className="flex-1 flex overflow-hidden">
        {/* Main Content - Scrolling List */}
        <div className="flex-1 overflow-y-auto p-8 flex justify-center scroll-smooth">
          <div className="max-w-3xl w-full">
            
            {/* Progress */}
            <div className="mb-8 sticky top-0 z-10 bg-background/80 backdrop-blur-md pb-4 pt-2">
              <div className="flex justify-between text-sm text-textMuted mb-2">
                <span className="font-medium text-textMain">All Questions</span>
                <span>{answeredCount} of {exam.questions.length} Answered ({Math.round(progressPercent)}%)</span>
              </div>
              <div className="h-2 w-full bg-surface rounded-full overflow-hidden">
                <div 
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </div>

            {/* Render ALL Questions */}
            {exam.questions.map((currentQuestion, index) => (
              <div key={currentQuestion.id} id={`question-${index}`} className="glass-panel p-8 mb-8 scroll-mt-24">
                <div className="flex justify-between items-center mb-6 border-b border-border pb-4">
                  <h3 className="text-lg font-bold">Question {index + 1}</h3>
                  <div className="flex gap-2">
                    <span className="px-2 py-1 rounded bg-surface border border-border text-xs text-textMuted uppercase font-semibold">
                      {currentQuestion.type}
                    </span>
                    <span className="px-2 py-1 rounded bg-surface border border-border text-xs text-textMuted uppercase font-semibold">
                      {currentQuestion.difficulty}
                    </span>
                  </div>
                </div>
                
                <div className="text-xl mb-8 leading-relaxed">
                  <MathRenderer content={currentQuestion.text} />
                </div>

                <div className="space-y-3">
                  {(['A', 'B', 'C', 'D'] as const).map(optionKey => {
                    const isSelected = answers[currentQuestion.id] === optionKey;
                    return (
                      <button
                        key={optionKey}
                        onClick={() => handleSelectOption(currentQuestion.id, optionKey)}
                        className={`w-full text-left p-4 rounded-xl border-2 transition-all flex items-center gap-4 ${
                          isSelected 
                            ? 'border-primary bg-primary/10' 
                            : 'border-border bg-surface hover:border-textMuted'
                        }`}
                      >
                        <div className={`w-8 h-8 rounded-full flex items-center justify-center font-bold text-sm ${
                          isSelected ? 'bg-primary text-white' : 'bg-background text-textMuted border border-border'
                        }`}>
                          {optionKey}
                        </div>
                        <div className="flex-1 text-lg">
                          <MathRenderer content={currentQuestion.options[optionKey]} />
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <div className="flex justify-center mt-8 mb-16">
              <button onClick={handleSubmit} className="btn-primary py-4 px-12 text-lg w-full max-w-sm">
                Finish & Submit Exam
              </button>
            </div>
          </div>
        </div>

        {/* Right Sidebar - Question Grid Mini-map */}
        <div className="w-64 bg-surface border-l border-border p-4 flex flex-col shrink-0">
          <h3 className="font-semibold text-sm text-textMuted uppercase tracking-wider mb-4">Question Navigator</h3>
          <div className="grid grid-cols-4 gap-2 overflow-y-auto pr-2 pb-10">
            {exam.questions.map((q, idx) => {
              const isAnswered = !!answers[q.id];
              return (
                <button
                  key={q.id}
                  onClick={() => scrollToQuestion(idx)}
                  className={`aspect-square rounded-lg flex items-center justify-center text-sm font-medium transition-colors border ${
                    isAnswered
                      ? 'border-success/50 bg-success/20 text-success'
                      : 'border-border bg-background text-textMuted hover:bg-surfaceHover'
                  }`}
                  title={isAnswered ? 'Answered' : 'Unanswered'}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          
          <div className="mt-auto pt-4 border-t border-border">
            <div className="flex items-center gap-2 text-sm mb-2 text-textMuted">
               <div className="w-3 h-3 rounded bg-success/20 border border-success/50"></div>
               <span>Answered</span>
            </div>
            <div className="flex items-center gap-2 text-sm text-textMuted">
               <div className="w-3 h-3 rounded bg-background border border-border"></div>
               <span>Unanswered</span>
            </div>
          </div>
        </div>
      </div>

      {/* Submit Confirm Modal */}
      {showSubmitConfirm && (
        <div className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center z-50 p-4">
          <div className="bg-surface border border-border rounded-xl shadow-2xl p-6 max-w-sm w-full">
            <div className="flex items-center gap-3 mb-4 text-error">
              <AlertTriangle size={24} />
              <h3 className="text-xl font-bold">Incomplete Exam</h3>
            </div>
            <p className="text-textMuted mb-6">
              You have {exam.questions.length - Object.keys(answers).length} unanswered questions. Are you sure you want to submit?
            </p>
            <div className="flex gap-3 justify-end">
              <button onClick={() => setShowSubmitConfirm(false)} className="btn-secondary">
                Go Back
              </button>
              <button onClick={() => { setShowSubmitConfirm(false); forceSubmit(); }} className="btn-primary bg-error hover:bg-error/90 ring-error border-none">
                Submit Anyway
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ExamRunner;
