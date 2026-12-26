import { MCQQuestion, DocumentData } from '../types';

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
 * Generates MCQs strictly from the attached document using Gemini API
 */
export const callGeminiExamGenerator = async (
  requestPrompt: string,
  documentInput: DocumentData | string,
  apiKey: string,
  customModel?: string
): Promise<MCQQuestion[]> => {
  const model = (customModel || getGeminiModel() || 'gemini-2.5-flash').trim();
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${apiKey.trim()}`;

  const systemInstruction = `You are an expert examination creator and professional academic examiner.
Your task is to analyze the provided study material (which could be an uploaded PDF document, textbook, notes, vocabulary list, or image) and generate a high-quality Multiple Choice Question (MCQ) examination based STRICTLY and ONLY on the provided document content.

CRITICAL INSTRUCTIONS:
1. STRICT ADHERENCE TO SOURCE MATERIAL:
   - Generate questions ONLY from the provided study material.
   - If the study material is English vocabulary, generate vocabulary questions (word definitions, closest meanings, synonyms, antonyms, contextual fill-in-the-blank sentences).
   - If the study material is Bengali, generate Bengali questions.
   - If the study material is Science, History, or Math, generate questions matching that exact subject.
   - NEVER invent unrelated subjects or generate random questions not found in the source material.

2. RANDOM & COMPREHENSIVE DOCUMENT SAMPLING (NOT SEQUENTIAL):
   - DO NOT generate questions sequentially page-by-page or in serial order from the beginning.
   - You MUST randomly sample questions from across the ENTIRE document (beginning, middle, end, different chapters, tables, and diverse pages).
   - Interleave and shuffle topics and words from different parts of the document so the exam provides a diverse and unpredictable test of the entire material.

3. QUESTION TYPES:
   - Direct Questions: Definitions, facts, word meanings, synonyms, antonyms, dates, or core principles.
   - Conceptual / Application Questions: Contextual fill-in-the-blanks, scenarios, and reasoning based on the source text.

4. OPTION QUALITY:
   - Options A, B, C, D must be plausible, natural, grammatically correct, and relevant to the subject.
   - Exactly ONE option must be correct.
   - Randomly distribute correct answers across A, B, C, and D evenly.

5. MATH & SCIENTIFIC NOTATION (Only when formulas appear in the source material):
   - If formulas appear in the source material, format them in standard LaTeX notation ($...$ for inline, $$...$$ for block).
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
      "whyCorrect": "Detailed explanation of why A is correct based on the text.",
      "whyIncorrect": "Why other options are incorrect.",
      "keyConcept": "Core concept summary."
    },
    "sourceCitation": "Page / Section Citation",
    "type": "direct",
    "difficulty": "medium",
    "conceptTags": ["Tag1", "Tag2"]
  }
]`;

  const userPromptText = `USER REQUEST: "${requestPrompt}"\n\nGenerate the requested MCQ exam now strictly from the attached study material in valid JSON array format without any markdown wrapper or backticks.`;

  const parts: any[] = [{ text: `${systemInstruction}\n\n${userPromptText}` }];
  let hasDocument = false;

  // Attach Document via Gemini Files API / Base64 / Text
  if (typeof documentInput === 'string') {
    if (documentInput.trim()) {
      parts.push({ text: `STUDY MATERIAL:\n"""\n${documentInput.substring(0, 50000)}\n"""` });
      hasDocument = true;
    }
  } else if (documentInput) {
    if (documentInput.fileData?.fileUri) {
      parts.push({
        fileData: {
          mimeType: documentInput.fileData.mimeType,
          fileUri: documentInput.fileData.fileUri
        }
      });
      hasDocument = true;
    } else if (documentInput.fileData?.base64 && documentInput.fileData?.mimeType) {
      parts.push({
        inlineData: {
          mimeType: documentInput.fileData.mimeType,
          data: documentInput.fileData.base64
        }
      });
      hasDocument = true;
    } else if (documentInput.textContent) {
      parts.push({ text: `STUDY MATERIAL:\n"""\n${documentInput.textContent.substring(0, 50000)}\n"""` });
      hasDocument = true;
    }
  }

  if (!hasDocument) {
    throw new Error('No study material found. Please upload your PDF or study notes first.');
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
        temperature: 0.2,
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
