import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { analyzeScam } from './server/scamAnalyzer.ts';
import { appendHistory, clearHistory, deleteHistoryItem, listHistory } from './server/historyStore.ts';
import type { AnalyzeRequestPayload } from './src/types.ts';

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD = process.env.NODE_ENV === 'production';

// Lightweight sliding-window rate limiter per IP (30 analyze requests / minute)
const rateBuckets = new Map<string, { count: number; resetAt: number }>();
const RATE_LIMIT_MAX = 30;
const RATE_WINDOW_MS = 60_000;

function checkRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = rateBuckets.get(ip);
  if (!entry || entry.resetAt <= now) {
    rateBuckets.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
    return true;
  }
  if (entry.count >= RATE_LIMIT_MAX) {
    return false;
  }
  entry.count += 1;
  return true;
}

async function createApp() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '9mb' }));

  app.get('/api/health', (_req, res) => {
    const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
    res.json({ ok: true, aiConfigured: hasKey });
  });

  app.post('/api/analyze', async (req, res) => {
    const clientIp = req.ip || 'unknown';
    if (!checkRateLimit(clientIp)) {
      res.status(429).json({
        error: 'Too many checks in a short time. Please wait a few seconds and try again.',
      });
      return;
    }

    try {
      const body = (req.body ?? {}) as AnalyzeRequestPayload;
      const result = await analyzeScam(body);
      await appendHistory(result);
      res.json({ result });
    } catch (error) {
      const errObj = error as Error & { statusCode?: number; status?: number };
      const message = errObj?.message || 'Unable to analyze this submission right now.';
      let statusCode = errObj?.statusCode || errObj?.status || 500;

      if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
        statusCode = 403;
      } else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
        statusCode = 429;
      }

      res.status(statusCode).json({ error: message });
    }
  });

  app.get('/api/history', async (_req, res) => {
    try {
      const items = await listHistory();
      res.json({ items });
    } catch {
      res.status(500).json({ error: 'Unable to load recent checks.' });
    }
  });

  app.delete('/api/history/:id', async (req, res) => {
    try {
      const id = String(req.params.id || '').trim();
      if (!id || id.length > 64) {
        res.status(400).json({ error: 'Invalid check ID.' });
        return;
      }
      const deleted = await deleteHistoryItem(id);
      if (!deleted) {
        res.status(404).json({ error: 'Check record not found.' });
        return;
      }
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to delete record.' });
    }
  });

  app.delete('/api/history', async (_req, res) => {
    try {
      await clearHistory();
      res.json({ ok: true });
    } catch {
      res.status(500).json({ error: 'Unable to clear history.' });
    }
  });

  const distDir = path.resolve(process.cwd(), 'dist');
  const useStaticDist = IS_PROD && fs.existsSync(distDir);

  if (useStaticDist) {
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`VerifyFirst server running on http://0.0.0.0:${PORT}`);
  });
}

createApp().catch((err) => {
  console.error('Failed to start VerifyFirst server:', err);
  process.exit(1);
});
