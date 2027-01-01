import { MCQQuestion, DocumentData, QuestionSourceMode } from '../types';

export const GEMINI_API_KEY_STORAGE = 'gemini_api_key';
export const GEMINI_MODEL_STORAGE = 'gemini_selected_model';

export const DEFAULT_GEMINI_MODELS = [
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-3.6-flash',
  'gemini-1.5-flash',
  'gemini-1.5-pro'
];

export const getGeminiApiKey = (): string => {
  return localStorage.getItem(GEMINI_API_KEY_STORAGE) || import.meta.env.VITE_GEMINI_API_KEY || '';
};

export const setGeminiApiKey = (key: string): void => {
  localStorage.setItem(GEMINI_API_KEY_STORAGE, key.trim());
};

export const getGeminiModel = (): string => {
  return localStorage.getItem(GEMINI_MODEL_STORAGE) || 'gemini-2.5-flash';
};

export const setGeminiModel = (model: string): void => {
  localStorage.setItem(GEMINI_MODEL_STORAGE, model.trim());
};

/**
 * Validates the Gemini API key and dynamically fetches all supported models from Google
 */
export const fetchAvailableGeminiModels = async (apiKey: string): Promise<{ isValid: boolean; models: string[]; error?: string }> => {
  if (!apiKey || !apiKey.trim()) {
    return { isValid: false, models: [], error: 'API key is empty' };
  }

  try {
    const url = `https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey.trim()}`;
    const res = await fetch(url);
    
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      const msg = errData?.error?.message || `API error (HTTP ${res.status})`;
      return { isValid: false, models: [], error: msg };
    }

    const data = await res.json();
    const list: Array<{ name: string; supportedGenerationMethods?: string[] }> = data?.models || [];
    
    const fetchedNames = list
      .filter(m => {
        const name = m.name?.toLowerCase() || '';
        const methods = m.supportedGenerationMethods || [];
        return (name.includes('gemini') && (methods.length === 0 || methods.includes('generateContent')));
      })
      .map(m => m.name.replace(/^models\//, ''));

    const uniqueModels = Array.from(new Set([...fetchedNames, ...DEFAULT_GEMINI_MODELS]));

    return {
      isValid: true,
      models: uniqueModels.length > 0 ? uniqueModels : DEFAULT_GEMINI_MODELS
    };
  } catch (err: any) {
    return {
      isValid: false,
      models: [],
      error: err?.message || 'Network error connecting to Gemini API'
    };
  }
};

/**
 * Uploads a file (PDF/Images) directly to Google Gemini Files API with timeout protection
 */
export const uploadFileToGeminiFilesApi = async (
  file: Blob | File,
  displayName: string,
  mimeType: string,
  apiKey: string
): Promise<{ fileUri: string; name: string }> => {
  const cleanMimeType = mimeType || 'application/pdf';
  const boundary = `-------gemini_bound_${Date.now()}`;
  
  const metadata = JSON.stringify({ file: { display_name: displayName } });
  const fileBuffer = await file.arrayBuffer();

  const headerPart = `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n--${boundary}\r\nContent-Type: ${cleanMimeType}\r\n\r\n`;
  const footerPart = `\r\n--${boundary}--`;

  const headerBlob = new Blob([headerPart], { type: 'text/plain' });
  const footerBlob = new Blob([footerPart], { type: 'text/plain' });
  const multipartBlob = new Blob([headerBlob, fileBuffer, footerBlob], { type: `multipart/related; boundary=${boundary}` });

  const url = `https://generativelanguage.googleapis.com/upload/v1beta/files?key=${apiKey.trim()}`;
  
  // 6 second timeout to prevent browser stalls
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), 6000);

  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: {
        'X-Goog-Upload-Protocol': 'multipart',
        'Content-Type': `multipart/related; boundary=${boundary}`
      },
      body: multipartBlob,
      signal: controller.signal
    });

    clearTimeout(timeoutId);

    if (!response.ok) {
      const errData = await response.json().catch(() => ({}));
      const msg = errData?.error?.message || `HTTP ${response.status}`;
      throw new Error(`Gemini Files API Error: ${msg}`);
    }

    const result = await response.json();
    const fileObj = result?.file;
    if (!fileObj?.uri) {
      throw new Error('Gemini Files API did not return a valid file URI.');
    }

    return { fileUri: fileObj.uri, name: fileObj.name };
  } catch (err: any) {
    clearTimeout(timeoutId);
    throw err;
  }
};

