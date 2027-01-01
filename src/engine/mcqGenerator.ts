import { ExamData, MCQQuestion, DocumentData, QuestionSourceMode } from '../types';
import { getGeminiApiKey, callGeminiExamGenerator } from './geminiService';
import { analyzeDocument } from './documentAnalyzer';
import { generateBlueprint } from './questionBlueprint';
import { QUESTION_MODE_MAP, DEFAULT_QUESTION_MODE } from '../constants/questionModes';

interface VocabEntry {
  word: string;
  pos?: string;
  meaning: string;
  banglaMeaning?: string;
  synonyms: string[];
  antonyms: string[];
  exampleSentence?: string;
  pageNumber?: number;
}

/**
 * Main Exam Generation Entry Point
 */
export const generateExam = async (
  request: string,
  documentInput: Array<DocumentData | string> | DocumentData | string,
  historyExamIds: string[] = [],
  questionMode: QuestionSourceMode = DEFAULT_QUESTION_MODE
): Promise<ExamData> => {
  const docsList: Array<DocumentData | string> = Array.isArray(documentInput)
    ? documentInput
    : documentInput
      ? [documentInput]
      : [];

  if (docsList.length === 0) {
    throw new Error('No study material found. Please upload one or more PDFs, images, or notes first.');
  }

  const modeInfo = QUESTION_MODE_MAP[questionMode] || QUESTION_MODE_MAP[DEFAULT_QUESTION_MODE];

  // 1. Check if Google Gemini API is configured
  const geminiKey = getGeminiApiKey();
  if (geminiKey) {
    try {
      console.log(`Generating exam (${questionMode}) using Google Gemini API across ${docsList.length} source(s)...`);
      const geminiQuestions = await callGeminiExamGenerator(request, docsList, geminiKey, undefined, questionMode);
      if (geminiQuestions.length > 0) {
        return {
          id: `exam_${Date.now()}`,
          title: `${modeInfo.shortLabel} Exam (${geminiQuestions.length} Questions)`,
          questions: geminiQuestions,
          questionMode,
          createdAt: Date.now()
        };
      }
    } catch (err: any) {
      console.warn('Gemini API call failed:', err);
      const msg = err.message || 'Unknown error';
      throw new Error(`Google Gemini AI Error: ${msg}. Please check your API Key / Model in Settings.`);
    }
  }

  // 2. Offline Fallback (Combine plain text content across all provided sources)
  const docText = docsList
    .map((item) => {
      if (typeof item === 'string') return item;
      if (item?.textContent) return `--- Source: ${item.name} ---\n${item.textContent}`;
      return '';
    })
    .filter(Boolean)
    .join('\n\n');

  const cleanDocText = sanitizeDocumentText(docText);

  if (!cleanDocText || cleanDocText.length < 20) {
    throw new Error('Please configure your Google Gemini API Key in Settings to read raw PDF/image files directly.');
  }

  const localExam = generateWithSmartLocalEngine(request, cleanDocText);
  return {
    ...localExam,
    title: `${modeInfo.shortLabel} – ${localExam.title}`,
    questionMode
  };
};

/**
 * Smart Local Generator for Vocabulary Lists, Textbooks, and Technical Notes
 */
const generateWithSmartLocalEngine = (request: string, documentText: string): ExamData => {
  const vocabEntries = parseVocabularyDocument(documentText);
  
  if (vocabEntries.length >= 3) {
    return generateVocabExam(request, vocabEntries);
  }

  return generateGeneralTextExam(request, documentText);
};

/**
 * Parses vocabulary lists with format: Word | [n./adj./v.] [Bangla] - [Meaning] | SYN: ... | ANT: ... | Example
 */
