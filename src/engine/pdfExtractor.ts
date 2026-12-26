import { processFileForGemini } from './fileReaderHelper';

export { processFileForGemini };

/**
 * Sanitizes and cleans plain text string
 */
export const repairFontArtifacts = (text: string): string => {
  return text
    .replace(/\uFB01/g, 'fi')
    .replace(/\uFB02/g, 'fl')
    .replace(/\uFB00/g, 'ff')
    .replace(/\uFB03/g, 'ffi')
    .replace(/\uFB04/g, 'ffl')
    .replace(/\u201C|\u201D/g, '"')
    .replace(/\u2018|\u2019/g, "'")
    .replace(/(\w+)-\s*\n\s*(\w+)/g, '$1$2')
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
};
