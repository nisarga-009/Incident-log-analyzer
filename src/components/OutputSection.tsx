import { useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  ChevronDown,
  ChevronRight,
  Clock,
  ShieldAlert,
  Square,
} from 'lucide-react';
import type {
  ConfidenceLevel,
  EventSeverity,
  IncidentAnalysisResult,
  NextStepItem,
} from '../types/incident.ts';
import { TokenReductionPanel } from './TokenReductionPanel.tsx';

interface OutputSectionProps {
  result: IncidentAnalysisResult;
}

const CONFIDENCE_STYLES: Record<
  ConfidenceLevel,
  { badge: string; dotLabel: string }
> = {
  High: {
    badge: 'bg-red-50 text-red-800 border-red-200',
    dotLabel: 'Confidence: High',
  },
  Medium: {
    badge: 'bg-amber-50 text-amber-800 border-amber-200',
    dotLabel: 'Confidence: Medium',
  },
  Low: {
    badge: 'bg-slate-100 text-slate-700 border-slate-300',
    dotLabel: 'Confidence: Low',
  },
};

const SEVERITY_STYLES: Record<
  EventSeverity,
  { node: string; label: string; text: string }
> = {
  critical: {
    node: 'bg-red-600 ring-4 ring-red-100',
    label: 'Critical',
    text: 'text-red-700',
  },
  error: {
    node: 'bg-orange-600 ring-4 ring-orange-100',
    label: 'Error',
    text: 'text-orange-700',
  },
  warning: {
    node: 'bg-amber-500 ring-4 ring-amber-100',
    label: 'Warning',
    text: 'text-amber-700',
  },
  info: {
    node: 'bg-slate-400 ring-4 ring-slate-100',
    label: 'Info',
    text: 'text-slate-600',
  },
};

const PRIORITY_STYLES: Record<NextStepItem['priority'], string> = {
  Immediate: 'bg-red-50 text-red-800 border-red-200',
  'Follow-up': 'bg-amber-50 text-amber-800 border-amber-200',
  Preventive: 'bg-slate-100 text-slate-700 border-slate-200',
};

