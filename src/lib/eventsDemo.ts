// Fake data for the local preview of Events, the event editor and the
// event import: `npm run dev`, then /admin/events?demo (also
// /admin/events/new?demo, /admin/events/edit?demo&id=e1,
// /admin/events/import?demo). The pages only use this when
// import.meta.env.DEV is true, so it never ships.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Found, Source } from './events';

type Row = Record<string, unknown>;

const ev = (id: string, title: string, event_date: string, end_date: string | null, place: string, dz_name: string | null, category: string | null, extra: Row = {}): Row => ({
  id, title, event_date, end_date, place, dz_name, category, organizer_id: 'demo', organizer_name: 'Arc', description: '', discs: [],
  website: null, visibility: 'public', price: null, min_jumps: null, photo_path: null, photo_fit: null, source: 'admin', source_id: id, ...extra,
});
const going = (n: number) => ({ event_attendees: [{ count: n }] });

// Built on call, not at load: nothing here runs (or ships) unless the preview asks.
const demoEvents = (): Row[] => [
  ev('e1', 'XMAS Boogie', '2026-12-25', '2026-12-31', 'Skydive Spain', 'Skydive Spain', 'boogie', {
    ...going(34), discs: ['Freefly', 'Belly'], price: 'EUR 180', min_jumps: 50, website: 'https://example.com/xmas',
    description: 'Seven days of **sunny jumps** over the new year.\n\n- Load organisers every day\n- Party on the 31st',
  }),
  ev('e2', 'XMAS Boogie Sardegna', '2026-12-27', '2027-01-06', 'Skydive Sardegna', 'Skydive Sardegna', 'boogie', going(21)),
  ev('e3', 'Mini Moving Days Xielo', '2027-01-13', '2027-01-15', 'Xielo Skydive', 'Xielo Skydive', 'skills_camp', { ...going(9), source: 'movingdays', source_id: 'mini-xielo', organizer_name: 'Moving Days' }),
  ev('e4', 'Moving Days Xielo', '2027-01-18', '2027-01-22', 'Xielo Skydive', 'Xielo Skydive', 'skills_camp', { ...going(14), source: 'movingdays', source_id: 'xielo', organizer_name: 'Moving Days', photo_path: '/img/landing/event.jpg' }),
  ev('e5', 'Thailand Experience 2027', '2027-01-19', '2027-01-31', 'Thai Sky Adventures, Pattaya, Thailand', null, 'skills_camp', { ...going(6), source: 'theapes', source_id: 'thai', organizer_name: 'The Apes Freefly' }),
  ev('e6', 'Indoor Swiss Championship 2027', '2027-03-05', '2027-03-06', 'RealFly', null, 'competition', { ...going(28), source: 'swissskydive', source_id: '881', organizer_name: 'Swiss Skydive', photo_path: '/img/landing/events.jpg', photo_fit: 'whole' }),
  ev('e7', 'Evolution Camp', '2027-03-19', '2027-03-21', 'Skydive DeLand', 'Skydive DeLand', 'skills_camp', { ...going(3), source: 'fly4life', source_id: 'evo', organizer_name: 'Team Fly4Life' }),
  ev('e8', 'The Coach Masterclass (Level I and II)', '2027-04-04', '2027-04-10', 'SkyTime Skydiving', 'SkyTime Skydiving', 'course', going(11)),
  ev('e9', 'Belly Sunday', '2027-04-18', null, 'Skydive Zürich', 'Skydive Zürich', null, { ...going(4), source: null, source_id: null, organizer_id: 'someone', organizer_name: 'Lena Keller' }),
  ev('e10', 'Autumn Boogie', '2026-10-03', '2026-10-05', 'Skydive Empuriabrava', 'Skydive Empuriabrava', 'boogie', { ...going(41), photo_path: '/img/landing/dz-day.jpg' }),
  ev('e11', 'Swoop Clinic', '2026-09-12', '2026-09-13', 'Skydive Ticino', 'Skydive Ticino', 'other', going(7)),
];

