import React, { useState, useEffect, useCallback } from 'react';
import {
  UploadCloud,
  FileText,
  X,
  AlertCircle,
  Sparkles,
  Image as ImageIcon,
  Trash2,
  Check,
  CheckCircle2,
  Loader2
} from 'lucide-react';
import { DocumentData } from '../types';
import { getGeminiApiKey, uploadFileToGeminiFilesApi } from '../engine/geminiService';
import { processFileForGemini } from '../engine/fileReaderHelper';

interface DocumentUploadModalProps {
  onClose: () => void;
  onUploadSuccess: (documents: DocumentData[]) => void;
  existingCount?: number;
}

type FileItemStatus = 'pending' | 'uploading' | 'uploaded' | 'error';

interface StagedFileItem {
  key: string;
  file?: File;
  name: string;
  size: number;
  isImage: boolean;
  status: FileItemStatus;
  errorMsg?: string;
  doc?: DocumentData;
}

const ACCEPTED_MIME_TYPES = [
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/plain',
  'text/markdown'
];

const formatFileSize = (bytes: number): string => {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
};

const isSupportedFile = (file: File): boolean => {
  if (ACCEPTED_MIME_TYPES.includes(file.type)) return true;
  const lower = file.name.toLowerCase();
  return lower.endsWith('.pdf') || lower.endsWith('.png') || lower.endsWith('.jpg') ||
         lower.endsWith('.jpeg') || lower.endsWith('.webp') || lower.endsWith('.txt') || lower.endsWith('.md');
};

const isImageFile = (file: File): boolean => {
  return file.type.startsWith('image/') || /\.(png|jpe?g|webp)$/i.test(file.name);
};

const makeFileKey = (file: File): string => `${file.name}_${file.size}_${file.lastModified}`;

