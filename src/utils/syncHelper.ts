export const exportDataToString = (payload: any): string => {
  try {
    const json = JSON.stringify(payload);
    // Simple URL-safe Base64 encoding
    return btoa(encodeURIComponent(json));
  } catch (e) {
    console.error('Export error:', e);
    return '';
  }
};

export const importDataFromString = (encoded: string): any => {
  try {
    const json = decodeURIComponent(atob(encoded));
    return JSON.parse(json);
  } catch (e) {
    console.error('Import error:', e);
    return null;
  }
};
