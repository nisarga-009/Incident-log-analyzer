import 'dotenv/config';
import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { analyzeCondensedLogs } from './server/geminiAnalyzer.ts';
import { preprocessLogs } from './server/logPreprocessor.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const MAX_LOG_LENGTH = 2_000_000; // 2 MB text payload guard

async function startServer() {
  const app = express();

  app.use(express.json({ limit: '5mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok' });
  });

  app.post('/api/analyze', async (req, res) => {
    try {
      const body = req.body as {
        logs?: unknown;
        service?: unknown;
        window?: unknown;
      };

      if (!body || typeof body.logs !== 'string') {
        res.status(400).json({ error: 'Raw logs must be provided as text.' });
        return;
      }

      const rawLogs = body.logs;
      if (!rawLogs.trim()) {
        res.status(400).json({ error: 'Please paste or upload non-empty logs before analyzing.' });
        return;
      }

      if (rawLogs.length > MAX_LOG_LENGTH) {
        res.status(413).json({
          error: 'Log input exceeds the 2 MB limit. Please narrow the time window or trim the log excerpt.',
        });
        return;
      }

      const service =
        typeof body.service === 'string' && body.service.trim()
          ? body.service.trim().slice(0, 100)
          : 'unknown-service';

      const window =
        typeof body.window === 'string' && body.window.trim()
          ? body.window.trim().slice(0, 80)
          : 'Last 1 hour';

      // Step 1: Preprocess and compress logs BEFORE calling the LLM
      const preprocessing = preprocessLogs(rawLogs, service, window);

      if (preprocessing.stats.totalEntriesParsed === 0) {
        res.status(400).json({
          error: 'No valid log entries could be parsed from the provided input.',
        });
        return;
      }

      // Step 2: Send ONLY the condensed summary to Gemini
      const analysis = await analyzeCondensedLogs(preprocessing);

      res.json({
        ...analysis,
        preprocessing,
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : 'Unexpected server error during analysis.';
      console.error('Incident analysis error:', message);

      if (message.includes('GEMINI_API_KEY')) {
        res.status(503).json({ error: message });
        return;
      }

      if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
        res.status(401).json({
          error:
            'Gemini API key is invalid or unauthorized. Please verify GEMINI_API_KEY in Settings > Secrets.',
        });
        return;
      }

      if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        res.status(429).json({
          error: 'Gemini API quota exceeded. Please retry shortly or check your quota in Settings > Secrets.',
        });
        return;
      }

      res.status(500).json({
        error: `Analysis failed: ${message}`,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Incident Log Analyzer server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
