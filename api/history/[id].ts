import type { IncomingMessage, ServerResponse } from 'node:http';
import { deleteHistoryItem } from '../../server/historyStore.ts';
import { sendJson } from '../_lib/http.ts';

export default async function handler(req: IncomingMessage, res: ServerResponse): Promise<void> {
  if (req.method !== 'DELETE') {
    sendJson(res, 405, { error: 'Method not allowed' });
    return;
  }

  try {
    const reqWithQuery = req as IncomingMessage & { query?: Record<string, string | string[]> };
    const queryId = reqWithQuery.query?.id;
    let id = Array.isArray(queryId) ? queryId[0] : queryId;

    if (!id && req.url) {
      const pathname = req.url.split('?')[0] ?? '';
      const lastSegment = pathname.split('/').filter(Boolean).pop();
      if (lastSegment && lastSegment !== 'history') {
        id = decodeURIComponent(lastSegment);
      }
    }

    const cleanId = String(id || '').trim();
    if (!cleanId || cleanId.length > 64) {
      sendJson(res, 400, { error: 'Invalid check ID.' });
      return;
    }

    const deleted = await deleteHistoryItem(cleanId);
    if (!deleted) {
      sendJson(res, 404, { error: 'Check record not found.' });
      return;
    }

    sendJson(res, 200, { ok: true });
  } catch {
    sendJson(res, 500, { error: 'Unable to delete record.' });
  }
}
