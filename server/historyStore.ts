import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import type { ScamAnalysisResult } from '../src/types.ts';

const MAX_HISTORY_ITEMS = 50;

function resolveStorePath(): string {
  const preferredDir = path.resolve(process.cwd(), '.data');
  const resolved = path.resolve(preferredDir, 'verifyfirst-history.json');
  if (!resolved.startsWith(preferredDir + path.sep)) {
    throw new Error('Invalid store path');
  }
  return resolved;
}

const PRIMARY_PATH = resolveStorePath();
const FALLBACK_PATH = path.resolve(os.tmpdir(), 'verifyfirst-history.json');

let activeStorePath = PRIMARY_PATH;
let writeQueue: Promise<void> = Promise.resolve();

async function readStore(): Promise<ScamAnalysisResult[]> {
  for (const candidate of [activeStorePath, FALLBACK_PATH]) {
    try {
      const content = await fs.readFile(candidate, 'utf8');
      const parsed = JSON.parse(content);
      if (Array.isArray(parsed)) {
        activeStorePath = candidate;
        return parsed as ScamAnalysisResult[];
      }
    } catch {
      // Try next location or initialize empty
    }
  }
  return [];
}

async function writeStore(items: ScamAnalysisResult[]): Promise<void> {
  const payload = JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS), null, 2);
  const candidates = [activeStorePath, FALLBACK_PATH];
  for (const target of candidates) {
    try {
      const dir = path.dirname(target);
      await fs.mkdir(dir, { recursive: true });
      const tmpTarget = `${target}.tmp-${process.pid}-${Date.now()}`;
      await fs.writeFile(tmpTarget, payload, 'utf8');
      await fs.rename(tmpTarget, target);
      activeStorePath = target;
      return;
    } catch {
      // Fallback to OS tmpdir if workspace dir is read-only
    }
  }
}

export async function listHistory(): Promise<ScamAnalysisResult[]> {
  return readStore();
}

export async function appendHistory(item: ScamAnalysisResult): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    const existing = await readStore();
    const updated = [item, ...existing.filter((entry) => entry.id !== item.id)].slice(0, MAX_HISTORY_ITEMS);
    await writeStore(updated);
  });
  await writeQueue;
}

export async function deleteHistoryItem(id: string): Promise<boolean> {
  let removed = false;
  writeQueue = writeQueue.then(async () => {
    const existing = await readStore();
    const filtered = existing.filter((entry) => entry.id !== id);
    removed = filtered.length !== existing.length;
    if (removed) {
      await writeStore(filtered);
    }
  });
  await writeQueue;
  return removed;
}

export async function clearHistory(): Promise<void> {
  writeQueue = writeQueue.then(async () => {
    await writeStore([]);
  });
  await writeQueue;
}