export function OutputSection({ result }: OutputSectionProps) {
  const [expandedIndices, setExpandedIndices] = useState<Record<number, boolean>>({
    0: true,
  });
  const [checkedSteps, setCheckedSteps] = useState<Record<number, boolean>>({});

  const allExpanded =
    result.timeline.length > 0 &&
    result.timeline.every((_, idx) => Boolean(expandedIndices[idx]));

  function toggleTimelineItem(idx: number) {
    setExpandedIndices((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  function toggleAllTimeline() {
    if (allExpanded) {
      setExpandedIndices({});
    } else {
      const next: Record<number, boolean> = {};
      result.timeline.forEach((_, idx) => {
        next[idx] = true;
      });
      setExpandedIndices(next);
    }
  }

  function toggleStepChecked(idx: number) {
    setCheckedSteps((prev) => ({ ...prev, [idx]: !prev[idx] }));
  }

  return (
    <section
      aria-labelledby="output-section-heading"
      className="space-y-6"
    >
      {/* Header & Summary */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 pb-3 border-b border-slate-200">
          <h2
            id="output-section-heading"
            className="text-base font-semibold text-slate-900 tracking-tight"
          >
            2. Incident Analysis Results
          </h2>
          <div className="flex items-center gap-2 text-xs text-slate-500 tabular-nums">
            <span>Service: {result.preprocessing.service}</span>
            <span aria-hidden="true">·</span>
            <span>Window: {result.preprocessing.window}</span>
            {result.preprocessing.timeRangeStart && result.preprocessing.timeRangeEnd && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono">
                  {result.preprocessing.timeRangeStart} – {result.preprocessing.timeRangeEnd}
                </span>
              </>
            )}
          </div>
        </div>
        <p className="mt-3 text-sm text-slate-800 leading-relaxed">{result.summary}</p>
      </div>

      {/* Token Reduction Metrics */}
      <TokenReductionPanel preprocessing={result.preprocessing} />

      {/* Main 2-Column Results: Left = Incident Timeline, Right = Likely Root Causes */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Side – Incident Timeline */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900">
                Incident Timeline
              </h3>
            </div>
            <button
              type="button"
              onClick={toggleAllTimeline}
              className="text-xs font-medium text-blue-700 hover:text-blue-900 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {allExpanded ? 'Collapse all' : 'Expand all'}
            </button>
          </div>

          {result.timeline.length === 0 ? (
            <p className="text-sm text-slate-500">No chronological events extracted.</p>
          ) : (
            <ol className="relative space-y-4">
              {result.timeline.map((item, idx) => {
                const isOpen = Boolean(expandedIndices[idx]);
                const sevStyle = SEVERITY_STYLES[item.severity] ?? SEVERITY_STYLES.error;
                const isLast = idx === result.timeline.length - 1;

                return (
                  <li key={`${item.time}-${idx}`} className="relative pl-7">
                    {/* Vertical connector line */}
                    {!isLast && (
                      <span
                        aria-hidden="true"
                        className="absolute left-[7px] top-5 bottom-[-18px] w-px bg-slate-200"
                      />
                    )}
                    {/* Timeline node */}
                    <span
                      aria-hidden="true"
                      className={`absolute left-[3px] top-2 w-2.5 h-2.5 rounded-full ${sevStyle.node}`}
                    />

                    <div className="border border-slate-200 rounded-lg bg-slate-50/50">
                      <button
                        type="button"
                        onClick={() => toggleTimelineItem(idx)}
                        aria-expanded={isOpen}
                        className="w-full flex items-start justify-between gap-3 p-3 text-left hover:bg-slate-100/70 rounded-lg transition-colors cursor-pointer"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2 text-xs mb-1">
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {item.time}
                            </span>
                            <span aria-hidden="true" className="text-slate-400">
                              ·
                            </span>
                            <span className={`font-medium ${sevStyle.text}`}>
                              {sevStyle.label}
                            </span>
                            {item.occurrences && item.occurrences > 1 && (
                              <>
                                <span aria-hidden="true" className="text-slate-400">
                                  ·
                                </span>
                                <span className="text-slate-600 tabular-nums">
                                  {item.occurrences} events
                                </span>
                              </>
                            )}
                          </div>
                          <div className="text-sm font-medium text-slate-900 leading-snug">
                            {item.event}
                          </div>
                        </div>
                        <span className="mt-1 text-slate-500 shrink-0">
                          {isOpen ? (
                            <ChevronDown className="w-4 h-4" aria-hidden="true" />
                          ) : (
                            <ChevronRight className="w-4 h-4" aria-hidden="true" />
                          )}
                        </span>
                      </button>

                      {isOpen && (
                        <div className="px-3 pb-3 pt-1 border-t border-slate-200/80 space-y-2 text-xs text-slate-700">
                          {item.details && (
                            <p className="leading-relaxed text-slate-700">{item.details}</p>
                          )}
                          {item.evidence && (
                            <div className="p-2 rounded bg-white border border-slate-200 font-mono text-[11px] text-slate-700 break-words">
                              {item.evidence}
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </div>

        {/* Right Side – Likely Root Causes */}
        <div className="lg:col-span-6 bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
          <div className="flex items-center justify-between gap-3 pb-4 mb-5 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
              <h3 className="text-base font-semibold text-slate-900">
                Likely Root Causes
              </h3>
            </div>
            <span className="text-xs text-slate-500">Ranked by confidence</span>
          </div>

          {result.rootCauses.length === 0 ? (
            <p className="text-sm text-slate-500">No root-cause hypotheses returned.</p>
          ) : (
            <ol className="space-y-4">
              {result.rootCauses.map((cause) => {
                const confStyle = CONFIDENCE_STYLES[cause.confidence] ?? CONFIDENCE_STYLES.Low;
                return (
                  <li
                    key={`${cause.rank}-${cause.title}`}
                    className="p-4 rounded-lg border border-slate-200 bg-slate-50/40 space-y-2.5"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-2">
                      <h4 className="text-sm font-semibold text-slate-900 leading-snug">
                        <span className="font-mono text-slate-500 mr-1.5 tabular-nums">
                          {cause.rank}.
                        </span>
                        {cause.title}
                      </h4>
                      <span
                        className={`inline-flex items-center gap-1 self-start px-2 py-0.5 text-xs font-semibold border rounded-md whitespace-nowrap shrink-0 ${confStyle.badge}`}
                      >
                        <AlertTriangle className="w-3 h-3" aria-hidden="true" />
                        {confStyle.dotLabel}
                      </span>
                    </div>

                    <p className="text-xs text-slate-700 leading-relaxed">{cause.reasoning}</p>

                    {cause.supportingEvidence.length > 0 && (
                      <div className="pt-1">
                        <div className="text-[11px] font-semibold text-slate-600 mb-1">
                          Supporting log evidence
                        </div>
                        <ul className="space-y-1">
                          {cause.supportingEvidence.map((ev, evIdx) => (
                            <li
                              key={evIdx}
                              className="text-[11px] font-mono text-slate-700 bg-white border border-slate-200 rounded px-2.5 py-1.5 break-words"
                            >
                              {ev}
                            </li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </div>
      </div>

      {/* Below the Results – Suggested Next Steps */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 sm:p-6">
        <div className="flex items-center justify-between gap-3 pb-4 mb-4 border-b border-slate-200">
          <div>
            <h3 className="text-base font-semibold text-slate-900">
              Suggested Next Steps
            </h3>
            <p className="text-xs text-slate-600 mt-0.5">
              Actionable debugging checks derived from the timeline and ranked hypotheses.
            </p>
          </div>
          <span className="text-xs text-slate-500 tabular-nums">
            {Object.values(checkedSteps).filter(Boolean).length} / {result.nextSteps.length} checked
          </span>
        </div>

        <ul className="divide-y divide-slate-200">
          {result.nextSteps.map((item, idx) => {
            const isChecked = Boolean(checkedSteps[idx]);
            const prioStyle = PRIORITY_STYLES[item.priority] ?? PRIORITY_STYLES.Immediate;
            return (
              <li key={idx} className="py-3 first:pt-0 last:pb-0">
                <button
                  type="button"
                  onClick={() => toggleStepChecked(idx)}
                  className="w-full flex items-start gap-3 text-left group cursor-pointer"
                >
                  <span className="mt-0.5 text-slate-500 group-hover:text-blue-700 shrink-0">
                    {isChecked ? (
                      <CheckSquare className="w-4 h-4 text-blue-700" aria-hidden="true" />
                    ) : (
                      <Square className="w-4 h-4" aria-hidden="true" />
                    )}
                  </span>
                  <div className="flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`text-sm font-medium ${
                          isChecked ? 'line-through text-slate-400' : 'text-slate-900'
                        }`}
                      >
                        {item.step}
                      </span>
                      <span
                        className={`px-2 py-0.5 text-[11px] font-semibold border rounded-md whitespace-nowrap ${prioStyle}`}
                      >
                        {item.priority}
                      </span>
                    </div>
                    <p
                      className={`text-xs mt-1 leading-relaxed ${
                        isChecked ? 'text-slate-400' : 'text-slate-600'
                      }`}
                    >
                      {item.rationale}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      </div>
    </section>
  );
}
