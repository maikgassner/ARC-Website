// Shared by the admin pages (/admin moderation, /admin/places).
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { errorState } from './adminUi';

// Publishable keys — public by design, same as in the app.
export const ENVS = {
  prod: { url: 'https://jbcfgxxdbnjtxclygpgm.supabase.co', key: 'sb_publishable_FlWYjGOw7Db-HwB8Exx3VQ_Ds35WLl9' },
  test: { url: 'https://mgqsxbzqdgvgvnukvknp.supabase.co', key: 'sb_publishable_45AbKAxYJPxCPVY3YMMnMQ_myH6LbsA' },
} as const;
export type Env = keyof typeof ENVS;

function loadEnv(): Env {
  try { if (localStorage.getItem('arc-admin-env') === 'test') return 'test'; } catch {}
  return 'prod';
}
function saveEnv(env: Env) {
  try { localStorage.setItem('arc-admin-env', env); } catch {}
}

// One session per database, shared between the admin pages.
// One client per database for the page's lifetime: initAdmin's start() runs
// again after sign-in, sign-out and env switches, and a new client each time
// left several auth clients on the same storage key ("Multiple GoTrueClient
// instances" warning).
const clients: Partial<Record<Env, SupabaseClient>> = {};
function makeClient(env: Env): SupabaseClient {
  return (clients[env] ??= createClient(ENVS[env].url, ENVS[env].key, { auth: { storageKey: `arc-admin-${env}` } }));
}

export const BUCKET = 'location-photos';
export const photoUrl = (env: Env, path: string) =>
  path.startsWith('/') || path.startsWith('blob:') ? path : `${ENVS[env].url}/storage/v1/object/public/${BUCKET}/${path}`;

export type Child = Node | string | null | undefined | false | 0;

export const safeHref = (v: unknown): string => {
  const url = String(v ?? '').trim();
  return /^(https?:|mailto:|blob:|\/|#)/i.test(url) ? url : '#';
};

// Tiny element builder — user content always goes in as text, never as HTML.
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, props: Record<string, any> = {}, ...children: Child[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(props)) {
    if (v === undefined) continue;
    if (k === 'class') node.className = v;
    // Links from data (imports, suggestions, a page Claude read) only as web,
    // mail, blob or in-site links: a "javascript:" href would run on the admin
    // site when clicked (review 2026-12-02).
    else if (k === 'href') (node as any).href = safeHref(v);
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), v);
    else if (k.includes('-')) node.setAttribute(k, String(v));
    else (node as any)[k] = v;
  }
  add(node, ...children);
  return node;
}

// Like node.append, but skips the false/undefined from `cond && el(...)`.
export const add = (node: Element, ...kids: Child[]) => kids.forEach((k) => { if (k) node.append(k); });

export function svgIcon(d: string, size = 16, weight = 3) {
  const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  s.setAttribute('aria-hidden', 'true');
  for (const [k, v] of Object.entries({ viewBox: '0 0 24 24', width: size, height: size, fill: 'none', stroke: 'currentColor', 'stroke-width': weight, 'stroke-linecap': 'round', 'stroke-linejoin': 'round' }))
    s.setAttribute(k, String(v));
  const p = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  p.setAttribute('d', d);
  s.append(p);
  return s;
}

function makeToast(node: HTMLElement) {
  let timer: number | undefined;
  return (msg: string) => {
    node.textContent = msg;
    node.classList.add('show');
    clearTimeout(timer);
    timer = window.setTimeout(() => node.classList.remove('show'), 2400);
  };
}

// Post and comment bodies store a mention as "@[Name](userId)" (app
// utils/mentions.ts). Shown as plain text, it reads "@Name".
export const plainMentions = (body: string) => body.replace(/@\[([^\]]+)\]\(([0-9a-f-]{36})\)/g, '@$1');

// Up to two initials for an avatar ("Maik Gassner" -> "MG").
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  const letters = (parts.length > 1 ? [parts[0], parts[parts.length - 1]] : parts.slice(0, 1)).map((p) => Array.from(p)[0] ?? '');
  return letters.join('').toUpperCase() || '?';
}

