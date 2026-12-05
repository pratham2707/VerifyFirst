import type { IncomingMessage, ServerResponse } from 'node:http';
import { sendJson } from './_lib/http.ts';

export default function handler(req: IncomingMessage, res: ServerResponse): void {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }
  const hasKey = Boolean(process.env.GEMINI_API_KEY && process.env.GEMINI_API_KEY !== 'MY_GEMINI_API_KEY');
  sendJson(res, 200, { ok: true, aiConfigured: hasKey });
}
