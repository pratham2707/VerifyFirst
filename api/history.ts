import type { IncomingMessage, ServerResponse } from 'node:http';
import { clearHistory, listHistory } from '../server/historyStore.ts';
import { sendJson } from './_lib/http.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method === 'GET') {
    try {
      const items = await listHistory();
      sendJson(res, 200, { items });
    } catch {
      sendJson(res, 500, { error: 'Unable to load recent checks.' });
    }
    return;
  }

  if (req.method === 'DELETE') {
    try {
      await clearHistory();
      sendJson(res, 200, { ok: true });
    } catch {
      sendJson(res, 500, { error: 'Unable to clear history.' });
    }
    return;
  }

  sendJson(res, 405, { error: 'Method not allowed' });
}