// Avatar colour 1..8 (--avatar1..8 in styles/admin-tokens.css), stable per id.
export function avatarTone(id: string): number {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return (Math.abs(h) % 8) + 1;
}

const q = <T extends Element>(sel: string) => document.querySelector(sel) as T;

let toastFn: ((msg: string) => void) | undefined;
export const toast = (msg: string) => (toastFn ??= makeToast(q<HTMLElement>('[data-toast]')))(msg);

export function openLightbox(src: string) {
  const box = q<HTMLDialogElement>('[data-lightbox]');
  (box.querySelector('img') as HTMLImageElement).src = src;
  box.showModal();
}

type Ready = (sb: SupabaseClient, env: Env) => void | Promise<void>;
// canLeave: asked before an env switch, Refresh or Sign out reloads the
// page's content. A page with unsaved changes asks the admin there and
// returns false on Cancel: then nothing changes (env, stored env, label).
type AdminOptions = { canLeave?: () => boolean };

// Wires the shared AdminShell chrome: env pills, login, sign-out, refresh.
// `onReady` runs whenever a signed-in client is available (after load,
// login, env switch or refresh); the page renders into [data-app].
// `demo` (dev server + ?demo only) skips auth with a fake client.
export function initAdmin(onReady: Ready, demo?: () => SupabaseClient, opts: AdminOptions = {}) {
  const loginForm = q<HTMLFormElement>('[data-login]');
  const signOutBtn = q<HTMLButtonElement>('[data-signout]');
  const refreshBtn = q<HTMLButtonElement>('[data-refresh]');
  const statusEl = q<HTMLElement>('[data-status]');
  const app = q<HTMLElement>('[data-app]');
  const userBox = q<HTMLElement>('[data-user]');
  const lightbox = q<HTMLDialogElement>('[data-lightbox]');
  const envBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-env]'));
  lightbox.addEventListener('click', () => lightbox.close());

  let env = loadEnv();
  let sb: SupabaseClient;
  const badges = navBadges();
  const paintEnv = () => {
    envBtns.forEach((b) => b.setAttribute('aria-checked', String(b.dataset.env === env)));
    document.documentElement.dataset.env = env; // switches the sidebar note and the top bar label
  };
  // Signed-in admin at the bottom of the sidebar. The profile name is a
  // one-row read of the admin's own profile; the email stands in without one.
  const paintUser = (id: string, name: string) => {
    q<HTMLElement>('[data-user-name]').textContent = name;
    const avatar = q<HTMLElement>('[data-user-avatar]');
    avatar.textContent = initials(name);
    avatar.style.background = `var(--avatar${avatarTone(id)})`;
  };
  const loadUser = async (user: { id: string; email?: string }) => {
    const fallback = user.email?.split('@')[0] ?? 'Admin';
    paintUser(user.id, fallback);
    const { data, error } = await sb.from('profiles').select('name').eq('user_id', user.id).maybeSingle();
    if (error) { console.warn('Admin name not loaded:', error.message); return; }
    const name = typeof data?.name === 'string' ? data.name.trim() : '';
    if (name) paintUser(user.id, name);
  };

  // A page whose onReady throws gets "Try again" instead of an endless
  // skeleton. The page's own nodes are hidden meanwhile, not removed.
  let failed: { box: HTMLElement; hid: HTMLElement[] } | null = null;
  const clearFailed = () => {
    if (!failed) return;
    failed.box.remove();
    failed.hid.forEach((n) => { n.hidden = false; });
    failed = null;
  };
  const ready = async () => {
    statusEl.textContent = '';
    app.hidden = false;
    clearFailed();
    badges.check(sb, env);
    try {
      await onReady(sb, env);
    } catch (e) {
      console.error('Admin page failed to load:', e);
      const hid = Array.from(app.children).filter((n): n is HTMLElement => n instanceof HTMLElement && !n.hidden);
      hid.forEach((n) => { n.hidden = true; });
      const box = errorState({ message: `Couldn't load this page. ${e instanceof Error ? e.message : String(e)}`, onRetry: () => void ready() });
      app.prepend(box);
      failed = { box, hid };
    }
  };
  const mayLeave = () => !opts.canLeave || opts.canLeave();

  async function start() {
    paintEnv();
    if (demo && import.meta.env.DEV && location.search.includes('demo')) {
      sb = demo();
      loginForm.hidden = true;
      userBox.hidden = refreshBtn.hidden = false;
      paintUser('demo', 'Demo');
      return ready();
    }
    sb = makeClient(env);
    const { data } = await sb.auth.getSession();
    const signedIn = !!data.session;
    if (!signedIn) badges.stop();
    loginForm.hidden = signedIn;
    userBox.hidden = refreshBtn.hidden = !signedIn;
    app.hidden = true;
    statusEl.textContent = '';
    if (data.session) {
      void loadUser(data.session.user);
      ready();
    }
  }

  loginForm.addEventListener('submit', async (e) => {
    e.preventDefault();
    const fd = new FormData(loginForm);
    statusEl.textContent = 'Signing in…';
    const { error } = await sb.auth.signInWithPassword({ email: String(fd.get('email')), password: String(fd.get('password')) });
    if (error) { statusEl.textContent = `Sign-in failed: ${error.message}`; return; }
    start();
  });
  signOutBtn.addEventListener('click', async () => {
    if (!mayLeave()) return;
    await sb.auth.signOut();
    start();
  });
  refreshBtn.addEventListener('click', () => {
    if (!mayLeave()) return;
    refreshBtn.classList.remove('spin'); void refreshBtn.offsetWidth; refreshBtn.classList.add('spin');
    ready();
  });
  // Asked before anything changes: on Cancel the env, the stored env and
  // the PROD / TEST label all stay, and so does the page's client.
  envBtns.forEach((b) => b.addEventListener('click', () => {
    const next = b.dataset.env === 'test' ? 'test' : 'prod';
    if (next === env) return;
    if (!mayLeave()) { paintEnv(); return; }
    env = next;
    saveEnv(env);
    start();
  }));

  start();
}

