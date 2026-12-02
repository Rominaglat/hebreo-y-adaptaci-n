// Portal 2.0 — where per-student state lives.
//
// After launch: the portal2_user_state table, written only through the
// portal2_save_placement / portal2_mark_welcome_seen RPCs
// (migration 20261202120000_portal2_launch.sql).
//
// Before the migration runs (the Vercel preview of the portal-2.0 branch
// talks to the live database) and in demo mode, that table doesn't exist, so
// we fall back to this browser's localStorage — exactly how the demo worked.

import type { SupabaseClient } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';

// The generated types don't know the Portal 2.0 table/RPCs until the
// migration has run and types are regenerated.
const db = supabase as unknown as SupabaseClient;

const DEMO = import.meta.env.VITE_DEMO_MODE === 'true';

export interface StoredPlacement {
  stage: number;
  goal: number | null;
  answeredAt: string;
}

interface StateRow {
  placement_stage: number | null;
  placement_goal: number | null;
  placement_at: string | null;
  welcome_seen_at: string | null;
}

/** The table/RPC isn't there yet (pre-launch) → use localStorage. */
function isMissing(error: { code?: string; message?: string } | null): boolean {
  if (!error) return false;
  return ['42P01', '42883', 'PGRST202', 'PGRST205'].includes(error.code ?? '')
    || /does not exist|could not find/i.test(error.message ?? '');
}

// ── localStorage fallback ──
const placementKey = (uid: string) => `portal2:placement:${uid}`;
const welcomeKey = (uid: string) => `portal2:welcome-seen:${uid}`;
const local = {
  getPlacement(uid: string): StoredPlacement | null {
    try {
      const raw = localStorage.getItem(placementKey(uid));
      return raw ? (JSON.parse(raw) as StoredPlacement) : null;
    } catch { return null; }
  },
  setPlacement(uid: string, p: StoredPlacement) {
    try { localStorage.setItem(placementKey(uid), JSON.stringify(p)); } catch { /* ignore */ }
  },
  getWelcomeSeen(uid: string): boolean {
    try { return localStorage.getItem(welcomeKey(uid)) === '1'; } catch { return true; }
  },
  setWelcomeSeen(uid: string) {
    try { localStorage.setItem(welcomeKey(uid), '1'); } catch { /* ignore */ }
  },
};

type Loaded = { row: StateRow | null } | { fallback: true };

async function loadRow(uid: string): Promise<Loaded> {
  if (DEMO) return { fallback: true };
  const { data, error } = await db
    .from('portal2_user_state')
    .select('placement_stage, placement_goal, placement_at, welcome_seen_at')
    .eq('user_id', uid)
    .maybeSingle();
  if (isMissing(error)) return { fallback: true };
  if (error) throw error;
  return { row: (data as StateRow | null) ?? null };
}

export async function fetchPlacement(uid: string): Promise<StoredPlacement | null> {
  try {
    const res = await loadRow(uid);
    if ('fallback' in res) return local.getPlacement(uid);
    const r = res.row;
    if (!r || r.placement_stage === null) return null;
    return { stage: r.placement_stage, goal: r.placement_goal, answeredAt: r.placement_at ?? '' };
  } catch (e) {
    console.error('[portal2] placement read failed', e);
    return null;
  }
}

/** Resolves true when saved. The server refuses a student who already has progress. */
export async function storePlacement(uid: string, p: StoredPlacement): Promise<boolean> {
  let saved = false;
  if (DEMO) {
    local.setPlacement(uid, p);
    saved = true;
  } else {
    const { error } = await db.rpc('portal2_save_placement', { p_stage: p.stage, p_goal: p.goal });
    if (isMissing(error)) {
      local.setPlacement(uid, p);
      saved = true;
    } else if (error) {
      console.error('[portal2] placement save failed', error);
    } else {
      saved = true;
    }
  }
  window.dispatchEvent(new Event('portal2:placement'));
  return saved;
}

/** On a read error we answer "seen" — better to skip the welcome than nag. */
export async function fetchWelcomeSeen(uid: string): Promise<boolean> {
  try {
    const res = await loadRow(uid);
    if ('fallback' in res) return local.getWelcomeSeen(uid);
    return !!res.row?.welcome_seen_at;
  } catch (e) {
    console.error('[portal2] welcome flag read failed', e);
    return true;
  }
}

export async function storeWelcomeSeen(uid: string): Promise<void> {
  if (DEMO) { local.setWelcomeSeen(uid); return; }
  const { error } = await db.rpc('portal2_mark_welcome_seen');
  if (isMissing(error)) local.setWelcomeSeen(uid);
  else if (error) console.error('[portal2] welcome flag save failed', error);
}
