import type {
  CompressionStats,
  ErrorPatternGroup,
  EventSeverity,
  PreprocessResult,
} from '../src/types/incident.ts';

interface ParsedLogEntry {
  timestampRaw: string;
  timestampDisplay: string;
  sortKey: number;
  level: EventSeverity;
  message: string;
  stackTraceLines: string[];
}

const TIMESTAMP_PATTERNS: Array<{
  regex: RegExp;
  extract: (match: RegExpMatchArray) => { raw: string; display: string; sortKey: number };
}> = [
  // ISO 8601: 2026-12-11T10:14:02.123Z or 2026-12-11 10:14:02,123
  {
    regex: /^(\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(?:[.,]\d{1,6})?(?:Z|[+-]\d{2}:?\d{2})?)/,
    extract: (m) => {
      const raw = m[1];
      const timePart = raw.match(/(\d{2}:\d{2}:\d{2})/)?.[1] ?? raw;
      const parsed = Date.parse(raw.replace(',', '.'));
      return {
        raw,
        display: timePart,
        sortKey: Number.isNaN(parsed) ? timeToSeconds(timePart) : parsed,
      };
    },
  },
  // Nginx error log: 2026/12/11 10:14:05
  {
    regex: /^(\d{4}\/\d{2}\/\d{2} \d{2}:\d{2}:\d{2})/,
    extract: (m) => {
      const raw = m[1];
      const timePart = raw.split(' ')[1] ?? raw;
      const parsed = Date.parse(raw.replace(/\//g, '-'));
      return {
        raw,
        display: timePart,
        sortKey: Number.isNaN(parsed) ? timeToSeconds(timePart) : parsed,
      };
    },
  },
  // Nginx/Apache access log timestamp inside line: [11/Dec/2026:10:14:05 +0000]
  {
    regex: /\[(\d{2}\/[A-Za-z]{3}\/\d{4}:(\d{2}:\d{2}:\d{2})(?:\s+[+-]\d{4})?)\]/,
    extract: (m) => {
      const raw = m[1];
      const timePart = m[2];
      return {
        raw,
        display: timePart,
        sortKey: timeToSeconds(timePart),
      };
    },
  },
  // Syslog: Dec 11 10:14:05
  {
    regex: /^([A-Z][a-z]{2}\s+\d{1,2}\s+(\d{2}:\d{2}:\d{2}))/,
    extract: (m) => ({
      raw: m[1],
      display: m[2],
      sortKey: timeToSeconds(m[2]),
    }),
  },
  // Bracketed or bare HH:MM:SS(.mmm)
  {
    regex: /^\[?(\d{2}:\d{2}:\d{2}(?:[.,]\d{1,3})?)\]?/,
    extract: (m) => {
      const raw = m[1];
      const timePart = raw.slice(0, 8);
      return {
        raw,
        display: timePart,
        sortKey: timeToSeconds(timePart),
      };
    },
  },
];

function timeToSeconds(hhmmss: string): number {
  const parts = hhmmss.split(':').map((n) => parseInt(n, 10));
  if (parts.length !== 3 || parts.some(Number.isNaN)) return 0;
  return parts[0] * 3600 + parts[1] * 60 + parts[2];
}

function estimateTokens(text: string): number {
  if (!text) return 0;
  // Standard ~4 chars per token approximation for mixed logs and English prose
  return Math.ceil(text.length / 4);
}

function extractTimestamp(line: string): {
  raw: string;
  display: string;
  sortKey: number;
  remainder: string;
} | null {
  const trimmed = line.trimStart();
  for (const pattern of TIMESTAMP_PATTERNS) {
    const match = trimmed.match(pattern.regex);
    if (match) {
      const info = pattern.extract(match);
      let remainder = trimmed;
      if (match.index === 0) {
        remainder = trimmed.slice(match[0].length).trimStart();
      } else if (match.index !== undefined) {
        remainder = (
          trimmed.slice(0, match.index) + trimmed.slice(match.index + match[0].length)
        ).trim();
      }
      return { ...info, remainder };
    }
  }
  return null;
}

function isStackTraceContinuation(line: string): boolean {
  if (!line.trim()) return false;
  if (/^Traceback \(most recent call last\):/i.test(line.trim())) return true;
  if (/^\s+File ".*", line \d+/.test(line)) return true;
  if (/^\s+at\s+/.test(line)) return true;
  if (/^\s*Caused by:\s+/i.test(line)) return true;
  if (/^\s*\.\.\. \d+ more/.test(line)) return true;
  // Indented Python code snippet or exception line immediately following File "..."
  if (/^(\s{2,}|\t)/.test(line) && !TIMESTAMP_PATTERNS.some((p) => p.regex.test(line.trimStart()))) {
    return true;
  }
  return false;
}

function isExceptionTerminalLine(line: string): boolean {
  const trimmed = line.trim();
  return /^[A-Za-z_][A-Za-z0-9_.]*(Error|Exception|Timeout|Failure|Interrupt|Warning):\s*/.test(
    trimmed
  );
}

function detectSeverity(text: string): EventSeverity {
  const upper = text.toUpperCase();
  if (
    upper.includes('[CRIT]') ||
    upper.includes('[ALERT]') ||
    upper.includes('[EMERG]') ||
    upper.includes('CRITICAL') ||
    upper.includes('FATAL') ||
    upper.includes('PANIC') ||
    upper.includes('OOMKILL') ||
    upper.includes('OUT OF MEMORY') ||
    upper.includes('CONNECTION POOL EXHAUSTED') ||
    upper.includes('QUEUEPOOL LIMIT') ||
    /\b50[0234]\b/.test(text)
  ) {
    return 'critical';
  }
  if (
    upper.includes('[ERROR]') ||
    upper.includes('ERROR') ||
    upper.includes('EXCEPTION') ||
    upper.includes('TRACEBACK') ||
    upper.includes('FAILED') ||
    upper.includes('TIMEOUT') ||
    upper.includes('TIMED OUT') ||
    upper.includes('REFUSED') ||
    upper.includes('BROKEN PIPE') ||
    /\b5\d{2}\b/.test(text)
  ) {
    return 'error';
  }
  if (
    upper.includes('[WARN]') ||
    upper.includes('WARN') ||
    upper.includes('RETRY') ||
    upper.includes('RETRYING') ||
    upper.includes('SLOW QUERY') ||
    upper.includes('DEGRADED') ||
    upper.includes('HIGH LATENCY') ||
    /\b429\b/.test(text)
  ) {
    return 'warning';
  }
  return 'info';
}

function classifyCategory(text: string): string {
  const lower = text.toLowerCase();

  if (
    lower.includes('nginx') ||
    lower.includes('upstream') ||
    lower.includes('fastcgi') ||
    lower.includes('502 bad gateway') ||
    lower.includes('504 gateway') ||
    lower.includes('client intended to send') ||
    lower.includes('ssl_do_handshake')
  ) {
    return 'Nginx / Upstream Gateway';
  }

  if (
    lower.includes('queuepool') ||
    lower.includes('connection pool') ||
    lower.includes('psycopg2') ||
    lower.includes('sqlalchemy') ||
    lower.includes('postgres') ||
    lower.includes('mysql') ||
    lower.includes('deadlock') ||
    lower.includes('statement timeout') ||
    lower.includes('database') ||
    lower.includes('too many connections') ||
    lower.includes('pool_size') ||
    lower.includes('redis')
  ) {
    return 'Database / Connection Pool';
  }

  if (
    lower.includes('traceback') ||
    lower.includes('keyerror') ||
    lower.includes('typeerror') ||
    lower.includes('valueerror') ||
    lower.includes('attributeerror') ||
    lower.includes('importerror') ||
    lower.includes('runtimeerror') ||
    lower.includes('unhandled exception') ||
    lower.includes('.py"')
  ) {
    return 'Python / Application Traceback';
  }

  if (
    lower.includes('timed out') ||
    lower.includes('timeout') ||
    lower.includes('connection reset') ||
    lower.includes('connection refused') ||
    lower.includes('econnrefused') ||
    lower.includes('etimedout') ||
    lower.includes('dns') ||
    lower.includes('ssl') ||
    lower.includes('tls') ||
    lower.includes('socket')
  ) {
    return 'Network / Timeout';
  }

  if (
    lower.includes('out of memory') ||
    lower.includes('oom') ||
    lower.includes('rate limit') ||
    lower.includes('429') ||
    lower.includes('circuit breaker') ||
    lower.includes('memoryerror')
  ) {
    return 'Resource / Saturation';
  }

  if (lower.includes('deploy') || lower.includes('release') || lower.includes('started worker') || lower.includes('migration')) {
    return 'Deployment / Lifecycle';
  }

  if (lower.includes('retry') || lower.includes('warn')) {
    return 'Retry / Degradation';
  }

  if (/\b5\d{2}\b/.test(lower)) {
    return 'HTTP 5xx Error';
  }

  return 'Application Event';
}

function buildSignature(message: string, stackTraceLines: string[]): string {
  let sig = message.trim();

  // Strip Nginx worker/connection IDs: 2026/12/11 10:14:05 [error] 1234#1234: *5678
  sig = sig.replace(/^\[(?:error|warn|crit|alert|emerg|notice|info)\]\s*\d+#\d+:\s*\*\d+\s*/i, '');
  // Strip generic level brackets/prefixes at start
  sig = sig.replace(/^\[?(?:ERROR|WARN|WARNING|INFO|CRITICAL|FATAL|DEBUG)\]?[\s:-]*/i, '');
  // Strip logger prefixes like [payments-api] [worker-4] [pid: 123]
  sig = sig.replace(/\[(?:pid|tid|worker|thread|req|trace)[=:\s-]*[^\]]+\]/gi, '<PROC>');

  // Normalize UUIDs
  sig = sig.replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<UUID>');
  // Normalize request/trace/session/event/order IDs
  sig = sig.replace(
    /\b(request_id|req_id|trace_id|correlation_id|session_id|order_id|event_id|tx_id|txn_id|user_id)[=:\s]+["']?[A-Za-z0-9_-]{3,}["']?/gi,
    '$1=<ID>'
  );
  sig = sig.replace(/\b(req|tx|evt|tr|usr|cust|inv|pay)_[A-Za-z0-9]{4,}\b/g, '$1_<ID>');
  // Normalize IP:port and IPv4 addresses
  sig = sig.replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<IP>');
  // Normalize hex pointers
  sig = sig.replace(/\b0x[0-9a-f]+\b/gi, '<HEX>');
  // Normalize durations like 30002ms or 12.45s
  sig = sig.replace(/\b\d+(?:\.\d+)?\s*(?:ms|s|sec|seconds)\b/gi, '<DURATION>');
  // Normalize retry attempts and counters like attempt=2/3 or grew to 365 messages
  sig = sig.replace(/\battempt=\d+\/\d+\b/gi, 'attempt=<N>/<N>');
  sig = sig.replace(/\bto\s+\d+\s+messages\b/gi, 'to <N> messages');
  // Normalize quoted dynamic keys/tokens only when long
  sig = sig.replace(/\bport\s+\d+\b/gi, 'port <PORT>');
  sig = sig.replace(/\bpid[=:\s]+\d+\b/gi, 'pid=<PID>');
  sig = sig.replace(/\bworker[-_#:\s]+\d+\b/gi, 'worker-<N>');
  // Normalize numeric values (>= 3 digits) except HTTP status codes (400-599) and common service ports
  sig = sig.replace(/\b(?!4\d{2}\b|5\d{2}\b|443\b|8000\b|8080\b|5432\b|6379\b)\d{3,}\b/g, '<N>');

  // If this is a Python traceback header without detail, append the terminal exception line
  if (/^Traceback \(most recent call last\):/i.test(sig) && stackTraceLines.length > 0) {
    const lastLine = stackTraceLines[stackTraceLines.length - 1].trim();
    const normLast = lastLine
      .replace(/\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/gi, '<UUID>')
      .replace(/\b\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?\b/g, '<IP>')
      .replace(/\b\d+(?:\.\d+)?\s*(?:ms|s)\b/gi, '<DURATION>')
      .replace(/\b\d{4,}\b/g, '<N>');
    sig = `Traceback -> ${normLast}`;
  } else if (stackTraceLines.length > 0) {
    const terminal = [...stackTraceLines].reverse().find((l) => isExceptionTerminalLine(l));
    if (terminal && !sig.includes(terminal.trim().slice(0, 24))) {
      sig = `${sig} | ${terminal.trim().slice(0, 100)}`;
    }
  }

  return sig.replace(/\s+/g, ' ').trim().slice(0, 220);
}

function condenseStackTrace(lines: string[]): string | undefined {
  if (lines.length === 0) return undefined;
  if (lines.length <= 6) {
    return lines.map((l) => l.trimEnd()).join('\n');
  }
  const head = lines.slice(0, 3).map((l) => l.trimEnd());
  const tail = lines.slice(-3).map((l) => l.trimEnd());
  return [...head, `  ... (${lines.length - 6} intermediate stack frames omitted)`, ...tail].join('\n');
}

function parseLogEntries(rawLogs: string): ParsedLogEntry[] {
  const lines = rawLogs.split(/\r?\n/);
  const entries: ParsedLogEntry[] = [];
  let lastKnownDisplay = '00:00:00';
  let lastKnownSort = 0;

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];
    if (!line.trim()) continue;

    const currentEntry = entries[entries.length - 1];

    // Check if this line is a continuation of a stack trace
    if (currentEntry && isStackTraceContinuation(line)) {
      currentEntry.stackTraceLines.push(line);
      // If it's a terminal Python exception line right after indented File lines, capture it and stop extending this block
      continue;
    }

    // Also attach unindented Python exception line immediately following indented Traceback lines
    if (
      currentEntry &&
      currentEntry.stackTraceLines.length > 0 &&
      !extractTimestamp(line) &&
      (isExceptionTerminalLine(line) ||
        /^(Traceback \(most recent call last\):|During handling of the above exception)/i.test(
          line.trim()
        ))
    ) {
      currentEntry.stackTraceLines.push(line);
      continue;
    }

    const ts = extractTimestamp(line);
    const timestampRaw = ts ? ts.raw : lastKnownDisplay;
    const timestampDisplay = ts ? ts.display : lastKnownDisplay;
    const sortKey = ts ? ts.sortKey : lastKnownSort + 0.001;
    if (ts) {
      lastKnownDisplay = ts.display;
      lastKnownSort = ts.sortKey;
    }

    const body = (ts ? ts.remainder : line).trim();
    if (!body) continue;

    const isTracebackStart = /^Traceback \(most recent call last\):/i.test(body);

    entries.push({
      timestampRaw,
      timestampDisplay,
      sortKey,
      level: detectSeverity(body),
      message: body,
      stackTraceLines: isTracebackStart ? [body] : [],
    });
  }

  return entries;
}

const SEVERITY_WEIGHT: Record<EventSeverity, number> = {
  critical: 4,
  error: 3,
  warning: 2,
  info: 1,
};

export function preprocessLogs(
  rawLogs: string,
  serviceInput: string,
  windowInput: string,
  topN = 15
): PreprocessResult {
  const service = serviceInput.trim() || 'unknown-service';
  const window = windowInput.trim() || 'Last 1 hour';

  const rawLinesList = rawLogs.split(/\r?\n/).filter((l) => l.trim().length > 0);
  const rawBytes = Buffer.byteLength(rawLogs, 'utf8');
  const rawChars = rawLogs.length;
  const rawLines = rawLinesList.length;
  const rawEstimatedTokens = estimateTokens(rawLogs);

  const entries = parseLogEntries(rawLogs);

  // Deduplicate and group by (category + normalized signature)
  const groupMap = new Map<
    string,
    {
      category: string;
      severity: EventSeverity;
      signature: string;
      count: number;
      firstOccurrence: string;
      firstSortKey: number;
      lastOccurrence: string;
      lastSortKey: number;
      sampleMessage: string;
      stackTrace?: string;
    }
  >();

  let timeRangeStart: string | null = null;
  let timeRangeEnd: string | null = null;
  let minSort = Infinity;
  let maxSort = -Infinity;

  for (const entry of entries) {
    const fullText =
      entry.stackTraceLines.length > 0
        ? `${entry.message}\n${entry.stackTraceLines.join('\n')}`
        : entry.message;

    const severity = detectSeverity(fullText);
    const category = classifyCategory(fullText);
    const signature = buildSignature(entry.message, entry.stackTraceLines);
    const groupKey = `${category}::${signature}`;

    if (entry.sortKey > 0) {
      if (entry.sortKey < minSort) {
        minSort = entry.sortKey;
        timeRangeStart = entry.timestampDisplay;
      }
      if (entry.sortKey > maxSort) {
        maxSort = entry.sortKey;
        timeRangeEnd = entry.timestampDisplay;
      }
    }

    const existing = groupMap.get(groupKey);
    if (!existing) {
      groupMap.set(groupKey, {
        category,
        severity,
        signature,
        count: 1,
        firstOccurrence: entry.timestampDisplay,
        firstSortKey: entry.sortKey,
        lastOccurrence: entry.timestampDisplay,
        lastSortKey: entry.sortKey,
        sampleMessage: entry.message.slice(0, 260),
        stackTrace: condenseStackTrace(entry.stackTraceLines),
      });
    } else {
      existing.count += 1;
      if (SEVERITY_WEIGHT[severity] > SEVERITY_WEIGHT[existing.severity]) {
        existing.severity = severity;
      }
      if (entry.sortKey < existing.firstSortKey) {
        existing.firstSortKey = entry.sortKey;
        existing.firstOccurrence = entry.timestampDisplay;
      }
      if (entry.sortKey >= existing.lastSortKey) {
        existing.lastSortKey = entry.sortKey;
        existing.lastOccurrence = entry.timestampDisplay;
      }
      if (!existing.stackTrace && entry.stackTraceLines.length > 0) {
        existing.stackTrace = condenseStackTrace(entry.stackTraceLines);
      }
    }
  }

  // Category counts (weighted by total occurrences)
  const categoryCounts: Record<string, number> = {};
  for (const g of groupMap.values()) {
    categoryCounts[g.category] = (categoryCounts[g.category] ?? 0) + g.count;
  }

  // Rank unique patterns: prioritize critical/error/warning + occurrence count, while retaining deployment/lifecycle markers
  const allGroups = Array.from(groupMap.values());
  allGroups.sort((a, b) => {
    // Keep deployment/lifecycle info markers visible alongside high-severity errors
    const aScore =
      SEVERITY_WEIGHT[a.severity] * 1000 +
      Math.min(a.count, 500) +
      (a.category === 'Deployment / Lifecycle' ? 1500 : 0);
    const bScore =
      SEVERITY_WEIGHT[b.severity] * 1000 +
      Math.min(b.count, 500) +
      (b.category === 'Deployment / Lifecycle' ? 1500 : 0);
    return bScore - aScore;
  });

  const selectedGroups = allGroups.slice(0, topN);
  // Sort selected top patterns chronologically by firstOccurrence so the LLM sees the true causal order
  selectedGroups.sort((a, b) => a.firstSortKey - b.firstSortKey);

  const topPatterns: ErrorPatternGroup[] = selectedGroups.map((g, idx) => ({
    id: `pat-${idx + 1}`,
    category: g.category,
    severity: g.severity,
    signature: g.signature,
    count: g.count,
    firstOccurrence: g.firstOccurrence,
    lastOccurrence: g.lastOccurrence,
    sampleMessage: g.sampleMessage,
    stackTrace: g.stackTrace,
  }));

  // Build compact condensed summary for the LLM
  const summaryLines: string[] = [
    `INCIDENT DIGEST`,
    `Service: ${service} | Window: ${window} | Span: ${timeRangeStart ?? 'N/A'} -> ${timeRangeEnd ?? 'N/A'}`,
    `Parsed Entries: ${entries.length} | Unique Patterns: ${allGroups.length} | Top Patterns Shown: ${topPatterns.length}`,
    `Categories: ${Object.entries(categoryCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([cat, cnt]) => `${cat} (${cnt})`)
      .join(', ')}`,
    ``,
    `DEDUPLICATED PATTERNS (CHRONOLOGICAL):`,
  ];

  topPatterns.forEach((p, idx) => {
    summaryLines.push(
      `[${idx + 1}] [${p.severity.toUpperCase()}] ${p.category} | x${p.count} | ${p.firstOccurrence}..${p.lastOccurrence} | ${p.signature}`
    );
    if (p.sampleMessage && p.sampleMessage !== p.signature) {
      summaryLines.push(`    Sample: ${p.sampleMessage}`);
    }
    if (p.stackTrace) {
      summaryLines.push(`    Trace: ${p.stackTrace.replace(/\n+/g, ' // ')}`);
    }
  });

  const condensedSummary = summaryLines.join('\n');
  const condensedBytes = Buffer.byteLength(condensedSummary, 'utf8');
  const condensedChars = condensedSummary.length;
  const condensedLines = condensedSummary.split('\n').length;
  const condensedEstimatedTokens = estimateTokens(condensedSummary);

  const charReductionPercent =
    rawChars > 0
      ? Number((((rawChars - condensedChars) / rawChars) * 100).toFixed(1))
      : 0;

  const tokenReductionPercent =
    rawEstimatedTokens > 0
      ? Number(
          (
            ((rawEstimatedTokens - condensedEstimatedTokens) / rawEstimatedTokens) *
            100
          ).toFixed(1)
        )
      : 0;

  const duplicatesRemoved = Math.max(0, entries.length - allGroups.length);

  const stats: CompressionStats = {
    rawBytes,
    rawChars,
    rawLines,
    rawEstimatedTokens,
    condensedBytes,
    condensedChars,
    condensedLines,
    condensedEstimatedTokens,
    charReductionPercent,
    tokenReductionPercent,
    uniquePatternsCount: allGroups.length,
    totalEntriesParsed: entries.length,
    duplicatesRemoved,
  };

  return {
    service,
    window,
    timeRangeStart,
    timeRangeEnd,
    topPatterns,
    categoryCounts,
    condensedSummary,
    stats,
  };
}
