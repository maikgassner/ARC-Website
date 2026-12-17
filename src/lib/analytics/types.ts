// Shapes of the analytics RPCs (ARC migrations 0160, 0101, 0121, 0158, 0211).

// ── RPC shapes (ARC migrations 0160, 0101, 0121, 0158) ──────────────
export type Num = number | null;
export type Totals = { users: number; sessions: number; median_session_s: Num; p90_session_s: Num; sessions_per_user: Num; screens_per_session: Num; new_users: number };
export type PrevTotals = { users: number; sessions: number; median_session_s: Num; sessions_per_user: Num; new_users: number };
export type Day = { day: string; dau: number; wau: number; sessions: number; new_users: number; new_people: number; returning_people: number };
export type Cohort = { cohort: string; n: number; e1: number; d1: number; e7: number; d7: number; e14: number; d14: number; e30: number; d30: number };
export type Overview = {
  totals: Totals; previous: PrevTotals; daily: Day[]; mau: number; session_hist: Record<string, number>; retention: Cohort[];
  markers: { at: string; label: string | null; kind: string | null; note: string | null }[];
  notes: { id: string; at: string; text: string; kind: string | null }[];
  versions: string[];
};
export type Ttv = { signups: number; chart_n: number; log_n: number; friend_n: number; chart_median_min: Num; log_median_h: Num; log_p90_h: Num };
export type Onboarding = {
  started: number | null; completed: number | null;
  steps: { step: string; people: number; median_s: Num; p90_s: Num }[];
  left: { step: string | null; to: string | null; people: number }[];
  skips: { el: string; people: number }[];
  ttv: Ttv | null; ttv_hist: Record<string, number>;
  groups: { grp: string; n: number; e7: number; d7: number; e30: number; d30: number }[];
};
export type Flows = {
  summary: { flow: string; started: number; completed: number; left_: number; median_s: Num; p90_s: Num; people: number }[];
  steps: { step: string; reached: number; median_s: Num; p90_s: Num; left: number }[];
  exits: Record<string, number>;
  resumed: { left_total: number; resumed: number; median_gap_h: Num } | null;
  links: { from_step: string; to_step: string; times: number }[];
  instances: number;
};
export type ScreenRow = { screen: string; views: number; users: number; median_s: Num; p90_s: Num; exit_pct: Num; back_fast_pct: Num; load_p90_ms: Num; errors: number; crashes: number; rage: number };
export type Screens = { screens: ScreenRow[]; ui: { el: string; times: number; users: number }[] };
export type PartKey = 'drop' | 'errors' | 'rage' | 'back' | 'hesitate' | 'slow' | 'load';
export type Friction = {
  screens: { screen: string; views: number; score: number; parts: Record<PartKey, number>; reliable: boolean; errors: number; rage: number; hesitations: number }[];
  fields: { field: string | null; flow: string | null; errors: number; people: number }[];
  forms: { flow: string | null; last_field: string | null; times: number }[];
  errors: { screen: string | null; title: string | null; times: number }[];
  requests: { op: string | null; code: string | null; times: number }[];
  crashes: { screen: string | null; name: string | null; times: number }[];
  hesitations: { flow: string | null; step: string | null; times: number }[];
  slow_load: { exit_pct_slow: Num; n_slow: number; exit_pct_fast: Num; n_fast: number } | null;
};
export type Release = { release: string; version: string | null; update_id: string | null; first_seen: string | null; sessions: number; median_session_s: Num; errors_per_session: Num; crash_sessions: number; flow_completion_pct: Num };
export type SessionRow = { session_id: string; who: string; started: string; ms: Num; events: number; friction: number; version: string | null; platform: string | null };
export type SessionEvent = { at: string; name: string; screen: string | null; ms: Num; props: Record<string, unknown> | null };
export type NoteRow = { id: string; at: string; text: string };
export type Month = {
  month: string; new_users: number; active_users: number; jumps: number; jumps_log: number; jumps_backfill: number; jumps_import: number;
  jumpers_logging: number; tunnel_sessions: number; messages: number; chatters: number; sign_requests: number; jumps_signed: number;
  friendships: number; posts: number; reviews: number;
};
export type Report = {
  totals: Record<string, number>; monthly: Month[];
  countries: { month: string; code: string | null; dz_country: string | null; users: number }[];
  setup: Record<string, number>; top_dzs: { dz: string; jumps: number; jumpers: number }[];
};
export type Ux = {
  totals: Record<string, number | null>;
  actions: { name: string; times: number; users: number }[];
  paywall: { viewed: number; selected: number; tapped: number; purchased: number; sources: Record<string, number>; plans: Record<string, number> };
};
// admin_an_usage (0211): time per day, weekday × hour, actions against the
// period before, jumps from the jumps table by source.
export type UsageTime = { median_min: Num; mean_min: Num; user_days: number };
export type JumpsBySource = Record<string, { jumps: number; people: number }>;
export type Usage = {
  time_per_day: UsageTime; time_per_day_prev: UsageTime;
  heatmap: { dow: number; hour: number; sessions: number }[];
  actions: { name: string; times: number; users: number; prev_times: number; prev_users: number }[];
  jumps: { current: JumpsBySource; previous: JumpsBySource; filtered: boolean };
};
export type FlowReport = {
  skill: {
    contexts: { context: string; started: number; users: number; finished: number; median_min: Num; finish_later: number }[];
    left_at: { at: string; context: string; times: number }[];
    groups: { grp: string; opened: number; resumed: number; done: number; median_min: Num }[];
    reassess_per_person: { n: number; people: number }[];
  };
  import: {
    kinds: { kind: string; imports: number; users: number; median_min: Num; avg_reviewed: Num; saved: number; auto: number; quick: number; decisions: number; dropped: number; done: number; to_draft: number; discarded: number; left_open: number }[];
    pages: { reads: number; pages: number; failed: number; turned: number; rows: number; reread: number; median_s_per_page: Num };
    misc: { photos_camera: number; photos_album: number; drafts_opened: number; drafts_joined: number; imports_per_session: Num };
  };
};
// admin_an_profiles (0228): profile completeness and skill radar updates.
// Aggregates only. Bots and the Arc team left out.
export type ProfileField = 'photo' | 'licence' | 'home_dz' | 'disciplines' | 'radar' | 'jumps' | 'rig' | 'repack' | 'insurance' | 'documents';
export type Profiles = {
  people: number; avg_pct: Num; complete: number; radar: number;
  buckets: Record<'0' | '25' | '50' | '75' | '100', number>;
  fields: { field: ProfileField; filled: number; applies: number }[];
  reassess: { current: number; previous: number; people: number; median_gap_days: Num; gaps: number };
  weeks: { week: string; reassessments: number }[];
  radars_per_person: { first_only: number; once: number; twice: number; three_plus: number };
  out_of_date: number;
  groups: { grp: 'under_50' | '50_99' | '100'; people: number; active_30d: number; jumps_avg: Num; reassessed: number }[];
};
