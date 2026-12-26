import { DocumentData } from '../types';

/**
 * Converts a File (PDF, Image, Text) into DocumentData object.
 * Instant browser-side processing (<10ms) without heavy OCR workers.
 */
export const processFileForGemini = (file: File): Promise<DocumentData> => {
  return new Promise((resolve, reject) => {
    const isTextFile = file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md');
    
    if (isTextFile) {
      const reader = new FileReader();
      reader.onload = (e) => {
        const text = e.target?.result as string || '';
        resolve({
          id: `doc_${Date.now()}`,
          name: file.name,
          textContent: text,
          extractedAt: Date.now()
        });
      };
      reader.onerror = () => reject(new Error('Failed to read text file.'));
      reader.readAsText(file);
    } else {
      // For binary files (PDFs, Images), attach rawFile for 2GB Files API streaming + base64 fallback
      const reader = new FileReader();
      reader.onload = (e) => {
        const dataUrl = e.target?.result as string || '';
        const matches = dataUrl.match(/^data:(.+);base64,(.+)$/);
        const mimeType = matches ? matches[1] : (file.type || 'application/pdf');
        const base64 = matches ? matches[2] : undefined;

        resolve({
          id: `doc_${Date.now()}`,
          name: file.name,
          fileData: {
            mimeType,
            base64,
            rawFile: file
          },
          extractedAt: Date.now()
        });
      };
      reader.onerror = () => reject(new Error('Failed to read document file.'));
      reader.readAsDataURL(file);
    }
  });
};
