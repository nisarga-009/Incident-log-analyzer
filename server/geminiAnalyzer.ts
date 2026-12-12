import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  ConfidenceLevel,
  EventSeverity,
  NextStepItem,
  PreprocessResult,
  RootCauseHypothesis,
  TimelineEvent,
} from '../src/types/incident.ts';

export interface GeminiAnalysisOutput {
  summary: string;
  timeline: TimelineEvent[];
  rootCauses: RootCauseHypothesis[];
  nextSteps: NextStepItem[];
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || apiKey.trim() === '' || apiKey === 'MY_GEMINI_API_KEY') {
    throw new Error(
      'GEMINI_API_KEY is not configured. Please add a valid GEMINI_API_KEY in Settings > Secrets.'
    );
  }

  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

const VALID_CONFIDENCE = new Set<ConfidenceLevel>(['High', 'Medium', 'Low']);
const VALID_SEVERITY = new Set<EventSeverity>(['critical', 'error', 'warning', 'info']);
const VALID_PRIORITY = new Set<NextStepItem['priority']>([
  'Immediate',
  'Follow-up',
  'Preventive',
]);

async function callWithRetry<T>(fn: () => Promise<T>, maxRetries = 1): Promise<T> {
  let lastError: unknown;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : '';
      const isNonRetryable =
        msg.includes('GEMINI_API_KEY') ||
        msg.includes('PERMISSION_DENIED') ||
        msg.includes('API_KEY_INVALID') ||
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('400') ||
        msg.includes('401') ||
        msg.includes('403') ||
        msg.includes('404');
      if (isNonRetryable || attempt === maxRetries) {
        throw err;
      }
      await new Promise((resolve) => setTimeout(resolve, 600 * (attempt + 1)));
    }
  }
  throw lastError;
}

