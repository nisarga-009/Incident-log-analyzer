import { useState } from 'react';
import { ChevronDown, ChevronRight, Layers } from 'lucide-react';
import type { PreprocessResult } from '../types/incident.ts';

interface TokenReductionPanelProps {
  preprocessing: PreprocessResult;
}

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  return `${(bytes / 1024).toFixed(2)} KB`;
}

export function TokenReductionPanel({ preprocessing }: TokenReductionPanelProps) {
  const [showDigest, setShowDigest] = useState(false);
  const { stats, topPatterns, condensedSummary } = preprocessing;

  return (
    <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-4 border-b border-slate-200">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">
            Preprocessing & Token Reduction
          </h3>
          <p className="text-xs text-slate-600 mt-0.5">
            Measured compression before sending the condensed digest to the LLM.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowDigest((prev) => !prev)}
          aria-expanded={showDigest}
          className="inline-flex items-center gap-1.5 self-start sm:self-auto px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 border border-slate-200 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          {showDigest ? (
            <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
          ) : (
            <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
          )}
          <Layers className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />
          <span>{showDigest ? 'Hide Condensed Log Digest' : 'Inspect Condensed Log Digest'}</span>
        </button>
      </div>

      {/* 4-column metric strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-4">
        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Original Raw Log Size</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBytes(stats.rawBytes)}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {stats.rawLines.toLocaleString()} lines · ~{stats.rawEstimatedTokens.toLocaleString()} tokens
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Condensed Log Size</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
            {formatBytes(stats.condensedBytes)}
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {stats.condensedLines.toLocaleString()} lines · ~{stats.condensedEstimatedTokens.toLocaleString()} tokens
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-blue-50/70 border border-blue-200">
          <div className="text-xs font-medium text-blue-800">Input Reduction Before LLM</div>
          <div className="mt-1 text-xl font-semibold text-blue-900 font-mono tabular-nums">
            {stats.tokenReductionPercent}%
          </div>
          <div className="mt-1 text-xs text-blue-800 tabular-nums">
            {stats.charReductionPercent}% character reduction
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200">
          <div className="text-xs font-medium text-slate-500">Deduplication & Grouping</div>
          <div className="mt-1 text-xl font-semibold text-slate-900 font-mono tabular-nums">
            {stats.uniquePatternsCount} patterns
          </div>
          <div className="mt-1 text-xs text-slate-600 tabular-nums">
            {stats.duplicatesRemoved.toLocaleString()} repeated entries collapsed
          </div>
        </div>
      </div>

      {/* Expandable preprocessing details & condensed payload */}
      {showDigest && (
        <div className="mt-5 pt-5 border-t border-slate-200 space-y-5">
          <div>
            <h4 className="text-xs font-semibold text-slate-800 mb-2.5">
              Top Grouped Patterns ({topPatterns.length} unique patterns retained)
            </h4>
            <div className="overflow-x-auto border border-slate-200 rounded-lg">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-slate-600">
                    <th className="py-2 px-3 font-semibold">Category</th>
                    <th className="py-2 px-3 font-semibold text-right">Count</th>
                    <th className="py-2 px-3 font-semibold">First / Last Seen</th>
                    <th className="py-2 px-3 font-semibold">Normalized Error Signature</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {topPatterns.map((pattern) => (
                    <tr key={pattern.id} className="hover:bg-slate-50/70">
                      <td className="py-2 px-3 font-medium text-slate-800 whitespace-nowrap">
                        {pattern.category}
                      </td>
                      <td className="py-2 px-3 text-right font-mono tabular-nums font-semibold text-slate-900">
                        {pattern.count}
                      </td>
                      <td className="py-2 px-3 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                        {pattern.firstOccurrence} – {pattern.lastOccurrence}
                      </td>
                      <td className="py-2 px-3 font-mono text-slate-700 break-all">
                        {pattern.signature}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold text-slate-800 mb-2">
              Exact Condensed Summary Sent to LLM
            </h4>
            <pre className="p-3.5 rounded-lg bg-slate-900 text-slate-100 font-mono text-xs leading-relaxed overflow-x-auto whitespace-pre-wrap">
              {condensedSummary}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
}
