// Fake data for the local preview of Places, the place editor and Import:
// `npm run dev`, then /admin/places?demo. The pages only pass this to
// initAdmin() when import.meta.env.DEV is true, so it never ships.
import type { SupabaseClient } from '@supabase/supabase-js';
import type { Values } from './places';

type Row = Values;

const dz = (name: string, country: string, extra: Row = {}): Row => ({ name, country, lat: 47 + Math.random(), lng: 8 + Math.random(), facilities: [], stay: [], webcams: [], created_at: '2026-10-01T10:00:00Z', ...extra });
const tunnel = (name: string, location: string, extra: Row = {}): Row => ({ name, location, lat: 47 + Math.random(), lng: 8 + Math.random(), facilities: [], created_at: '2026-10-01T10:00:00Z', ...extra });

const demoRows = (): Record<string, Row[]> => ({
  dropzones: [
    dz('Skydive Hohenems', 'Austria', {
      address: 'Flugplatz 1, 6845 Hohenems, Austria', lat: 47.3847, lng: 9.6997, altitude_ft: 13500, aircraft: '1× Cessna 208', hours: 'Wed–Sun 09:00–sunset · Mon–Tue Closed',
      website: 'skydivehohenems.at', phone: '+43 5576 12345', guest_ticket_price: 32.5, currency: 'EUR', season: '04-01/10-31', icao: 'LOIH',
      facilities: ['Showers', 'WiFi'], stay: ['Camper-friendly'], webcams: ['https://www.foto-webcam.eu/webcam/dornbirn/current/400.jpg'],
      foehn_region: 'north', foehn_region_label: 'Alpennordseite · Rheintal', avatar_path: '/img/landing/map.jpg', former_names: ['Fallschirmclub Hohenems'],
      description: 'Alpine backdrop with views over the **Rhine Valley**.\n\nGood to know:\n- Licensed jumpers only\n- Pay in **cash or TWINT**\n- Bring licence and repack card\n\nBoogie info: www.speckboogie.ch or [our calendar](https://www.skydive.ch/kalender).',
      created_at: '2026-12-08T10:00:00Z',
    }),
    dz('ABALONE Parachutisme', 'France', { address: '380 route de l’Aérodrome, 50290 Bréville-sur-Mer, France', website: 'https://www.parachutisme.pro', phone: '+33 2 33 50 27 89', created_at: '2026-12-09T08:00:00Z' }),
    dz('Abeille Parachutisme', 'France', { website: 'abeille-parachutisme.fr', guest_ticket_price: 30, currency: 'EUR' }),
    dz('Abu Dhabi Skydive', 'United Arab Emirates', { altitude_ft: 13000, website: 'skydiveabudhabi.ae', guest_ticket_price: 250, currency: 'AED', avatar_path: '/img/landing/dz-head.jpg' }),
    dz('Adelaide Skydiving Centre', 'Australia', { aircraft: '1× Cessna 182', website: 'adelaideskydiving.com.au', hours_url: 'https://adelaideskydiving.com.au/calendar' }),
    dz('Aero Club Etruria', 'Italy', { website: 'aeroclubetruria.it' }),
    dz('Skydive Algarve', 'Portugal', { lat: 37.13, lng: -8.62 }),
    dz('Skydive Empuriabrava', 'Spain', { address: 'Sector Aeroclub, 17487 Empuriabrava, Spain', altitude_ft: 15000, aircraft: '2× Twin Otter, 1× Pilatus Porter', hours: '09:00–sunset', website: 'skydiveempuriabrava.com', guest_ticket_price: 28, currency: 'EUR', avatar_path: '/img/landing/dz-day.jpg' }),
    dz('Paracentrum Texel', 'Netherlands', { altitude_ft: 9843, aircraft: '1× Cessna 208', website: 'paracentrumtexel.nl', hours: 'Sat–Sun 09:00–18:00' }),
    dz('Skydive Ticino', 'Switzerland', { address: 'Aeroporto Locarno, 6596 Gordola, Switzerland', altitude_ft: 13000, aircraft: '1× Pilatus Porter', website: 'skydiveticino.ch', guest_ticket_price: 38, currency: 'CHF', foehn_region: 'south' }),
    dz('Skydive Zürich', 'Switzerland', { address: 'Flugplatz, 8484 Hasenstrick, Switzerland', altitude_ft: 13000, website: 'skydivezurich.ch', phone: '+41 44 000 00 00' }),
  ],
  tunnels: [
    tunnel('Windwerk Winterthur', 'Winterthur, Switzerland', { diameter: '4.3 m', height: '17 m', max_speed: '280 km/h', hours: 'Tue–Fri 12:00–21:00 · Sat–Sun 10:00–20:00', currency: 'CHF', price_no_coach_regular: 900, price_no_coach_off: 780, facilities: ['Lockers'], website: 'windwerk.ch', avatar_path: '/img/landing/logtun-head.jpg' }),
    tunnel('Aero Gravity', 'Pero, Italy', { diameter: '5.2 m', website: 'aerogravity.it', price_no_coach_regular: 1100, currency: 'EUR' }),
    tunnel('AEROCOMPLEX SkyFly', 'Krasnoyarsk, Russia', { diameter: '4.5 m' }),
    tunnel('Aerodium', 'Logatec, Slovenia', { website: 'aerodium.si' }),
    tunnel('RealFly', 'Sion, Switzerland', { diameter: '4.3 m', hours: '10:00–21:00', website: 'realfly.ch', price_no_coach_regular: 840, currency: 'CHF', avatar_path: '/img/landing/logtun-body.jpg' }),
  ],
  dz_photos: [{ id: 'p1', dz_name: 'Skydive Hohenems', photo_path: '/img/landing/dz-preview.jpg', status: 'approved' }, { id: 'p2', dz_name: 'Skydive Hohenems', photo_path: '/img/landing/dz-body.jpg', status: 'approved' }],
  tunnel_photos: [{ id: 't1', tunnel_name: 'Windwerk Winterthur', photo_path: '/img/landing/logtun-foot.jpg', status: 'approved' }],
});