/**
 * Robust JSON extraction & repair
 */
export const safelyParseGeminiJSON = (rawText: string): any => {
  let clean = rawText.trim();

  // Strip Markdown code fences if present
  clean = clean.replace(/^```(?:json)?\s*/i, '');
  clean = clean.replace(/\s*```$/i, '');
  clean = clean.trim();

  // Find array bracket bounds
  const firstBracket = clean.indexOf('[');
  const lastBracket = clean.lastIndexOf(']');
  if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
    clean = clean.substring(firstBracket, lastBracket + 1);
  }

  // 1. Direct parse attempt
  try {
    return JSON.parse(clean);
  } catch (initialErr) {
    console.warn('Initial JSON parse failed, attempting LaTeX/escape repairs...', initialErr);
  }

  // 2. Repair single-escaped backslashes in LaTeX strings
  try {
    const repaired = clean.replace(/"((?:\\.|[^"\\])*)"/g, (match, inner) => {
      const fixedInner = inner.replace(/\\([a-zA-Z]+|\{|\}|\[|\])/g, (m: string) => {
        if (m.startsWith('\\n') || m.startsWith('\\t') || m.startsWith('\\r') || m.startsWith('\\"')) {
          return m;
        }
        return '\\' + m;
      });
      return `"${fixedInner}"`;
    });
    return JSON.parse(repaired);
  } catch (escapeErr) {
    console.warn('Escape repair failed, attempting deep string cleanup...', escapeErr);
  }

  // 3. Last-resort cleanup
  try {
    const withoutTrailingCommas = clean
      .replace(/,\s*([\]}])/g, '$1')
      .replace(/\\(?!["\\/bfnrt]|u[0-9a-fA-F]{4})/g, '\\\\')
      .replace(/[\u0000-\u001F]+/g, (match) => {
        if (match === '\n' || match === '\r' || match === '\t') return match;
        return '';
      });
    return JSON.parse(withoutTrailingCommas);
  } catch (finalErr: any) {
    throw new Error(`Failed to parse AI response: ${finalErr?.message || 'Invalid JSON format'}`);
  }
};

/**
 * Builds mode-specific instructions for the 3 question generation styles
 */
const buildModeInstructions = (mode: QuestionSourceMode, sourceCount: number): { roleLine: string; rulesBlock: string; temperature: number } => {
  const multiSourceNote = sourceCount > 1
    ? `You have been given ${sourceCount} separate source files. Draw questions from ALL ${sourceCount} sources, synthesize connections between them when relevant, and include the exact source filename in "sourceCitation".`
    : `Include the exact source filename and page/section in "sourceCitation".`;

  if (mode === 'source_only') {
    return {
      roleLine: `Your task is to analyze ALL provided study material (${sourceCount} source${sourceCount > 1 ? 's' : ''}: PDFs, notes, vocabulary lists, or images) and generate a Multiple Choice Question (MCQ) examination based STRICTLY and EXCLUSIVELY on facts explicitly stated in those sources.`,
      rulesBlock: `1. MODE — SOURCES ONLY (STRICT):
   - Generate questions ONLY from facts, definitions, formulas, terms, and details directly present in the provided source(s).
   - DO NOT introduce outside knowledge, unmentioned concepts, or speculative scenarios not directly verifiable in the source material.
   - If the study material is English vocabulary, test only the words, meanings, synonyms, antonyms, and examples present in the source(s).
   - If the study material is Bengali, Science, History, or Math, match that exact subject and language strictly.
   - ${multiSourceNote}

2. QUESTION TYPES:
   - Focus on direct recall, accurate definitions, exact factual statements, formulas, and clearly stated relationships from the sources.
   - Set "type" to "direct" (or "numerical" if solving a problem directly given in the source).`,
      temperature: 0.15
    };
  }

  if (mode === 'intellectual_new') {
    return {
      roleLine: `Your task is to study ALL provided material (${sourceCount} source${sourceCount > 1 ? 's' : ''}: PDFs, notes, vocabulary lists, or images) and create 100% COMPLETELY NEW, ORIGINAL, INTELLECTUALLY CHALLENGING Multiple Choice Questions inspired by the concepts, principles, and themes in those sources.`,
      rulesBlock: `1. MODE — COMPLETELY NEW INTELLECTUAL QUESTIONS (ORIGINAL):
   - DO NOT copy sentences verbatim from the sources and DO NOT ask basic rote/definition recall questions.
   - Every single question MUST be a brand-new, original question crafted to test deep understanding, critical thinking, inference, problem-solving, edge cases, evaluation, or novel real-world application of the source concepts.
   - Keep the subject, domain, language (e.g., English or Bengali), and difficulty grounded in the topics taught by the uploaded source(s).
   - For vocabulary sources: write fresh contextual sentences, nuanced tone/usage comparisons, subtle synonym distinctions, or multi-clue inference questions instead of plain "What does X mean?".
   - For academic/technical sources: design novel scenarios, thought experiments, cause-and-effect chains, "what if" modifications, cross-concept comparisons, and multi-step analytical questions.
   - ${multiSourceNote} For "sourceCitation", reference the inspiring source concept (e.g., "Inspired by <filename> – <topic/section>").

2. QUESTION TYPES:
   - Use ONLY higher-order types: "creative", "application", or "numerical".`,
      temperature: 0.7
    };
  }

  // Default: 'source_plus_new'
  return {
    roleLine: `Your task is to analyze ALL provided study material (${sourceCount} source${sourceCount > 1 ? 's' : ''}: PDFs, notes, vocabulary lists, or images) and generate a balanced Multiple Choice Question (MCQ) examination combining direct source questions AND new intellectual questions inspired by the sources.`,
    rulesBlock: `1. MODE — SOURCES + INTELLECTUAL NEW (BALANCED MIX):
   - Generate approximately 50% DIRECT SOURCE questions (facts, definitions, formulas, and details clearly stated in the uploaded source(s)) and approximately 50% NEW INTELLECTUAL questions (original scenarios, analytical reasoning, inference, cross-source comparisons, and real-world applications built on the source concepts).
   - Keep the subject, domain, and language (e.g., English or Bengali) faithful to the provided source(s).
   - NEVER invent unrelated subjects that have no connection to the source material.
   - ${multiSourceNote}

2. QUESTION TYPES:
   - Tag direct source-based questions as "type": "direct".
   - Tag new intellectual/analytical questions as "type": "creative", "application", or "numerical".
   - Interleave both types throughout the exam rather than grouping all direct questions first.`,
    temperature: 0.45
  };
};

/**
 * Generates MCQs from one or multiple attached documents using Gemini API
 */
export const callGeminiExamGenerator = async (
  requestPrompt: string,
  documentInput: Array<DocumentData | string> | DocumentData | string,
  apiKey: string,
  customModel?: string,
  questionMode: QuestionSourceMode = 'source_plus_new'
): Promise<MCQQuestion[]> => {
  const model = (customModel || getGeminiModel() || 'gemini-2.5-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;

  // Normalize document inputs into a list
  const rawList: Array<DocumentData | string> = Array.isArray(documentInput)
    ? documentInput
    : documentInput
      ? [documentInput]
      : [];

  const validParts: Array<{ label: string; part: any }> = [];
  const maxTextPerDoc = Math.min(50000, Math.floor(120000 / Math.max(1, rawList.length)));

  rawList.forEach((docItem, idx) => {
    if (typeof docItem === 'string') {
      if (docItem.trim()) {
        validParts.push({
          label: `SOURCE ${idx + 1}: "Study Notes"`,
          part: { text: docItem.substring(0, maxTextPerDoc) }
        });
      }
      return;
    }

    if (!docItem) return;
    const label = `SOURCE ${idx + 1}: "${docItem.name || `Document ${idx + 1}`}"`;

    if (docItem.fileData?.fileUri) {
      validParts.push({
        label,
        part: {
          fileData: {
            mimeType: docItem.fileData.mimeType,
            fileUri: docItem.fileData.fileUri
          }
        }
      });
    } else if (docItem.fileData?.base64 && docItem.fileData?.mimeType) {
      validParts.push({
        label,
        part: {
          inlineData: {
            mimeType: docItem.fileData.mimeType,
            data: docItem.fileData.base64
          }
        }
      });
    } else if (docItem.textContent && docItem.textContent.trim()) {
      validParts.push({
        label,
        part: { text: docItem.textContent.substring(0, maxTextPerDoc) }
      });
    }
  });

  if (validParts.length === 0) {
    throw new Error('No readable study material found. Please upload your PDFs, images, or study notes first.');
  }

  const { roleLine, rulesBlock, temperature } = buildModeInstructions(questionMode, validParts.length);

  const systemInstruction = `You are an expert examination creator and professional academic examiner.
${roleLine}

CRITICAL INSTRUCTIONS:
${rulesBlock}

3. RANDOM & COMPREHENSIVE DOCUMENT SAMPLING (NOT SEQUENTIAL):
   - DO NOT generate questions sequentially page-by-page or in serial order from the beginning.
   - You MUST randomly sample across ALL provided sources and across the ENTIRE length of each document (beginning, middle, end, different chapters, tables, and images).
   - Interleave and shuffle topics and words from different sources and pages so the exam is diverse and unpredictable.

4. OPTION QUALITY:
   - Options A, B, C, D must be plausible, natural, grammatically correct, and relevant to the subject.
   - Distractors should be smart and realistic (avoid obviously silly choices).
   - Exactly ONE option must be correct.
   - Randomly distribute correct answers across A, B, C, and D evenly.

5. MATH & SCIENTIFIC NOTATION (Only when formulas appear in the subject/sources):
   - Format formulas in standard LaTeX notation ($...$ for inline, $$...$$ for block).
   - Double-escape backslashes in JSON strings (e.g. \\\\frac, \\\\sqrt).

6. OUTPUT FORMAT:
   - Output ONLY a valid raw JSON array of objects with the exact schema:
[
  {
    "id": "q_1",
    "text": "Question prompt here",
    "options": {
      "A": "Option A text",
      "B": "Option B text",
      "C": "Option C text",
      "D": "Option D text"
    },
    "correctAnswer": "A",
    "explanation": {
      "whyCorrect": "Detailed explanation of why A is correct.",
      "whyIncorrect": "Why other options are incorrect.",
      "keyConcept": "Core concept summary."
    },
    "sourceCitation": "Filename / Page / Section (or 'Inspired by <filename> – <concept>')",
    "type": "direct",
    "difficulty": "medium",
    "conceptTags": ["Tag1", "Tag2"]
  }
]`;

  const modeSummary =
    questionMode === 'source_only'
      ? 'STRICTLY from the attached source(s) only'
      : questionMode === 'intellectual_new'
        ? 'using 100% completely NEW intellectual reasoning questions inspired by the attached source(s)'
        : 'mixing direct questions from the attached source(s) with new intellectual questions inspired by them';

  const userPromptText = `USER REQUEST: "${requestPrompt}"\n\nGenerate the requested MCQ exam now (${modeSummary}) across ALL ${validParts.length} attached source(s) in valid JSON array format without any markdown wrapper or backticks.`;

  const parts: any[] = [{ text: `${systemInstruction}\n\n${userPromptText}` }];

  for (const item of validParts) {
    parts.push({ text: `\n--- ${item.label} ---` });
    parts.push(item.part);
  }

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({
      contents: [
        {
          role: 'user',
          parts
        }
      ],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json'
      }
    })
  });

  if (!response.ok) {
    const errorData = await response.json().catch(() => ({}));
    const message = errorData?.error?.message || `Gemini API returned status ${response.status}`;
    throw new Error(`Gemini API Error (${model}): ${message}`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text || '';
  
  const parsed = safelyParseGeminiJSON(rawText);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Gemini did not return a valid list of questions.');
  }

  return parsed.map((q: any, idx: number) => ({
    id: q.id || `q_${Date.now()}_${idx}`,
    text: q.text || 'Question text unavailable',
    options: {
      A: q.options?.A || 'Option A',
      B: q.options?.B || 'Option B',
      C: q.options?.C || 'Option C',
      D: q.options?.D || 'Option D'
    },
    correctAnswer: ['A', 'B', 'C', 'D'].includes(q.correctAnswer) ? q.correctAnswer : 'A',
    explanation: {
      whyCorrect: q.explanation?.whyCorrect || 'Correct as indicated in the text.',
      whyIncorrect: q.explanation?.whyIncorrect || 'Incorrect based on the source text.',
      keyConcept: q.explanation?.keyConcept || 'Core concept from source material.'
    },
    sourceCitation: q.sourceCitation || undefined,
    type: ['direct', 'creative', 'application', 'numerical'].includes(q.type) ? q.type : 'direct',
    difficulty: ['easy', 'medium', 'hard'].includes(q.difficulty) ? q.difficulty : 'medium',
    conceptTags: Array.isArray(q.conceptTags) ? q.conceptTags : ['Concept']
  }));
};