const DocumentUploadModal: React.FC<DocumentUploadModalProps> = ({
  onClose,
  onUploadSuccess,
  existingCount = 0
}) => {
  const [activeTab, setActiveTab] = useState<'upload' | 'paste'>('upload');
  const [stagedItems, setStagedItems] = useState<StagedFileItem[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  const [pastedText, setPastedText] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [progressStatus, setProgressStatus] = useState('');
  const [error, setError] = useState('');

  const addFilesToQueue = useCallback((incoming: File[]) => {
    const valid: File[] = [];
    const rejected: string[] = [];

    for (const file of incoming) {
      if (isSupportedFile(file)) {
        valid.push(file);
      } else {
        rejected.push(file.name);
      }
    }

    if (rejected.length > 0) {
      setError(`Unsupported file type skipped: ${rejected.join(', ')}. Supported: PDF, PNG, JPG, WEBP, TXT, MD.`);
    } else {
      setError('');
    }

    if (valid.length > 0) {
      setStagedItems(prev => {
        const next = [...prev];
        for (const f of valid) {
          const key = makeFileKey(f);
          if (!next.some(item => item.key === key)) {
            next.push({
              key,
              file: f,
              name: f.name,
              size: f.size,
              isImage: isImageFile(f),
              status: 'pending'
            });
          }
        }
        return next;
      });
      setActiveTab('upload');
    }
  }, []);

  useEffect(() => {
    const handlePaste = (e: ClipboardEvent) => {
      if (!e.clipboardData || !e.clipboardData.items) return;

      const pastedImages: File[] = [];
      const items = e.clipboardData.items;

      for (let i = 0; i < items.length; i++) {
        if (items[i].type.indexOf('image') !== -1) {
          const file = items[i].getAsFile();
          if (file) {
            const ext = file.type.split('/')[1] || 'png';
            const named = new File(
              [file],
              `screenshot_${new Date().toISOString().replace(/[:.]/g, '-')}_${i + 1}.${ext}`,
              { type: file.type }
            );
            pastedImages.push(named);
          }
        }
      }

      if (pastedImages.length > 0) {
        if (e.target instanceof HTMLTextAreaElement) {
          e.preventDefault();
        }
        addFilesToQueue(pastedImages);
      }
    };

    window.addEventListener('paste', handlePaste);
    return () => window.removeEventListener('paste', handlePaste);
  }, [addFilesToQueue]);

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    addFilesToQueue(Array.from(fileList));
    e.target.value = '';
  };

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    if (!isLoading) setIsDragging(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (isLoading) return;
    const dropped = Array.from(e.dataTransfer.files || []);
    if (dropped.length > 0) {
      addFilesToQueue(dropped);
    }
  };

  const handleRemoveItem = (key: string) => {
    setStagedItems(prev => prev.filter(item => item.key !== key));
  };

  const pendingItems = stagedItems.filter(item => item.status === 'pending' || item.status === 'error');
  const uploadedItems = stagedItems.filter(item => item.status === 'uploaded' && item.doc);

  const handleUploadPending = async () => {
    const toUpload = stagedItems.filter(
      item => (item.status === 'pending' || item.status === 'error') && item.file
    );
    if (toUpload.length === 0) return;

    const apiKey = getGeminiApiKey();
    const hasBinaryFile = toUpload.some(
      item => item.file && !(item.file.type === 'text/plain' || item.file.name.endsWith('.txt') || item.file.name.endsWith('.md'))
    );

    if (hasBinaryFile && !apiKey) {
      setError('Please enter your free Google Gemini API Key in "AI Settings" first so Gemini can read PDF and image documents directly.');
      return;
    }

    setIsLoading(true);
    setError('');

    const failedFiles: string[] = [];

    for (let i = 0; i < toUpload.length; i++) {
      const item = toUpload[i];
      const file = item.file!;
      const isTextFile = file.type === 'text/plain' || file.name.endsWith('.txt') || file.name.endsWith('.md');

      setStagedItems(prev =>
        prev.map(entry =>
          entry.key === item.key ? { ...entry, status: 'uploading', errorMsg: undefined } : entry
        )
      );
      setProgressStatus(`Processing ${i + 1}/${toUpload.length}: "${file.name}"...`);

      try {
        const doc = await processFileForGemini(file);

        if (!isTextFile && apiKey) {
          setProgressStatus(`Uploading ${i + 1}/${toUpload.length}: "${file.name}" to Google Gemini API...`);
          try {
            const mimeType = doc.fileData?.mimeType || file.type || 'application/pdf';
            const { fileUri } = await uploadFileToGeminiFilesApi(file, file.name, mimeType, apiKey);
            doc.fileData = {
              ...doc.fileData,
              mimeType,
              fileUri
            };
          } catch (uploadErr) {
            console.warn(`Files API upload fallback to inline Base64 for "${file.name}":`, uploadErr);
          }
        }

        setStagedItems(prev =>
          prev.map(entry =>
            entry.key === item.key ? { ...entry, status: 'uploaded', doc, errorMsg: undefined } : entry
          )
        );
      } catch (err: any) {
        const msg = err?.message || 'Error';
        console.error(`Failed processing "${file.name}":`, err);
        failedFiles.push(`${file.name} (${msg})`);
        setStagedItems(prev =>
          prev.map(entry =>
            entry.key === item.key ? { ...entry, status: 'error', errorMsg: msg } : entry
          )
        );
      }
    }

    if (failedFiles.length > 0) {
      setError(`Failed to upload: ${failedFiles.join(', ')}`);
    }
    setProgressStatus('');
    setIsLoading(false);
  };

  const handlePasteSubmit = () => {
    if (!pastedText.trim() || pastedText.trim().length < 10) {
      setError('Please paste study text (at least 10 characters) before submitting.');
      return;
    }
    const trimmed = pastedText.trim();
    const previewName = trimmed.substring(0, 25).replace(/\n/g, ' ') + '...';
    const doc: DocumentData = {
      id: `doc_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
      name: `Pasted Text (${previewName})`,
      mimeType: 'text/plain',
      sizeBytes: new Blob([trimmed]).size,
      textContent: trimmed,
      extractedAt: Date.now()
    };

    setStagedItems(prev => [
      ...prev,
      {
        key: doc.id,
        name: doc.name,
        size: doc.sizeBytes || 0,
        isImage: false,
        status: 'uploaded',
        doc
      }
    ]);
    setPastedText('');
    setError('');
    setActiveTab('upload');
  };

  const handleDone = () => {
    const docs = uploadedItems
      .map(item => item.doc)
      .filter((d): d is DocumentData => Boolean(d));
    if (docs.length > 0) {
      onUploadSuccess(docs);
    } else {
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-surface border border-border rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-4 border-b border-border shrink-0">
          <div className="flex items-center gap-2">
            <Sparkles className="text-primary" size={20} />
            <div>
              <h2 className="text-xl font-bold text-textMain">Add Study Materials</h2>
              {existingCount > 0 && (
                <p className="text-xs text-textMuted">
                  {existingCount} source{existingCount > 1 ? 's' : ''} already in this chat — new files will be added alongside them.
                </p>
              )}
            </div>
          </div>
          <button
            onClick={onClose}
            disabled={isLoading}
            className="text-textMuted hover:text-textMain transition-colors disabled:opacity-50"
          >
            <X size={20} />
          </button>
        </div>

        <div className="flex border-b border-border shrink-0">
          <button
            className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'upload' ? 'text-primary border-b-2 border-primary' : 'text-textMuted hover:text-textMain'}`}
            onClick={() => setActiveTab('upload')}
            disabled={isLoading}
          >
            Upload Multiple PDFs / Images / Text
            {stagedItems.length > 0 && (
              <span className="ml-2 px-1.5 py-0.5 text-[11px] rounded-full bg-primary/20 text-primary font-semibold">
                {stagedItems.length}
              </span>
            )}
          </button>
          <button
            className={`flex-1 py-3 text-sm font-medium transition-colors ${activeTab === 'paste' ? 'text-primary border-b-2 border-primary' : 'text-textMuted hover:text-textMain'}`}
            onClick={() => setActiveTab('paste')}
            disabled={isLoading}
          >
            Paste Text Notes
          </button>
        </div>

        <div className="p-6 overflow-y-auto relative space-y-4">
          {error && (
            <div className="p-3 rounded bg-error/10 border border-error/20 text-error text-sm flex items-start gap-2">
              <AlertCircle size={18} className="shrink-0 mt-0.5" />
              <div>{error}</div>
            </div>
          )}

          {activeTab === 'upload' && (
            <>
              <div
                onDragOver={handleDragOver}
                onDragLeave={handleDragLeave}
                onDrop={handleDrop}
                className={`border-2 border-dashed rounded-xl p-8 flex flex-col items-center justify-center text-center transition-colors relative cursor-pointer ${
                  isDragging
                    ? 'border-primary bg-primary/10'
                    : 'border-border hover:bg-surfaceHover'
                }`}
              >
                <input
                  type="file"
                  multiple
                  accept="application/pdf, image/png, image/jpeg, image/webp, text/plain, .txt, .md"
                  className="absolute inset-0 opacity-0 cursor-pointer"
                  onChange={handleFileInputChange}
                  disabled={isLoading}
                />
                <div className="flex gap-4 mb-3 text-primary">
                  <UploadCloud size={40} />
                  <ImageIcon size={40} />
                </div>
                <h3 className="text-base font-semibold text-textMain mb-1">
                  Click or drag one or more PDFs / Images here
                </h3>
                <p className="text-xs text-textMuted max-w-md">
                  Select multiple files at once, add more batches, or press <strong>Ctrl+V</strong> to add screenshots. Gemini reads all sources together.
                </p>
              </div>

              {stagedItems.length > 0 && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between text-xs text-textMuted">
                    <span className="font-semibold text-textMain">
                      Selected Files ({stagedItems.length})
                    </span>
                    {!isLoading && (
                      <button
                        onClick={() => setStagedItems([])}
                        className="text-textMuted hover:text-error flex items-center gap-1 transition-colors"
                      >
                        <Trash2 size={12} /> Clear all
                      </button>
                    )}
                  </div>

                  <div className="max-h-48 overflow-y-auto space-y-1.5 pr-1">
                    {stagedItems.map((item) => (
                      <div
                        key={item.key}
                        className={`flex items-center justify-between gap-3 px-3 py-2 rounded-lg bg-background border ${
                          item.status === 'uploaded'
                            ? 'border-success/40'
                            : item.status === 'error'
                              ? 'border-error/40'
                              : 'border-border'
                        }`}
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          {item.isImage ? (
                            <ImageIcon size={16} className="text-accent shrink-0" />
                          ) : (
                            <FileText size={16} className="text-primary shrink-0" />
                          )}
                          <span className="text-sm text-textMain truncate" title={item.name}>
                            {item.name}
                          </span>
                          <span className="text-[11px] text-textMuted shrink-0 font-mono">
                            {formatFileSize(item.size)}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {item.status === 'uploading' && (
                            <span className="text-[11px] text-primary flex items-center gap-1 font-medium">
                              <Loader2 size={13} className="animate-spin" /> Uploading...
                            </span>
                          )}
                          {item.status === 'uploaded' && (
                            <span className="text-[11px] px-2 py-0.5 rounded-full bg-success/15 text-success border border-success/30 flex items-center gap-1 font-medium">
                              <CheckCircle2 size={12} /> Uploaded
                            </span>
                          )}
                          {item.status === 'error' && (
                            <span
                              className="text-[11px] px-2 py-0.5 rounded-full bg-error/15 text-error border border-error/30 font-medium"
                              title={item.errorMsg}
                            >
                              Failed
                            </span>
                          )}
                          <button
                            onClick={() => handleRemoveItem(item.key)}
                            disabled={isLoading}
                            title="Remove file"
                            className="p-1 text-textMuted hover:text-error rounded transition-colors disabled:opacity-40 shrink-0"
                          >
                            <X size={14} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {isLoading && (
                <div className="p-3 rounded-lg bg-primary/10 border border-primary/20 text-primary text-sm font-medium flex items-center gap-2.5">
                  <div className="w-4 h-4 border-2 border-primary border-t-transparent rounded-full animate-spin shrink-0" />
                  <span className="truncate">{progressStatus}</span>
                </div>
              )}

              {!isLoading && uploadedItems.length > 0 && pendingItems.length === 0 && (
                <div className="p-3 rounded-lg bg-success/10 border border-success/25 text-success text-sm font-medium flex items-center gap-2">
                  <CheckCircle2 size={17} className="shrink-0" />
                  <span>
                    {uploadedItems.length} file{uploadedItems.length > 1 ? 's' : ''} uploaded! Add more files above or click <strong>Done</strong> to continue.
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between pt-2 border-t border-border gap-3">
                <span className="text-xs text-textMuted">
                  PDF, PNG, JPG, WEBP, TXT, MD supported
                </span>
                <div className="flex items-center gap-2">
                  <button
                    onClick={onClose}
                    disabled={isLoading}
                    className="btn-secondary text-sm px-4 py-2 disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  {pendingItems.length > 0 && (
                    <button
                      onClick={handleUploadPending}
                      disabled={isLoading}
                      className={`${uploadedItems.length > 0 ? 'btn-secondary border-primary/50 text-primary' : 'btn-primary'} text-sm px-4 py-2 flex items-center gap-2 disabled:opacity-50`}
                    >
                      <UploadCloud size={16} />
                      {uploadedItems.length > 0
                        ? `Upload ${pendingItems.length} More`
                        : `Upload ${pendingItems.length} File${pendingItems.length > 1 ? 's' : ''}`}
                    </button>
                  )}

                  {uploadedItems.length > 0 && (
                    <button
                      onClick={handleDone}
                      disabled={isLoading}
                      className="px-5 py-2 bg-success hover:bg-success/90 text-white font-semibold rounded-lg text-sm transition-colors flex items-center gap-2 disabled:opacity-50 shadow-sm"
                    >
                      <Check size={16} />
                      Done
                    </button>
                  )}
                </div>
              </div>
            </>
          )}

          {activeTab === 'paste' && (
            <div className="flex flex-col h-64">
              <textarea
                value={pastedText}
                onChange={(e) => setPastedText(e.target.value)}
                placeholder="Paste text notes directly here, or press Ctrl+V to add screenshot images to the Upload tab..."
                className="flex-1 input-field resize-none mb-4 font-mono text-sm"
                disabled={isLoading}
              />
              <div className="flex justify-between items-center">
                <div className="text-xs text-textMuted flex items-center gap-1">
                  <ImageIcon size={14} /> Pasting a screenshot (Ctrl+V) queues it in the Upload tab!
                </div>
                <button
                  onClick={handlePasteSubmit}
                  disabled={isLoading}
                  className="btn-primary flex items-center gap-2"
                >
                  <FileText size={18} />
                  Add Text Source
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default DocumentUploadModal;