const place = (name: string, lat: number, lng: number, website: string | null = null): Row => ({ name, lat, lng, website });
const demoRows = (): Record<string, Row[]> => ({
  events: demoEvents(),
  dropzones: [
    place('Skydive Spain', 37.4, -5.9, 'skydivespain.com'), place('Skydive Sardegna', 39.9, 9.4), place('Xielo Skydive', 41.1, 1.2),
    place('Skydive DeLand', 29.07, -81.28, 'skydivedeland.com'), place('Skydive Empuriabrava', 42.25, 3.1, 'skydiveempuriabrava.com'),
    place('SkyTime Skydiving', 40.2, -0.05), place('Skydive Zürich', 47.5, 8.9), place('Skydive Ticino', 46.16, 8.88),
    place('Skydive Hohenems', 47.38, 9.7, 'skydivehohenems.at'),
  ],
  tunnels: [place('RealFly', 46.22, 7.33, 'realfly.ch'), place('Windwerk Winterthur', 47.5, 8.72, 'windwerk.ch')],
  event_import_skips: [{ source: 'swissskydive', source_id: '905' }],
});

type Filter = (r: Row) => boolean;

export function eventsDemoClient(): SupabaseClient {
  const ROWS = demoRows();
  const query = (table: string) => {
    const filters: Filter[] = [];
    const result = () => ({ data: (ROWS[table] ?? []).filter((r) => filters.every((f) => f(r))), error: null });
    const api = {
      select: () => api,
      order: () => api,
      range: () => api,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return api; },
      in: (k: string, vs: unknown[]) => { filters.push((r) => vs.includes(r[k])); return api; },
      match: (m: Row) => { filters.push((r) => Object.entries(m).every(([k, v]) => r[k] === v)); return api; },
      update: () => api,
      insert: async () => ({ error: null }),
      delete: () => api,
      maybeSingle: async () => ({ data: result().data[0] ?? null, error: null }),
      then: (ok: (r: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(ok),
    };
    return api;
  };
  const rpc = async (fn: string) => ({ data: fn === 'admin_import_event' ? 'e1' : null, error: null });
  const invoke = async () => ({
    data: { events: [
      { title: 'HeadUp Camp', start: '2027-03-26', end: '2027-03-28', place: 'Skydive DeLand', description: 'Three days of head-up coaching.', link: 'https://example.com/headup', price: 'USD 450' },
      { title: 'Angle Week Empuria', start: '2027-04-12', end: '2027-04-16', place: 'Skydive Empuriabrava, Spain', description: '', link: null, price: null },
    ] },
    error: null,
  });
  const client = {
    from: query,
    rpc,
    functions: { invoke },
    auth: { getUser: async () => ({ data: { user: { id: 'demo' } } }) },
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
  };
  return client as unknown as SupabaseClient;
}

// No map lookups in the preview: every address is near Zürich.
export const demoGeocoder = async (address: string) => (address.trim() ? { lat: 47.45, lng: 8.6 } : null);

// What the sources "find" in the preview (no calendar or page is read).
export function demoFound(src: Source): Found[] {
  const f = (id: string, title: string, start: string, end: string | null, locName: string, extra: Partial<Found> = {}): Found => ({
    src, id, title, start, end, type: '', locName, locAddress: '', locWebsite: '', description: '', image: null, link: null, price: '', ...extra,
  });
  if (src.kind === 'elfsight') return [
    f('901', 'Indoor Swiss Championship 2027', '2027-03-05', '2027-03-06', 'RealFly', { type: 'Competition', locWebsite: 'https://realfly.ch' }),
    f('902', 'Swiss Skydive general meeting', '2027-03-20', null, 'Bern', { type: 'Association' }),
    f('903', 'Speck Boogie', '2027-07-08', '2027-07-11', 'Skydive Hohenems', { type: 'Boogie', image: '/img/landing/event.jpg', locWebsite: 'https://skydivehohenems.at' }),
    f('904', 'Tunnel Days Winterthur', '2027-05-02', '2027-05-03', 'Windwerk', { type: 'Camp', locAddress: 'Industriestrasse 1, 8404 Winterthur' }),
    f('905', 'Canopy course Locarno', '2027-06-14', '2027-06-15', 'Locarno', { type: 'Course' }),
  ];
  if (src.id === 'fly4life') return [
    f('evolution-camp-2027-03-19', 'Evolution Camp', '2027-03-19', '2027-03-21', 'Skydive DeLand'),
    f('headup-camp-2027-03-26', 'HeadUp Camp', '2027-03-26', '2027-03-28', 'Skydive DeLand', { price: 'USD 450' }),
    f('freefly-week-sardinia-2027-06-08', 'Freefly Week Sardinia', '2027-06-08', '2027-06-14', 'Sardinia, Italy'),
  ];
  if (src.id === 'movingdays') return [f('spring-boogie-2027-05-22', 'Spring Boogie', '2027-05-22', '2027-05-25', 'Skydive Spain', { image: '/img/landing/dz-day.jpg' })];
  return [];
}

