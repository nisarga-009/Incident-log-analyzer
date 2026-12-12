export type ConfidenceLevel = 'High' | 'Medium' | 'Low';
export type EventSeverity = 'critical' | 'error' | 'warning' | 'info';

export interface ErrorPatternGroup {
  id: string;
  category: string;
  severity: EventSeverity;
  signature: string;
  count: number;
  firstOccurrence: string;
  lastOccurrence: string;
  sampleMessage: string;
  stackTrace?: string;
}

export interface CompressionStats {
  rawBytes: number;
  rawChars: number;
  rawLines: number;
  rawEstimatedTokens: number;
  condensedBytes: number;
  condensedChars: number;
  condensedLines: number;
  condensedEstimatedTokens: number;
  charReductionPercent: number;
  tokenReductionPercent: number;
  uniquePatternsCount: number;
  totalEntriesParsed: number;
  duplicatesRemoved: number;
}

export interface PreprocessResult {
  service: string;
  window: string;
  timeRangeStart: string | null;
  timeRangeEnd: string | null;
  topPatterns: ErrorPatternGroup[];
  categoryCounts: Record<string, number>;
  condensedSummary: string;
  stats: CompressionStats;
}

export interface TimelineEvent {
  time: string;
  event: string;
  severity: EventSeverity;
  details: string;
  evidence: string;
  occurrences?: number;
}

export interface RootCauseHypothesis {
  rank: number;
  title: string;
  confidence: ConfidenceLevel;
  reasoning: string;
  supportingEvidence: string[];
}

export interface NextStepItem {
  step: string;
  priority: 'Immediate' | 'Follow-up' | 'Preventive';
  rationale: string;
}

export interface IncidentAnalysisResult {
  summary: string;
  timeline: TimelineEvent[];
  rootCauses: RootCauseHypothesis[];
  nextSteps: NextStepItem[];
  preprocessing: PreprocessResult;
}

export interface SampleIncident {
  id: string;
  label: string;
  service: string;
  window: string;
  description: string;
  plantedRootCause: string;
  logs: string;
}
