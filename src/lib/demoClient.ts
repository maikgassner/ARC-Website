// One fake Supabase client for the local previews (`npm run dev`, then
// /admin/…?demo). Pages pass it to initAdmin() only when
// import.meta.env.DEV is true, so neither this nor the demo data ships
// (npm run check fails when it does). Build the data inside a function:
// `() => demoClient({ rows: { … } })`, never at module level.
//
// It knows the part of the query builder the admin pages use: from / select /
// eq / neq / in / is / not / match / order / range / limit / single /
// maybeSingle / update / insert / delete, awaited or with then. Writes change
// the rows for the rest of the page's life. rpc and functions.invoke answer
// from the handlers given. storage: signed URLs, list, remove, upload.
import type { SupabaseClient } from '@supabase/supabase-js';

export type DemoRow = Record<string, unknown>;
type Result = { data: unknown; error: { message: string; code?: string } | null };
type Filter = (r: DemoRow) => boolean;

export type DemoOptions = {
  rows?: Record<string, DemoRow[]>;
  // Answers per function name. A name not listed: { data: null } by
  // default, or "Could not find the function" with `unknownRpc: 'missing'`
  // (to preview a database where it has not run yet).
  rpc?: Record<string, (args: Record<string, unknown>) => unknown>;
  unknownRpc?: 'null' | 'missing';
  invoke?: (name: string, body: Record<string, unknown>) => unknown;
  storage?: { signedUrl?: string; list?: (bucket: string, prefix: string) => { name: string }[] };
  userId?: string;
};

// An ISO time `h` hours before now.
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3600000).toISOString();

export function demoClient(o: DemoOptions = {}): SupabaseClient {
  const tables = o.rows ?? {};
  let nextId = 1;

  const query = (table: string) => {
    const rowsOf = () => (tables[table] ??= []);
    const filters: Filter[] = [];
    let write: { kind: 'update'; patch: DemoRow } | { kind: 'delete' } | { kind: 'insert'; rows: DemoRow[] } | null = null;
    let sort: { key: string; asc: boolean }[] = [];
    let from = 0, to = Infinity;
    const matching = () => rowsOf().filter((r) => filters.every((f) => f(r)));
    const run = (): Result => {
      if (write?.kind === 'insert') {
        const added = write.rows.map((r) => ({ id: `demo${nextId++}`, ...r }));
        rowsOf().unshift(...added);
        return { data: added, error: null };
      }
      if (write?.kind === 'update') {
        const hit = matching();
        for (const r of hit) Object.assign(r, write.patch);
        return { data: hit, error: null };
      }
      if (write?.kind === 'delete') {
        const hit = new Set(matching());
        tables[table] = rowsOf().filter((r) => !hit.has(r));
        return { data: [...hit], error: null };
      }
      const cmp = (a: DemoRow, b: DemoRow) => {
        for (const s of sort) {
          const x = String(a[s.key] ?? ''), y = String(b[s.key] ?? '');
          if (x !== y) return (x < y ? -1 : 1) * (s.asc ? 1 : -1);
        }
        return 0;
      };
      return { data: matching().sort(cmp).slice(from, to + 1), error: null };
    };
    const first = (): Result => {
      const { data, error } = run();
      return { data: (Array.isArray(data) ? data[0] : data) ?? null, error };
    };
    const api = {
      select: () => api,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return api; },
      neq: (k: string, v: unknown) => { filters.push((r) => r[k] !== v); return api; },
      in: (k: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[k])); return api; },
      is: (k: string, v: null | boolean) => { filters.push((r) => (r[k] ?? null) === v); return api; },
      not: (k: string, _op: string, v: unknown) => { filters.push((r) => (r[k] ?? null) !== v); return api; },
      match: (m: DemoRow) => { filters.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)); return api; },
      order: (key: string, opts?: { ascending?: boolean }) => { sort = [...sort, { key, asc: opts?.ascending !== false }]; return api; },
      range: (a: number, b: number) => { from = a; to = b; return api; },
      limit: (n: number) => { to = from + n - 1; return api; },
      update: (patch: DemoRow) => { write = { kind: 'update', patch }; return api; },
      insert: (rows: DemoRow | DemoRow[]) => { write = { kind: 'insert', rows: Array.isArray(rows) ? rows : [rows] }; return api; },
      delete: () => { write = { kind: 'delete' }; return api; },
      single: async () => first(),
      maybeSingle: async () => first(),
      then: <T>(ok: (r: Result) => T, fail?: (e: unknown) => T) => Promise.resolve().then(run).then(ok, fail),
    };
    return api;
  };

  const rpc = async (fn: string, args: Record<string, unknown> = {}): Promise<Result> => {
    const answer = o.rpc?.[fn];
    if (answer) return { data: answer(args) ?? null, error: null };
    return o.unknownRpc === 'missing'
      ? { data: null, error: { code: 'PGRST202', message: `Could not find the function public.${fn}` } }
      : { data: null, error: null };
  };

  const invoke = async (name: string, opts: { body?: Record<string, unknown> } = {}): Promise<Result> =>
    ({ data: o.invoke ? (await o.invoke(name, opts.body ?? {})) ?? null : null, error: null });

  const storage = {
    from: (bucket: string) => ({
      createSignedUrl: async (_path: string, _seconds: number) => ({ data: { signedUrl: o.storage?.signedUrl ?? '/img/landing/feed-body.jpg' }, error: null }),
      list: async (prefix = '') => ({ data: o.storage?.list?.(bucket, prefix) ?? [], error: null }),
      remove: async (names: string[]) => ({ data: names.map((name) => ({ name })), error: null }),
      upload: async (path: string) => ({ data: { path }, error: null }),
    }),
  };

  const client = {
    from: query,
    rpc,
    functions: { invoke },
    storage,
    auth: { getUser: async () => ({ data: { user: { id: o.userId ?? 'demo' } }, error: null }) },
  };
  return client as unknown as SupabaseClient;
}
