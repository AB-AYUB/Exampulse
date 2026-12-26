import React, { useState, useEffect } from 'react';
import { X, Key, Sparkles, CheckCircle2, AlertCircle, ExternalLink, Loader2, Cpu } from 'lucide-react';
import { 
  getGeminiApiKey, 
  setGeminiApiKey, 
  getGeminiModel, 
  setGeminiModel, 
  fetchAvailableGeminiModels,
  DEFAULT_GEMINI_MODELS 
} from '../engine/geminiService';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const [apiKey, setApiKey] = useState('');
  const [selectedModel, setSelectedModel] = useState('gemini-2.5-flash');
  const [availableModels, setAvailableModels] = useState<string[]>(DEFAULT_GEMINI_MODELS);
  const [isVerifying, setIsVerifying] = useState(false);
  const [isConnValid, setIsConnValid] = useState<boolean | null>(null);
  const [connectionError, setConnectionError] = useState<string | null>(null);
  const [saveStatus, setSaveStatus] = useState<'idle' | 'saved'>('idle');

  useEffect(() => {
    if (isOpen) {
      const savedKey = getGeminiApiKey();
      const savedModel = getGeminiModel();
      setApiKey(savedKey);
      setSelectedModel(savedModel);
      setSaveStatus('idle');

      if (savedKey.trim()) {
        verifyKey(savedKey.trim(), savedModel);
      } else {
        setIsConnValid(false);
        setConnectionError(null);
        setAvailableModels(DEFAULT_GEMINI_MODELS);
      }
    }
  }, [isOpen]);

  const verifyKey = async (keyToTest: string, preferredModel?: string) => {
    if (!keyToTest.trim()) {
      setIsConnValid(false);
      setConnectionError(null);
      setAvailableModels(DEFAULT_GEMINI_MODELS);
      return;
    }

    setIsVerifying(true);
    setConnectionError(null);

    const res = await fetchAvailableGeminiModels(keyToTest.trim());
    setIsVerifying(false);

    if (res.isValid) {
      setIsConnValid(true);
      setAvailableModels(res.models);
      const targetModel = preferredModel || selectedModel;
      if (res.models.includes(targetModel)) {
        setSelectedModel(targetModel);
      } else if (res.models.length > 0) {
        setSelectedModel(res.models[0]);
      }
    } else {
      setIsConnValid(false);
      setConnectionError(res.error || 'Invalid API Key');
      setAvailableModels(DEFAULT_GEMINI_MODELS);
    }
  };

  // Debounced auto-verification on typing API key
  useEffect(() => {
    if (!isOpen) return;
    const handler = setTimeout(() => {
      if (apiKey.trim()) {
        verifyKey(apiKey.trim());
      } else {
        setIsConnValid(false);
        setConnectionError(null);
      }
    }, 450);

    return () => clearTimeout(handler);
  }, [apiKey]);

  if (!isOpen) return null;

  const handleSave = () => {
    setGeminiApiKey(apiKey);
    setGeminiModel(selectedModel);
    setSaveStatus('saved');
    setTimeout(() => {
      onClose();
    }, 800);
  };

  const handleClear = () => {
    setApiKey('');
    setGeminiApiKey('');
    setGeminiModel('gemini-2.5-flash');
    setSelectedModel('gemini-2.5-flash');
    setIsConnValid(false);
    setConnectionError(null);
    setSaveStatus('saved');
  };

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-surface border border-border rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between p-4 border-b border-border">
          <div className="flex items-center gap-2">
            <Sparkles className="text-primary" size={20} />
            <h2 className="text-lg font-bold text-textMain">AI Engine & Gemini Settings</h2>
          </div>
          <button onClick={onClose} className="text-textMuted hover:text-textMain transition-colors">
            <X size={20} />
          </button>
        </div>

        <div className="p-6 space-y-5 overflow-y-auto">
          {/* API Key Input */}
          <div>
            <label className="block text-sm font-semibold text-textMain mb-1">
              Google Gemini API Key
            </label>
            <p className="text-xs text-textMuted mb-3">
              Power your exam generation with any Google Gemini AI model. Enter your key to automatically test connection and list supported models.
            </p>
            <div className="relative">
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="Paste your Gemini API key (AQ... or AIza...)"
                className="input-field pr-10 font-mono text-sm"
              />
              <Key size={16} className="absolute right-3 top-3 text-textMuted" />
            </div>
          </div>

          {/* Connection Status Indicator */}
          <div className={`p-4 rounded-xl border transition-all ${
            isVerifying
              ? 'bg-surface border-border'
              : isConnValid === true
              ? 'bg-success/10 border-success/30 text-success'
              : 'bg-error/10 border-error/30 text-error'
          }`}>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-semibold text-sm">
                {isVerifying ? (
                  <>
                    <Loader2 size={16} className="animate-spin text-primary" />
                    <span className="text-textMuted">Testing API connection & fetching models...</span>
                  </>
                ) : isConnValid === true ? (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-success animate-pulse inline-block"></span>
                    <CheckCircle2 size={16} />
                    <span>API Connected & Valid</span>
                  </>
                ) : (
                  <>
                    <span className="w-2.5 h-2.5 rounded-full bg-error inline-block"></span>
                    <AlertCircle size={16} />
                    <span>{apiKey.trim() ? 'API Disconnected / Invalid Key' : 'API Key Disconnected'}</span>
                  </>
                )}
              </div>
              <span className={`text-xs px-2 py-0.5 rounded font-mono font-semibold ${
                isConnValid === true 
                  ? 'bg-success/20 text-success border border-success/30' 
                  : 'bg-error/20 text-error border border-error/30'
              }`}>
                {isConnValid === true ? 'CONNECTED' : 'DISCONNECTED'}
              </span>
            </div>
            
            {connectionError && !isVerifying && (
              <p className="text-xs text-error/90 mt-2 font-mono break-words">
                {connectionError}
              </p>
            )}
          </div>

          {/* Gemini Model Selection */}
          <div className="space-y-2">
            <label className="block text-sm font-semibold text-textMain flex items-center justify-between">
              <span className="flex items-center gap-1.5">
                <Cpu size={16} className="text-primary" />
                Select Gemini Model
              </span>
              {isConnValid === true && (
                <span className="text-[11px] text-success bg-success/10 px-2 py-0.5 rounded border border-success/20 font-normal">
                  {availableModels.length} models detected
                </span>
              )}
            </label>
            <p className="text-xs text-textMuted">
              Select any model supported by your API key (e.g. Gemini 2.5 Flash, Gemini 3.6 Flash, Gemini 1.5 Pro).
            </p>
            <select
              value={selectedModel}
              onChange={(e) => setSelectedModel(e.target.value)}
              disabled={isVerifying}
              className="input-field w-full font-mono text-sm bg-surface border border-border rounded-lg p-2.5 text-textMain focus:ring-2 focus:ring-primary/50 cursor-pointer disabled:opacity-50"
            >
              {availableModels.map((modelName) => (
                <option key={modelName} value={modelName}>
                  {modelName}
                </option>
              ))}
            </select>
          </div>

          {/* Help link */}
          <div className="p-3 bg-surfaceHover/60 border border-border rounded-lg text-xs space-y-1">
            <p className="text-textMuted">
              Need a free API key? Obtain one instantly from{' '}
              <a 
                href="https://aistudio.google.com/app/apikey" 
                target="_blank" 
                rel="noreferrer"
                className="text-primary hover:underline inline-flex items-center gap-1 font-semibold"
              >
                Google AI Studio <ExternalLink size={12} />
              </a>.
            </p>
          </div>

          {saveStatus === 'saved' && (
            <div className="p-2.5 rounded bg-success/10 border border-success/30 text-success text-xs flex items-center gap-2">
              <CheckCircle2 size={16} />
              Settings saved successfully!
            </div>
          )}

          {/* Actions */}
          <div className="flex items-center justify-between pt-2">
            <button
              onClick={handleClear}
              type="button"
              className="text-xs text-error hover:underline"
            >
              Clear API Key
            </button>
            <div className="flex gap-2">
              <button
                onClick={onClose}
                type="button"
                className="btn-secondary text-sm px-4 py-2"
              >
                Cancel
              </button>
              <button
                onClick={handleSave}
                type="button"
                className="btn-primary text-sm px-5 py-2 flex items-center gap-2"
              >
                Save Settings
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default SettingsModal;
