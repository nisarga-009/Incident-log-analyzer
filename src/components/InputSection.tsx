import { useRef, useState } from 'react';
import { AlertCircle, FileText, Loader2, Play, Trash2, Upload } from 'lucide-react';
import { SAMPLE_INCIDENTS } from '../data/sampleIncidents.ts';
import type { SampleIncident } from '../types/incident.ts';

interface InputSectionProps {
  logs: string;
  service: string;
  window: string;
  uploadedFileName: string | null;
  isAnalyzing: boolean;
  errorMessage: string | null;
  onLogsChange: (value: string) => void;
  onServiceChange: (value: string) => void;
  onWindowChange: (value: string) => void;
  onFileLoaded: (fileName: string, content: string) => void;
  onFileError: (message: string) => void;
  onLoadSample: (sample: SampleIncident) => void;
  onClear: () => void;
  onAnalyze: () => void;
}

const SERVICE_PRESETS = [
  'payments-api',
  'auth-service',
  'billing-webhooks',
  'checkout-gateway',
  'orders-worker',
];

const WINDOW_OPTIONS = [
  'Last 15 minutes',
  'Last 1 hour',
  'Last 6 hours',
  'Last 24 hours',
];

const ALLOWED_EXTENSIONS = ['.log', '.txt'];

export function InputSection({
  logs,
  service,
  window,
  uploadedFileName,
  isAnalyzing,
  errorMessage,
  onLogsChange,
  onServiceChange,
  onWindowChange,
  onFileLoaded,
  onFileError,
  onLoadSample,
  onClear,
  onAnalyze,
}: InputSectionProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const lineCount = logs.trim() ? logs.split(/\r?\n/).filter((l) => l.trim()).length : 0;
  const byteCount = new Blob([logs]).size;

  function validateAndReadFile(file: File) {
    const lowerName = file.name.toLowerCase();
    const hasValidExtension = ALLOWED_EXTENSIONS.some((ext) => lowerName.endsWith(ext));

    if (!hasValidExtension) {
      onFileError(
        `Invalid file "${file.name}". Please upload a .log or .txt log file.`
      );
      return;
    }

    if (file.size === 0) {
      onFileError(`The file "${file.name}" is empty.`);
      return;
    }

    if (file.size > 2_000_000) {
      onFileError(
        `File "${file.name}" (${(file.size / 1_000_000).toFixed(2)} MB) exceeds the 2 MB limit.`
      );
      return;
    }

    const reader = new FileReader();
    reader.onload = () => {
      const text = typeof reader.result === 'string' ? reader.result : '';
      if (!text.trim()) {
        onFileError(`The file "${file.name}" contains no readable log lines.`);
        return;
      }
      onFileLoaded(file.name, text);
    };
    reader.onerror = () => {
      onFileError(`Failed to read file "${file.name}".`);
    };
    reader.readAsText(file);
  }

  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (file) {
      validateAndReadFile(file);
    }
    e.target.value = '';
  }

  function handleDrop(e: React.DragEvent) {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (file) {
      validateAndReadFile(file);
    }
  }

  return (
    <section
      aria-labelledby="input-section-heading"
      className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6"
    >
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 mb-5 border-b border-slate-200">
        <div>
          <h2
            id="input-section-heading"
            className="text-base font-semibold text-slate-900 tracking-tight"
          >
            1. Incident Log Input
          </h2>
          <p className="text-sm text-slate-600 mt-0.5">
            Paste raw server or application logs on the left, or upload a .log file and configure scope on the right.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-medium text-slate-500 whitespace-nowrap">
            Load sample:
          </span>
          {SAMPLE_INCIDENTS.map((sample) => (
            <button
              key={sample.id}
              type="button"
              onClick={() => onLoadSample(sample)}
              disabled={isAnalyzing}
              className="px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-50"
              title={sample.description}
            >
              {sample.label}
            </button>
          ))}
        </div>
      </div>

      {errorMessage && (
        <div
          role="alert"
          className="mb-5 flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-800"
        >
          <AlertCircle className="w-4 h-4 text-red-600 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Left Side – Logs */}
        <div className="lg:col-span-8 flex flex-col">
          <div className="flex items-center justify-between gap-3 mb-2">
            <label
              htmlFor="raw-logs-textarea"
              className="text-sm font-semibold text-slate-900"
            >
              Logs
            </label>
            <div className="flex items-center gap-3 text-xs text-slate-500 tabular-nums">
              {uploadedFileName && (
                <span className="inline-flex items-center gap-1 text-slate-700 font-medium">
                  <FileText className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
                  <span className="truncate max-w-[160px]">{uploadedFileName}</span>
                </span>
              )}
              <span>{lineCount.toLocaleString()} lines</span>
              <span aria-hidden="true">·</span>
              <span>{(byteCount / 1024).toFixed(1)} KB</span>
              {logs && (
                <>
                  <span aria-hidden="true">·</span>
                  <button
                    type="button"
                    onClick={onClear}
                    disabled={isAnalyzing}
                    className="inline-flex items-center gap-1 text-slate-600 hover:text-red-700 font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                    Clear
                  </button>
                </>
              )}
            </div>
          </div>

          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={handleDrop}
            className={`relative flex-1 flex flex-col rounded-lg border transition-colors ${
              isDragging
                ? 'border-blue-600 bg-blue-50/40'
                : 'border-slate-300 bg-slate-50/60 focus-within:border-blue-600 focus-within:bg-white'
            }`}
          >
            <textarea
              id="raw-logs-textarea"
              value={logs}
              onChange={(e) => onLogsChange(e.target.value)}
              disabled={isAnalyzing}
              spellCheck={false}
              placeholder={`Paste raw Nginx errors, Python tracebacks, or database timeouts here, or drop a .log file...\n\nExample:\n2026-12-11T10:14:02.110Z ERROR [payments-api] Database connection timeout\nTraceback (most recent call last):\n  File "/app/payments/checkout.py", line 142, in confirm_payment\nsqlalchemy.exc.TimeoutError: QueuePool limit of size 20 overflow 10 reached\n2026/12/11 10:15:05 [error] 1204#1204: *4810 upstream timed out (110: Connection timed out)`}
              className="w-full flex-1 min-h-[340px] lg:min-h-[380px] p-3.5 bg-transparent font-mono text-xs leading-relaxed text-slate-900 placeholder:text-slate-400 focus:outline-none resize-y"
            />
          </div>
        </div>

        {/* Right Side – Options */}
        <div className="lg:col-span-4 flex flex-col justify-between bg-slate-50 border border-slate-200 rounded-lg p-4 sm:p-5">
          <div className="space-y-4">
            <div>
              <h3 className="text-sm font-semibold text-slate-900">Options</h3>
              <p className="text-xs text-slate-500 mt-0.5">
                Configure log upload, service context, and time window.
              </p>
            </div>

            {/* 1. Upload .log file */}
            <div>
              <label
                htmlFor="log-file-upload"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                1. Upload .log file
              </label>
              <input
                ref={fileInputRef}
                id="log-file-upload"
                type="file"
                accept=".log,.txt,text/plain"
                onChange={handleFileChange}
                disabled={isAnalyzing}
                className="sr-only"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={isAnalyzing}
                className="w-full flex items-center justify-center gap-2 px-3.5 py-2.5 text-sm font-medium text-slate-800 bg-white hover:bg-slate-100 border border-slate-300 rounded-lg transition-colors cursor-pointer disabled:opacity-50"
              >
                <Upload className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {uploadedFileName ? `Replace (${uploadedFileName})` : 'Choose .log file'}
                </span>
              </button>
              <p className="text-[11px] text-slate-500 mt-1">
                Accepts .log or .txt up to 2 MB. Contents load directly into Logs.
              </p>
            </div>

            {/* 2. Service */}
            <div>
              <label
                htmlFor="service-input"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                2. Service
              </label>
              <input
                id="service-input"
                type="text"
                list="service-presets"
                value={service}
                onChange={(e) => onServiceChange(e.target.value)}
                disabled={isAnalyzing}
                placeholder="e.g., payments-api"
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              />
              <datalist id="service-presets">
                {SERVICE_PRESETS.map((preset) => (
                  <option key={preset} value={preset} />
                ))}
              </datalist>
            </div>

            {/* 3. Window */}
            <div>
              <label
                htmlFor="window-select"
                className="block text-xs font-semibold text-slate-700 mb-1.5"
              >
                3. Window
              </label>
              <select
                id="window-select"
                value={WINDOW_OPTIONS.includes(window) ? window : 'custom'}
                onChange={(e) => {
                  if (e.target.value !== 'custom') {
                    onWindowChange(e.target.value);
                  }
                }}
                disabled={isAnalyzing}
                className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-600/15"
              >
                {WINDOW_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
                {!WINDOW_OPTIONS.includes(window) && (
                  <option value="custom">{window}</option>
                )}
              </select>
            </div>
          </div>

          {/* 4. Analyze Incident */}
          <div className="pt-5 mt-5 border-t border-slate-200">
            <button
              type="button"
              onClick={onAnalyze}
              disabled={isAnalyzing}
              className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed"
            >
              {isAnalyzing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                  <span>Preprocessing & Analyzing...</span>
                </>
              ) : (
                <>
                  <Play className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Analyze Incident</span>
                </>
              )}
            </button>
            <p className="text-[11px] text-slate-500 mt-2 text-center">
              Logs are deduplicated and compressed on the server before LLM analysis.
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