// PostgREST answers at most 1000 rows per request (Supabase's max_rows), so
// a longer list (every dropzone) would silently stop there: page through it
// in steps of 1000 (same as ARC/utils/fetchAllRows.ts). The query needs a
// unique order, or rows can repeat or go missing between pages.
const PAGE_ROWS = 1000;
export async function fetchAllRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_ROWS) {
    const { data, error } = await page(from, from + PAGE_ROWS - 1);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if (!data || data.length < PAGE_ROWS) return rows;
  }
}

// A database function that isn't there (yet): PostgREST answers PGRST202
// "Could not find the function …". Parts built on a migration that may not
// have run on PROD yet (0211) hide themselves when this is true.
export function isMissingFunction(error: { code?: string; message?: string } | null | undefined, name?: string): boolean {
  if (!error) return false;
  const msg = error.message ?? '';
  return error.code === 'PGRST202' || msg.includes('Could not find the function') || (!!name && msg.includes(name));
}

// ---------- Sidebar badges (Moderation, Support) ----------
// admin_inbox_counts() (0211): counts only, no rows. Loaded after sign-in,
// on Refresh and env switch, every 60 s while the tab is visible, and when a
// page says the inbox changed (inboxChanged() after a decision or reply).
// Hidden at 0, on any error, and for good while the function is missing
// (PROD before 0211) until the next sign-in, Refresh or env switch.
const INBOX_CHANGED = 'arc-admin:inbox-changed';
export const inboxChanged = () => document.dispatchEvent(new Event(INBOX_CHANGED));

type InboxCounts = { moderation?: { total?: unknown }; support?: { total?: unknown } };
const BADGE_IDS = ['moderation', 'support'] as const;