const parseVocabularyDocument = (text: string): VocabEntry[] => {
  const entries: VocabEntry[] = [];
  const lines = text.split('\n');
  
  let currentEntry: Partial<VocabEntry> | null = null;
  let currentPage = 1;

  for (let rawLine of lines) {
    const line = rawLine.trim();
    if (!line) continue;

    const pageMatch = line.match(/--- Page (\d+) ---/i);
    if (pageMatch) {
      currentPage = parseInt(pageMatch[1], 10);
      continue;
    }

    const wordMatch = line.match(/^([a-zA-Z]{3,20})\s*(?:n\.|v\.|adj\.|adv\.)?\s*([\u0980-\u09FF\s]*)[-–:=]\s*(.+)/i);
    if (wordMatch) {
      const extractedWord = wordMatch[1].trim().toLowerCase();
      if (extractedWord === 'syn' || extractedWord === 'ant') continue;

      if (currentEntry && currentEntry.word && currentEntry.meaning) {
        entries.push(completeVocabEntry(currentEntry, currentPage));
      }

      currentEntry = {
        word: extractedWord,
        pos: line.match(/\b(n\.|v\.|adj\.|adv\.)\b/i)?.[1]?.trim(),
        banglaMeaning: wordMatch[2]?.trim(),
        meaning: wordMatch[3]?.trim() || '',
        synonyms: [],
        antonyms: [],
        pageNumber: currentPage
      };
      continue;
    }

    if (currentEntry) {
      if (line.includes('SYN:') || line.includes('syn:')) {
        const synPart = line.split(/SYN:|syn:/i)[1];
        const synList = synPart.split(/[,;]/).map(s => s.trim().replace(/[^a-zA-Z\s]/g, '')).filter(s => s.length > 2);
        currentEntry.synonyms = [...(currentEntry.synonyms || []), ...synList];
      } else if (line.includes('ANT:') || line.includes('ant:')) {
        const antPart = line.split(/ANT:|ant:/i)[1];
        const antList = antPart.split(/[,;]/).map(s => s.trim().replace(/[^a-zA-Z\s]/g, '')).filter(s => s.length > 2);
        currentEntry.antonyms = [...(currentEntry.antonyms || []), ...antList];
      } else if (line.length > 20 && !line.includes('---') && !currentEntry.exampleSentence && !line.includes('[')) {
        currentEntry.exampleSentence = line.replace(/[^a-zA-Z0-9\s.,'?!]/g, '');
      }
    }
  }

  if (currentEntry && currentEntry.word && currentEntry.meaning && currentEntry.word !== 'syn' && currentEntry.word !== 'ant') {
    entries.push(completeVocabEntry(currentEntry, currentPage));
  }

  return entries;
};

const completeVocabEntry = (raw: Partial<VocabEntry>, pageNum: number): VocabEntry => {
  let cleanMeaning = raw.meaning ? raw.meaning.replace(/SYN:.*|ANT:.*/i, '')
    .replace(/[0-9<>()[\]]/g, '') 
    .replace(/\b[a-zA-Z]\b\s/g, '')
    .replace(/[^a-zA-Z\s-]/g, ' ') 
    .replace(/\s+/g, ' ')
    .trim() : 'definition';

  if (cleanMeaning) {
    const parts = cleanMeaning.split(' ');
    if (parts.length > 6) {
      cleanMeaning = parts.slice(0, 6).join(' ');
    }
    cleanMeaning = cleanMeaning.charAt(0).toUpperCase() + cleanMeaning.slice(1);
  } else {
    cleanMeaning = 'Definition';
  }
  
  return {
    word: raw.word || 'word',
    pos: raw.pos,
    meaning: cleanMeaning,
    banglaMeaning: raw.banglaMeaning,
    synonyms: raw.synonyms || [],
    antonyms: raw.antonyms || [],
    exampleSentence: raw.exampleSentence,
    pageNumber: raw.pageNumber || pageNum
  };
};

const generateVocabExam = (request: string, entries: VocabEntry[]): ExamData => {
  const numQuestionsMatch = request.match(/\b(\d+)\b/);
  const targetTotal = numQuestionsMatch ? Math.min(parseInt(numQuestionsMatch[1], 10), entries.length * 4) : Math.min(entries.length * 2, 20);

  const questions: MCQQuestion[] = [];
  const allWords = entries.map(e => e.word).filter(w => w.split(' ').length === 1 && w.length > 2);
  const allMeanings = entries.map(e => e.meaning).filter(m => m.length > 5 && m.length < 60);

  const promptVariations = [
    (w: string) => `What is the closest meaning of **${w}**?`,
    (w: string) => `What does **${w}** mean?`,
    (w: string) => `Choose the closest meaning of **${w}**.`,
    (w: string) => `**${w.charAt(0).toUpperCase() + w.slice(1)}** means:`
  ];

  const shuffledEntries = [...entries].sort(() => Math.random() - 0.5);

  let qIndex = 0;
  for (const entry of shuffledEntries) {
    if (questions.length >= targetTotal) break;

    const citation = entry.pageNumber ? `Page ${entry.pageNumber}` : 'Vocabulary List';

    const distractorMeanings = allMeanings
      .filter(m => m.toLowerCase() !== entry.meaning.toLowerCase())
      .sort(() => Math.random() - 0.5)
      .slice(0, 3);

    if (distractorMeanings.length >= 3) {
      const correctText = entry.meaning;
      const optionsList = [correctText, ...distractorMeanings].sort(() => Math.random() - 0.5);
      const keys = ['A', 'B', 'C', 'D'] as const;
      const correctLetter = keys[optionsList.indexOf(correctText)];

      const promptTemplate = promptVariations[qIndex % promptVariations.length];

      questions.push({
        id: `q_vocab_def_${qIndex++}`,
        text: promptTemplate(entry.word),
        options: {
          A: optionsList[0],
          B: optionsList[1],
          C: optionsList[2],
          D: optionsList[3]
        },
        correctAnswer: correctLetter,
        explanation: {
          whyCorrect: `"${entry.word}" means: ${correctText}.`,
          whyIncorrect: `The other options correspond to meanings of other words in the vocabulary list.`,
          keyConcept: `Vocabulary Definition`
        },
        sourceCitation: citation,
        type: 'direct',
        difficulty: 'medium',
        conceptTags: ['Vocabulary', 'Definition']
      });
    }
  }

  questions.sort(() => Math.random() - 0.5);

  return {
    id: `exam_${Date.now()}`,
    title: `Vocabulary Examination (${questions.length} Questions)`,
    questions,
    createdAt: Date.now()
  };
};

const generateGeneralTextExam = (request: string, documentText: string): ExamData => {
  const analysis = analyzeDocument(documentText);
  const { docType, sentences, vocabularyPool } = analysis;

  const blueprint = generateBlueprint(request, docType);
  const targetCount = blueprint.total;
  const questions: MCQQuestion[] = [];

  const cleanSentences = sentences.filter(s => s.text.length > 30 && s.text.length < 250);

  for (let i = 0; i < Math.min(targetCount, cleanSentences.length); i++) {
    const s = cleanSentences[i];
    const citation = s.pageNumber ? `Page ${s.pageNumber}` : 'Document Text';

    const distractorWords = vocabularyPool
      .filter(w => !s.text.toLowerCase().includes(w.toLowerCase()))
      .slice(0, 3);

    const correct = s.text;
    const distractors = [
      distractorWords[0] ? `Contradicts the core principle of ${distractorWords[0]}` : 'States an inverse proportional relationship',
      distractorWords[1] ? `Applies only under standard ${distractorWords[1]} conditions` : 'Produces zero net electrical response',
      distractorWords[2] ? `Requires complete isolation from ${distractorWords[2]}` : 'Causes permanent thermal distortion'
    ];

    const optionsList = [correct, ...distractors].sort(() => Math.random() - 0.5);
    const keys = ['A', 'B', 'C', 'D'] as const;
    const correctLetter = keys[optionsList.indexOf(correct)];

    questions.push({
      id: `q_gen_${Date.now()}_${i}`,
      text: `Which of the following statements is directly confirmed by the text regarding the subject on ${citation}?`,
      options: {
        A: optionsList[0],
        B: optionsList[1],
        C: optionsList[2],
        D: optionsList[3]
      },
      correctAnswer: correctLetter,
      explanation: {
        whyCorrect: `The source material directly states: "${s.text}"`,
        whyIncorrect: `The remaining options introduce assumptions not verified by the source text.`,
        keyConcept: `Direct Fact Verification`
      },
      sourceCitation: citation,
      type: i % 2 === 0 ? 'direct' : 'creative',
      difficulty: 'medium',
      conceptTags: ['Core Concept']
    });
  }

  questions.sort(() => Math.random() - 0.5);

  return {
    id: `exam_${Date.now()}`,
    title: `Study Examination (${questions.length} Questions)`,
    questions,
    createdAt: Date.now()
  };
};

const sanitizeDocumentText = (raw: string): string => {
  return raw
    .replace(/[¢¥€£¤§©®]/g, '')
    .replace(/\*["']\s*["']\*/g, '')
    .replace(/\b[A-Za-z0-9]{1,2}\b(?=\s+[A-Za-z0-9]{1,2}\b)/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
};
