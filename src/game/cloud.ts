import type { GameState, SaveMeta } from './types';
import { normalizeState, saveMetaFromState } from './state';

// Optional cloud sync through Supabase (PostgREST). The app is fully playable
// offline with local saves. Provide VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY
// to turn on sync. See supabase/schema.sql for the table and policies.

const URL_BASE = (import.meta.env.VITE_SUPABASE_URL as string | undefined)?.replace(/\/$/, '') || '';
const ANON_KEY = (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined) || '';

export function isCloudConfigured(): boolean {
  return !!URL_BASE && !!ANON_KEY;
}

function headers(extra: Record<string, string> = {}): Record<string, string> {
  return {
    apikey: ANON_KEY,
    Authorization: `Bearer ${ANON_KEY}`,
    'Content-Type': 'application/json',
    ...extra,
  };
}

function rowId(code: string, slot: string): string {
  return `${code.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 40)}:${slot}`;
}

async function parseError(res: Response): Promise<string> {
  try {
    const data = await res.json();
    return data.message || data.hint || data.error || `HTTP ${res.status}`;
  } catch {
    return `HTTP ${res.status}`;
  }
}

export async function pushCloudSave(code: string, slot: string, state: GameState): Promise<void> {
  if (!isCloudConfigured()) throw new Error('Cloud sync is not configured.');
  if (!code.trim()) throw new Error('Enter a sync phrase first.');
  const meta = saveMetaFromState(state, slot);
  const res = await fetch(`${URL_BASE}/rest/v1/no_trace_saves?on_conflict=id`, {
    method: 'POST',
    headers: headers({ Prefer: 'resolution=merge-duplicates,return=minimal' }),
    body: JSON.stringify({
      id: rowId(code, slot),
      sync_code: code.trim(),
      slot,
      meta,
      save: state,
      updated_at: new Date().toISOString(),
    }),
  });
  if (!res.ok) throw new Error(await parseError(res));
}

export async function pullCloudSave(code: string, slot: string): Promise<{ state: GameState; meta: SaveMeta } | null> {
  if (!isCloudConfigured()) throw new Error('Cloud sync is not configured.');
  if (!code.trim()) throw new Error('Enter a sync phrase first.');
  const res = await fetch(
    `${URL_BASE}/rest/v1/no_trace_saves?select=save,meta,updated_at&id=eq.${encodeURIComponent(rowId(code, slot))}`,
    { headers: headers() },
  );
  if (!res.ok) throw new Error(await parseError(res));
  const rows = await res.json();
  if (!rows.length) return null;
  const state = normalizeState(rows[0].save);
  return { state, meta: saveMetaFromState(state, slot) };
}

export async function listCloudSaves(code: string): Promise<Record<string, SaveMeta>> {
  if (!isCloudConfigured()) throw new Error('Cloud sync is not configured.');
  if (!code.trim()) throw new Error('Enter a sync phrase first.');
  const res = await fetch(
    `${URL_BASE}/rest/v1/no_trace_saves?select=meta,slot,updated_at&sync_code=eq.${encodeURIComponent(code.trim())}`,
    { headers: headers() },
  );
  if (!res.ok) throw new Error(await parseError(res));
  const rows: any[] = await res.json();
  const out: Record<string, SaveMeta> = {};
  for (const row of rows) {
    if (row.meta) out[row.slot] = { ...row.meta, slot: row.slot, savedAt: new Date(row.updated_at).getTime() };
  }
  return out;
}

export async function deleteCloudSave(code: string, slot: string): Promise<void> {
  if (!isCloudConfigured()) return;
  const res = await fetch(`${URL_BASE}/rest/v1/no_trace_saves?id=eq.${encodeURIComponent(rowId(code, slot))}`, {
    method: 'DELETE', headers: headers(),
  });
  if (!res.ok) throw new Error(await parseError(res));
}