// The last counts per database stay in sessionStorage, so the next page
// paints them before its first frame (inline script in Sidebar.astro) and
// then refreshes them.
const badgeKey = (env: Env) => `arc-admin-badges-${env}`;
function navBadges() {
  let client: SupabaseClient | null = null;
  let clientEnv: Env = 'prod';
  let missing = false;
  let seq = 0;
  const remember = (counts: Partial<Record<typeof BADGE_IDS[number], number>>) => {
    try { sessionStorage.setItem(badgeKey(clientEnv), JSON.stringify(counts)); } catch (e) { console.warn('Sidebar counts not kept for the next page:', e); }
  };
  const remembered = (env: Env): Partial<Record<typeof BADGE_IDS[number], number>> => {
    try {
      const raw: unknown = JSON.parse(sessionStorage.getItem(badgeKey(env)) ?? '{}');
      const o = raw && typeof raw === 'object' ? raw as Record<string, unknown> : {};
      return Object.fromEntries(BADGE_IDS.map((id) => [id, Number(o[id]) || 0]));
    } catch (e) {
      console.warn('Kept sidebar counts unreadable:', e);
      return {};
    }
  };
  const paint = (counts: Partial<Record<typeof BADGE_IDS[number], number>>) => {
    for (const id of BADGE_IDS) {
      const b = document.querySelector<HTMLElement>(`[data-nav-badge="${id}"]`);
      if (!b) continue;
      const n = counts[id] ?? 0;
      b.hidden = !(n > 0);
      b.textContent = n > 0 ? (n > 99 ? '99+' : String(n)) : '';
    }
  };
  const hide = () => { paint({}); remember({}); };
  const total = (v: { total?: unknown } | undefined) => { const n = Number(v?.total); return Number.isFinite(n) ? n : 0; };
  async function refresh() {
    const sb = client;
    if (!sb || missing) return;
    const my = ++seq;
    try {
      const { data, error } = await sb.rpc('admin_inbox_counts');
      if (my !== seq) return;
      if (error) {
        if (isMissingFunction(error, 'admin_inbox_counts')) missing = true;
        else console.warn('Sidebar counts not loaded:', error.message);
        hide();
        return;
      }
      const d = (data ?? null) as InboxCounts | null;
      const counts = { moderation: total(d?.moderation), support: total(d?.support) };
      paint(counts);
      remember(counts);
    } catch (e) {
      // Demo clients without rpc land here too.
      if (my === seq) { console.warn('Sidebar counts not loaded:', e); hide(); }
    }
  }
  setInterval(() => { if (document.visibilityState === 'visible') void refresh(); }, 60000);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void refresh(); });
  document.addEventListener(INBOX_CHANGED, () => { void refresh(); });
  return {
    check(sb: SupabaseClient, env: Env) {
      if (client !== sb) paint(remembered(env)); // another database: its last counts, then fresh ones
      client = sb; clientEnv = env; missing = false; void refresh();
    },
    stop() {
      client = null; seq++; paint({});
      for (const env of Object.keys(ENVS) as Env[]) try { sessionStorage.removeItem(badgeKey(env)); } catch (e) { console.warn('Kept sidebar counts not cleared:', e); }
    },
  };
}

// A failed admin RPC in words: not an admin, functions missing, or the raw message.
export function errorText(message: string): string {
  return message.includes('Not allowed')
    ? 'This account is not an admin. Add it to the admins table (see migration 0087).'
    : message.includes('Could not find the function')
      ? 'The admin functions are missing in this database. Run the admin migrations (0087, 0089) here first.'
      : `Error: ${message}`;
}

// Any image file / blob → something drawable with its pixel size. SVG goes
// through <img> (createImageBitmap can't decode it) at ~1200 px.
async function loadDrawable(file: Blob): Promise<{ img: CanvasImageSource; w: number; h: number }> {
  if (file.type === 'image/svg+xml') {
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      const ratio = (img.naturalWidth || 1) / (img.naturalHeight || 1);
      const w = ratio >= 1 ? 1200 : Math.round(1200 * ratio), h = ratio >= 1 ? Math.round(1200 / ratio) : 1200;
      const c = document.createElement('canvas');
      c.width = w; c.height = h;
      c.getContext('2d')!.drawImage(img, 0, 0, w, h);
      return { img: c, w, h };
    } finally { URL.revokeObjectURL(url); }
  }
  const bmp = await createImageBitmap(file);
  return { img: bmp, w: bmp.width, h: bmp.height };
}

// 400 px is plenty for every place an avatar shows (lists, map pins, the
// place header) and keeps the admin list / the app light. Same in the app
// (ARC/utils/locationPhotos.ts).
export const AVATAR_PX = 400;

