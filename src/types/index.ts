export type DocumentData = {
  id: string;
  name: string;
  mimeType?: string;
  sizeBytes?: number;
  textContent?: string;
  fileData?: {
    mimeType: string;
    base64?: string;
    fileUri?: string;
    rawFile?: File;
  };
  pageCount?: number;
  extractedAt: number;
};

export type QuestionSourceMode = 'source_only' | 'source_plus_new' | 'intellectual_new';

export type MessageRole = 'user' | 'assistant' | 'system';

export type ChatMessage = {
  id: string;
  role: MessageRole;
  content: string;
  timestamp: number;
  examId?: string; // If this message generated an exam
  attemptId?: string; // If this message records an exam completion / mistakes
  mistakeCount?: number;
  questionMode?: QuestionSourceMode;
  sourceCount?: number;
};

export type QuestionType = 'direct' | 'creative' | 'application' | 'numerical';
export type Difficulty = 'easy' | 'medium' | 'hard';

export type MCQQuestion = {
  id: string;
  text: string;
  options: {
    A: string;
    B: string;
    C: string;
    D: string;
  };
  correctAnswer: 'A' | 'B' | 'C' | 'D';
  explanation: {
    whyCorrect: string;
    whyIncorrect: string;
    keyConcept: string;
  };
  sourceCitation?: string;
  type: QuestionType;
  difficulty: Difficulty;
  conceptTags: string[];
};

export type ExamBlueprint = {
  total: number;
  directRatio: number;
  creativeRatio: number;
};

export type ExamData = {
  id: string;
  title: string;
  questions: MCQQuestion[];
  questionMode?: QuestionSourceMode;
  createdAt: number;
};

export type UserAnswer = {
  questionId: string;
  selectedOption: 'A' | 'B' | 'C' | 'D' | null;
};

export type UserExamAttempt = {
  id: string;
  examId: string;
  answers: Record<string, 'A' | 'B' | 'C' | 'D'>;
  score: number;
  totalQuestions: number;
  completedAt: number;
};

export type ChatSession = {
  id: string;
  title: string;
  createdAt: number;
  updatedAt: number;
  documentId?: string; // Legacy single-document reference (kept for backward compatibility)
  documentIds?: string[]; // Multi-document references (PDFs, images, text files)
  questionMode?: QuestionSourceMode;
  messages: ChatMessage[];
  exams: string[]; // List of exam IDs generated in this session
};

export type PerformanceTopicData = {
  topic: string;
  correct: number;
  total: number;
};
