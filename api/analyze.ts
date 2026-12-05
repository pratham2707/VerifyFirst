import type { IncomingMessage, ServerResponse } from 'node:http';
import { analyzeScam } from '../server/scamAnalyzer.ts';
import { appendHistory } from '../server/historyStore.ts';
import type { AnalyzeRequestPayload } from '../src/types.ts';
import { checkRateLimit, getClientIp, parseJsonBody, sendJson } from './_lib/http.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'POST') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  if (!checkRateLimit(getClientIp(req))) {
    sendJson(res, 429, {
      error: 'Too many checks in a short time. Please wait a few seconds and try again.',
    });
    return;
  }

  try {
    const body = await parseJsonBody<AnalyzeRequestPayload>(req);
    const result = await analyzeScam(body);
    await appendHistory(result);
    sendJson(res, 200, { result });
  } catch (error) {
    const errObj = error as Error & { statusCode?: number; status?: number };
    const message = errObj?.message || 'Unable to analyze this submission right now.';
    let statusCode = errObj?.statusCode || errObj?.status || 500;

    if (message.includes('API_KEY_INVALID') || message.includes('PERMISSION_DENIED')) {
      statusCode = 403;
    } else if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
      statusCode = 429;
    }

    sendJson(res, statusCode, { error: message });
  }
}
