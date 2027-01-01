import { DocumentData } from '../types';

const createDocId = (): string => {
  return `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
};

/**
 * Converts a File (PDF, Image, Text) into a DocumentData object.
 * Uses collision-free IDs so multiple files can be processed in parallel.
 */
export const processFileForGemini = (file: File): Promise<DocumentData> => {
  return new Promise((resolve, reject) => {
    const isTextFile = file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md');

    if (isTextFile) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = (e.target?.result as string) || '';
        resolve({
          id: createDocId(),
          name: file.name,
          mimeType: file.type || 'text/plain',
          sizeBytes: file.size,
          textContent: text,
          extractedAt: Date.now()
        });
      };
      reader.onerror = () => reject(new Error(`Failed to read text file "${file.name}".`));
      reader.readAsText(file);
    } else {
      // For binary files (PDFs, Images), attach rawFile for Files API streaming + base64 fallback
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = (e.target?.result as string) || '';
        const matches = dataUrl.match(/^data:(.+);base64,(.+)$/);
        const mimeType = matches ? matches[1] : (file.type || 'application/pdf');
        const base64 = matches ? matches[2] : undefined;

        resolve({
          id: createDocId(),
          name: file.name,
          mimeType,
          sizeBytes: file.size,
          fileData: {
            mimeType,
            base64,
            rawFile: file
          },
          extractedAt: Date.now()
        });
      };
      reader.onerror = () => reject(new Error(`Failed to read document file "${file.name}".`));
      reader.readAsDataURL(file);
    }
  });
};