// The web search ("discover") finds these for any area.
const demoFound = () => [
  { name: 'Skydive Nordsee', website: 'https://skydive-nordsee.de', town: 'Wangerooge' },
  { name: 'Fallschirmsport Marl', website: 'https://fallschirmsport-marl.de', town: 'Marl' },
  { name: 'Skydive Saar', website: 'https://skydive-saar.de', town: 'Saarlouis' },
  { name: 'Fallschirmsportclub Kassel', website: 'https://fsc-kassel.de', town: 'Kassel' },
  { name: 'Skydive Hohenems', website: 'https://skydivehohenems.at', town: 'Hohenems' },
  { name: 'Skydive Zürich', website: 'https://skydivezurich.ch', town: 'Hasenstrick' },
];

type Filter = (r: Row) => boolean;

export function placesDemoClient(): SupabaseClient {
  const ROWS = demoRows();
  const FOUND = demoFound();
  const query = (table: string) => {
    const filters: Filter[] = [];
    const result = () => ({ data: (ROWS[table] ?? []).filter((r) => filters.every((f) => f(r))), error: null });
    const api = {
      select: () => api,
      order: () => api,
      range: () => api,
      eq: (k: string, v: unknown) => { filters.push((r) => r[k] === v); return api; },
      is: (k: string, v: null) => { filters.push((r) => (r[k] ?? null) === v); return api; },
      not: (k: string, _op: string, v: null) => { filters.push((r) => (r[k] ?? null) !== v); return api; },
      then: (ok: (r: ReturnType<typeof result>) => unknown) => Promise.resolve(result()).then(ok),
    };
    return api;
  };
  const rpc = async (fn: string, args: Record<string, unknown>) => {
    const data = (args.p_data ?? {}) as Row;
    if (fn === 'admin_save_location') return { data: args.p_original_name ?? data.name, error: null };
    if (fn === 'admin_rename_location') return { data: args.p_new, error: null };
    if (fn === 'admin_convert_location') return { data: 'nothing linked to it yet', error: null };
    if (fn === 'admin_place_home_count') return { data: args.p_kind === 'dz' ? 12 : null, error: null };
    return { data: null, error: null };
  };
  const invoke = async (_name: string, opts: { body: Record<string, unknown> }) => {
    const mode = opts.body.mode;
    if (mode === 'discover') return { data: { places: FOUND, searches: 3 }, error: null };
    if (mode === 'logo') return { data: { logos: [] }, error: null };
    if (mode === 'resolve') return { data: { url: 'https://www.google.com/maps/place/@47.38,9.69,15z' }, error: null };
    return {
      data: {
        draft: { name: 'ABALONE Parachutisme', altitude_m: 4000, aircraft: ['1× Cessna 208'], phone: '+33 2 33 50 27 89', hours_per_day: ['', '', '09:00–sunset', '09:00–sunset', '09:00–sunset', '09:00–sunset', '09:00–sunset'], category: 'dropzone' },
        pages: ['/', '/contact'],
      },
      error: null,
    };
  };
  const client = {
    from: query,
    rpc,
    functions: { invoke },
    auth: { getUser: async () => ({ data: { user: { id: 'demo' } } }) },
    storage: { from: () => ({ upload: async () => ({ error: null }) }) },
  };
  return client as unknown as SupabaseClient;
}
