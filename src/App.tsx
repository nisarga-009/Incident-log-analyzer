import { useRef, useState } from 'react';
import { InputSection } from './components/InputSection.tsx';
import { OutputSection } from './components/OutputSection.tsx';
import { SAMPLE_INCIDENTS } from './data/sampleIncidents.ts';
import type { IncidentAnalysisResult, SampleIncident } from './types/incident.ts';

export default function App() {
  const [logs, setLogs] = useState<string>(SAMPLE_INCIDENTS[0].logs);
  const [service, setService] = useState<string>(SAMPLE_INCIDENTS[0].service);
  const [window, setWindow] = useState<string>(SAMPLE_INCIDENTS[0].window);
  const [uploadedFileName, setUploadedFileName] = useState<string | null>(null);

  const [isAnalyzing, setIsAnalyzing] = useState<boolean>(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [result, setResult] = useState<IncidentAnalysisResult | null>(null);

  const outputRef = useRef<HTMLDivElement | null>(null);

  function handleLoadSample(sample: SampleIncident) {
    setLogs(sample.logs);
    setService(sample.service);
    setWindow(sample.window);
    setUploadedFileName(null);
    setErrorMessage(null);
    setResult(null);
  }

  function handleFileLoaded(fileName: string, content: string) {
    setLogs(content);
    setUploadedFileName(fileName);
    setErrorMessage(null);
    setResult(null);
  }

  function handleClear() {
    setLogs('');
    setUploadedFileName(null);
    setErrorMessage(null);
    setResult(null);
  }

  async function handleAnalyze() {
    if (!logs.trim()) {
      setErrorMessage('Please paste raw logs or upload a .log file before analyzing.');
      return;
    }

    setIsAnalyzing(true);
    setErrorMessage(null);

    try {
      const response = await fetch('/api/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          logs,
          service: service.trim() || 'unknown-service',
          window: window.trim() || 'Last 1 hour',
        }),
      });

      const payload = (await response.json()) as IncidentAnalysisResult & {
        error?: string;
      };

      if (!response.ok) {
        throw new Error(payload.error || `Analysis failed with status ${response.status}.`);
      }

      setResult(payload);

      requestAnimationFrame(() => {
        outputRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : 'Unable to complete incident analysis.';
      setErrorMessage(msg);
      setResult(null);
    } finally {
      setIsAnalyzing(false);
    }
  }

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-white border-b border-slate-200">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-8">
          <h1 className="text-lg sm:text-xl font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0">
            Incident Log Analyzer for On-Call Engineers
          </h1>
          <span className="hidden md:inline text-xs font-medium text-slate-500 whitespace-nowrap shrink-0">
            Log Compression Pipeline & Root-Cause Triage
          </span>
        </div>
      </header>

      <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-8">
        <InputSection
          logs={logs}
          service={service}
          window={window}
          uploadedFileName={uploadedFileName}
          isAnalyzing={isAnalyzing}
          errorMessage={errorMessage}
          onLogsChange={(value) => {
            setLogs(value);
            if (errorMessage) setErrorMessage(null);
          }}
          onServiceChange={setService}
          onWindowChange={setWindow}
          onFileLoaded={handleFileLoaded}
          onFileError={(msg) => setErrorMessage(msg)}
          onLoadSample={handleLoadSample}
          onClear={handleClear}
          onAnalyze={handleAnalyze}
        />

        <div ref={outputRef}>
          {isAnalyzing && (
            <div
              aria-busy="true"
              className="bg-white border border-slate-200 rounded-xl p-6 space-y-5"
            >
              <div className="flex items-center justify-between">
                <div className="h-5 w-56 bg-slate-200 rounded animate-pulse" />
                <div className="h-4 w-40 bg-slate-100 rounded animate-pulse" />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-4 gap-4">
                <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-20 bg-slate-100 rounded-lg animate-pulse" />
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
                <div className="h-64 bg-slate-100 rounded-lg animate-pulse" />
              </div>
            </div>
          )}

          {!isAnalyzing && result && <OutputSection result={result} />}
        </div>
      </main>
    </div>
  );
}