export async function analyzeCondensedLogs(
  preprocessed: PreprocessResult
): Promise<GeminiAnalysisOutput> {
  const ai = getGeminiClient();

  const prompt = [
    `Analyze the following preprocessed incident log digest for service "${preprocessed.service}" over window "${preprocessed.window}".`,
    `Remember: you are receiving deduplicated, condensed log patterns with occurrence counts and first/last timestamps.`,
    `Base every timeline entry, root-cause hypothesis, confidence level, and debugging step strictly on evidence present in this digest.`,
    ``,
    preprocessed.condensedSummary,
  ].join('\n');

  const response = await callWithRetry(() =>
    ai.models.generateContent({
      model: 'gemini-4-hydrogen',
      contents: prompt,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      systemInstruction: [
        'You are an experienced Staff SRE / On-Call Incident Commander.',
        'Your job is to analyze a condensed, deduplicated incident log digest and produce a precise engineering triage report.',
        'Strict grounding rules:',
        '1. Use ONLY evidence present in the provided log digest (timestamps, error patterns, counts, categories, stack traces).',
        '2. NEVER invent events, deployments, hostnames, metrics, or timestamps that are not supported by the digest.',
        '3. If evidence is inconclusive or circumstantial for a hypothesis, assign Medium or Low confidence and state what evidence is missing.',
        '4. Order the incident timeline chronologically using the timestamps from the digest.',
        '5. Rank root-cause hypotheses from highest to lowest confidence (High, Medium, Low). Keep 2 to 4 concise, distinct hypotheses.',
        '6. Provide 3 to 6 concrete, actionable next debugging steps directly tied to the observed failures.',
      ].join('\n'),
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          summary: {
            type: Type.STRING,
            description:
              'A concise 1 to 2 sentence executive incident summary grounded in the log evidence.',
          },
          timeline: {
            type: Type.ARRAY,
            description: 'Chronological list of key incident events extracted from the digest.',
            items: {
              type: Type.OBJECT,
              properties: {
                time: {
                  type: Type.STRING,
                  description: 'Timestamp or HH:MM / HH:MM:SS from the log digest.',
                },
                event: {
                  type: Type.STRING,
                  description: 'Short single-line headline of what happened at this time.',
                },
                severity: {
                  type: Type.STRING,
                  description: 'One of: critical, error, warning, info',
                },
                details: {
                  type: Type.STRING,
                  description:
                    'Expanded technical detail explaining the impact or cascade at this step.',
                },
                evidence: {
                  type: Type.STRING,
                  description:
                    'Exact error pattern, stack frame, or category cited from the condensed log digest.',
                },
                occurrences: {
                  type: Type.INTEGER,
                  description: 'Occurrence count if known from the digest, otherwise 1.',
                },
              },
              required: ['time', 'event', 'severity', 'details', 'evidence'],
            },
          },
          rootCauses: {
            type: Type.ARRAY,
            description: 'Ranked likely root-cause hypotheses ordered from highest to lowest confidence.',
            items: {
              type: Type.OBJECT,
              properties: {
                rank: {
                  type: Type.INTEGER,
                  description: '1-based rank order (1 is most likely).',
                },
                title: {
                  type: Type.STRING,
                  description: 'Clear, concise hypothesis title.',
                },
                confidence: {
                  type: Type.STRING,
                  description: 'Strictly one of: High, Medium, Low',
                },
                reasoning: {
                  type: Type.STRING,
                  description:
                    'Concise explanation connecting the log sequence to this root cause without overclaiming.',
                },
                supportingEvidence: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description:
                    '1 to 3 concrete log observations (timestamps, counts, error messages) supporting this hypothesis.',
                },
              },
              required: ['rank', 'title', 'confidence', 'reasoning', 'supportingEvidence'],
            },
          },
          nextSteps: {
            type: Type.ARRAY,
            description: 'Ordered, actionable debugging and mitigation steps.',
            items: {
              type: Type.OBJECT,
              properties: {
                step: {
                  type: Type.STRING,
                  description: 'Concrete command, check, or inspection action for the on-call engineer.',
                },
                priority: {
                  type: Type.STRING,
                  description: 'Strictly one of: Immediate, Follow-up, Preventive',
                },
                rationale: {
                  type: Type.STRING,
                  description: 'Why this step helps confirm or mitigate the suspected root cause.',
                },
              },
              required: ['step', 'priority', 'rationale'],
            },
          },
        },
        required: ['summary', 'timeline', 'rootCauses', 'nextSteps'],
      },
    },
  })
  );

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error('The AI model returned an empty analysis response.');
  }

  let parsed: Partial<GeminiAnalysisOutput>;
  try {
    parsed = JSON.parse(rawText) as Partial<GeminiAnalysisOutput>;
  } catch {
    throw new Error('Failed to parse structured JSON output from the AI model.');
  }

  const timeline: TimelineEvent[] = (parsed.timeline ?? []).map((item) => ({
    time: String(item.time ?? 'Unknown'),
    event: String(item.event ?? 'Incident event'),
    severity: VALID_SEVERITY.has(item.severity as EventSeverity)
      ? (item.severity as EventSeverity)
      : 'error',
    details: String(item.details ?? ''),
    evidence: String(item.evidence ?? ''),
    occurrences: typeof item.occurrences === 'number' ? item.occurrences : undefined,
  }));

  const confidenceOrder: Record<ConfidenceLevel, number> = { High: 3, Medium: 2, Low: 1 };
  const rootCauses: RootCauseHypothesis[] = (parsed.rootCauses ?? [])
    .map((item, idx) => ({
      rank: typeof item.rank === 'number' ? item.rank : idx + 1,
      title: String(item.title ?? 'Unclassified hypothesis'),
      confidence: VALID_CONFIDENCE.has(item.confidence as ConfidenceLevel)
        ? (item.confidence as ConfidenceLevel)
        : 'Low',
      reasoning: String(item.reasoning ?? ''),
      supportingEvidence: Array.isArray(item.supportingEvidence)
        ? item.supportingEvidence.map(String)
        : [],
    }))
    .sort((a, b) => confidenceOrder[b.confidence] - confidenceOrder[a.confidence])
    .map((item, idx) => ({ ...item, rank: idx + 1 }));

  const nextSteps: NextStepItem[] = (parsed.nextSteps ?? []).map((item) => ({
    step: String(item.step ?? ''),
    priority: VALID_PRIORITY.has(item.priority as NextStepItem['priority'])
      ? (item.priority as NextStepItem['priority'])
      : 'Immediate',
    rationale: String(item.rationale ?? ''),
  }));

  return {
    summary: String(parsed.summary ?? 'Incident analysis completed.'),
    timeline,
    rootCauses,
    nextSteps,
  };
}