// Profile photos are shown round (map pin, place header), so they're always
// stored as a filled square. Photos: centre crop. Logos — transparent
// (PNG/WebP/SVG) or on a plain one-colour background (border all the same
// colour) — get their margins trimmed and are scaled as big as fits inside
// the circle, on white (transparent; Arc dark when the logo itself is almost
// all white, so it doesn't vanish) or on their own background colour.
export async function toAvatar(file: Blob, size = AVATAR_PX): Promise<Blob> {
  const { img, w: W, h: H } = await loadDrawable(file);
  const src = document.createElement('canvas');
  src.width = W; src.height = H;
  const sctx = src.getContext('2d', { willReadFrequently: true })!;
  sctx.drawImage(img, 0, 0);
  const { data } = sctx.getImageData(0, 0, W, H);
  let x0 = W, y0 = H, x1 = -1, y1 = -1, transparent = false, lum = 0, opaque = 0;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = (y * W + x) * 4, a = data[i + 3];
    if (a < 250) transparent = true;
    if (a > 10) {
      if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y;
      if (a > 128) { lum += (0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]) / 255; opaque++; }
    }
  }
  // No transparency: is the border one flat colour? Then it's a logo on a
  // background — trim everything close to that colour.
  let bg = transparent ? (opaque && lum / opaque > 0.85 ? '#292b2c' : '#fff') : '';
  if (!transparent) {
    const edge: number[] = [];
    const step = Math.max(1, Math.floor((W + H) / 400));
    for (let x = 0; x < W; x += step) edge.push(x, (H - 1) * W + x);
    for (let y = 0; y < H; y += step) edge.push(y * W, y * W + W - 1);
    const mean = [0, 1, 2].map((c) => edge.reduce((sum, p) => sum + data[p * 4 + c], 0) / edge.length);
    const near = (i: number) => Math.abs(data[i] - mean[0]) + Math.abs(data[i + 1] - mean[1]) + Math.abs(data[i + 2] - mean[2]) < 40;
    if (edge.filter((p) => near(p * 4)).length / edge.length > 0.97) {
      x0 = W; y0 = H; x1 = -1; y1 = -1;
      for (let y = 0; y < H; y++) for (let x = 0; x < W; x++)
        if (!near((y * W + x) * 4)) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
      if (x1 >= 0) bg = `rgb(${mean.map(Math.round).join(',')})`;
    }
  }
  const out = document.createElement('canvas');
  out.width = out.height = size;
  const ctx = out.getContext('2d')!;
  const logo = !!bg && x1 >= 0;
  ctx.fillStyle = bg || '#fff';
  ctx.fillRect(0, 0, size, size);
  ctx.imageSmoothingQuality = 'high';
  if (logo) {
    const w = x1 - x0 + 1, h = y1 - y0 + 1;
    const scale = (size * 0.9) / Math.hypot(w, h); // box diagonal = 90 % of the circle
    const dw = w * scale, dh = h * scale;
    ctx.drawImage(src, x0, y0, w, h, (size - dw) / 2, (size - dh) / 2, dw, dh);
  } else {
    const side = Math.min(W, H);
    ctx.drawImage(src, (W - side) / 2, (H - side) / 2, side, side, 0, 0, size, size);
  }
  return new Promise((res, rej) => out.toBlob((b) => (b ? res(b) : rej(new Error('Could not read image'))), 'image/jpeg', 0.88));
}

// Shrinks an already-square profile photo to AVATAR_PX (no re-cropping) —
// for photos saved before the 400 px limit. null when it's small already.
export async function shrinkAvatar(blob: Blob): Promise<Blob | null> {
  const bmp = await createImageBitmap(blob);
  if (Math.max(bmp.width, bmp.height) <= AVATAR_PX) return null;
  const scale = AVATAR_PX / Math.max(bmp.width, bmp.height);
  const c = document.createElement('canvas');
  c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
  const ctx = c.getContext('2d')!;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(bmp, 0, 0, c.width, c.height);
  return new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('Could not encode image'))), 'image/jpeg', 0.86));
}
