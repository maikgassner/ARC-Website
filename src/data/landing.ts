// Sample content for the landing page's app cards (src/components/site/app/).
// Static, shown as an example of what Arc displays. Numbers follow the
// reference design (ARC TEST demo account style: 2026 season, Skydive Hohenems).
// Not user data: nothing here is loaded from a database.

/** Swiss number format as in the app (utils/logbook nf): 1'284. */
export const nf = (n: number) => Math.round(n).toLocaleString('en-US').replace(/,/g, "'");

// ---------- Statistics (app/statistics.tsx) ----------

export const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export const MONTHS_LONG = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** Jumps per month, 2026 so far (cur) and 2025 (prev). */
export const STATS_BARS: { cur: number; prev: number }[] = [
  { cur: 0, prev: 14 }, { cur: 4, prev: 15 }, { cur: 5, prev: 17 }, { cur: 17, prev: 11 },
  { cur: 12, prev: 20 }, { cur: 20, prev: 20 }, { cur: 30, prev: 7 }, { cur: 4, prev: 20 },
  { cur: 9, prev: 4 }, { cur: 8, prev: 46 }, { cur: 4, prev: 6 }, { cur: 0, prev: 0 },
];
export const STATS_YEAR = 2026;

export type StatTile = { label: string; value: string; unit?: string; sub?: string };
export const STATS_TILES: StatTile[] = [
  { label: 'Total freefall', value: '1 h 35 min' },
  { label: 'Avg freefall', value: '51', unit: 's' },
  { label: 'Avg exit', value: "3'810", unit: 'm', sub: "Highest 4'300 m" },
  { label: 'Avg deployment', value: '945', unit: 'm', sub: 'From 6 jumps' },
  { label: 'Dropzones visited', value: '7', unit: 'DZs', sub: 'Most at Hohenems' },
  { label: 'Jump days', value: '39', unit: 'days', sub: 'Best streak 4 days' },
];

export type Highlight = { icon: 'trophy' | 'timer' | 'calendar-check'; label: string; meta: string; value: string };
export const STATS_HIGHLIGHTS: Highlight[] = [
  { icon: 'trophy', label: 'Best month', meta: 'Jul 2026', value: '30 jumps' },
  { icon: 'timer', label: 'Longest freefall', meta: 'No. 939 · Angle', value: '71 s' },
  { icon: 'calendar-check', label: 'Busiest day', meta: '16 Jul 2026', value: '7 jumps' },
];

/** Dropzones card: top five of seven, logo file in src/assets/site/logos/. */
export const STATS_DZS: { name: string; logo: string; jumps: number }[] = [
  { name: 'Skydive Hohenems', logo: 'skydive-hohenems', jumps: 56 },
  { name: 'Skydive Luzern', logo: 'skydive-luzern', jumps: 22 },
  { name: 'DROPZONE 47', logo: 'dropzone-47', jumps: 16 },
  { name: 'Para Centro Locarno', logo: 'para-centro-locarno', jumps: 11 },
  { name: 'Caraibe Parachutisme', logo: 'caraibe-parachutisme', jumps: 5 },
];
export const STATS_DZ_COUNT = 7;
export const STATS_DZ_TOTAL = 113;

// ---------- Skill match (components/SkillRadarChart.tsx) ----------

export const SKILL_MATCH = {
  title: 'Bodyfly Sky',
  badge: '62% match',
  theirName: 'Daniel',
  labels: ['RW/Sequential', 'Head-Up', 'Head-Down', 'Transitions', 'Angle Flying', 'Dynamic/Movement'],
  mine: [29, 50, 39, 50, 79, 54],
  theirs: [48, 61, 61, 75, 68, 26],
  slides: 5,
};

// ---------- Weather (app/(tabs)/map.tsx, CloudProfile, FoehnChart) ----------

/** Air profile, today at Skydive Hohenems. Wind in km/h, direction it comes from. */
export const AIR_HOURS = ['09', '11', '13', '16', '18', '20'];
type Cell = [temp: number, from: string, kmh: number];
export const AIR_ROWS: { label: string; cells: Cell[] }[] = [
  { label: "5'578 m", cells: [[-19, 'E', 37], [-19, 'NE', 33], [-19, 'E', 19], [-18, 'NE', 13], [-18, 'NE', 13], [-18, 'NE', 13]] },
  { label: "4'206 m", cells: [[-10, 'SE', 30], [-9, 'SE', 22], [-9, 'SE', 17], [-9, 'SE', 11], [-9, 'SE', 7], [-8, 'SE', 7]] },
  { label: "3'018 m", cells: [[-4, 'SE', 11], [-3, 'S', 11], [-3, 'S', 11], [-2, 'S', 11], [-2, 'S', 15], [-2, 'SW', 13]] },
  { label: "1'463 m", cells: [[1, 'S', 7], [2, 'SE', 7], [3, 'S', 7], [3, 'SW', 7], [3, 'SW', 9], [4, 'SW', 9]] },
  { label: '762 m', cells: [[0, 'SE', 4], [1, 'SE', 2], [2, 'N', 4], [2, 'N', 2], [1, 'SW', 4], [1, 'S', 4]] },
  { label: 'Ground', cells: [[0, 'S', 6], [5, 'SW', 2], [6, 'NW', 6], [2, 'Calm', 0], [0, 'S', 7], [0, 'SE', 7]] },
];

/** Clouds: one column per hour, freezing level and cloud layers in m above ground. */
export const CLOUD_COLUMNS: { hour: number; freezing: number; layers: { m: number; cover: number }[] }[] = [
  { hour: 7, freezing: 120, layers: [{ m: 1100, cover: 14 }] },
  { hour: 8, freezing: 10, layers: [] },
  { hour: 9, freezing: 40, layers: [] },
  { hour: 10, freezing: 650, layers: [] },
  { hour: 11, freezing: 2180, layers: [] },
  { hour: 12, freezing: 2220, layers: [] },
  { hour: 13, freezing: 2240, layers: [] },
  { hour: 14, freezing: 2260, layers: [] },
  { hour: 15, freezing: 2280, layers: [] },
  { hour: 16, freezing: 2290, layers: [] },
  { hour: 17, freezing: 1800, layers: [] },
  { hour: 18, freezing: 100, layers: [] },
  { hour: 19, freezing: 40, layers: [] },
  { hour: 20, freezing: 0, layers: [] },
];
export const CLOUD_EXIT_M = 4000;
export const CLOUD_NOW_HOUR = 12.05;

/** Föhn: south minus north pressure difference, hourly from Monday 13:00 to Friday 23:00. */
const FOEHN_KEYS: [hour: number, hPa: number][] = [
  [0, 0.4], [4, 1.4], [8, 1.0], [12, 1.9], [19, 2.6], [23, 2.3], [30, 1.9], [35, 0.7],
  [40, 0.1], [44, -0.4], [48, -0.2], [52, -1.2], [56, -1.0], [60, -0.7], [62, -1.9],
  [66, -2.2], [72, -2.8], [80, -3.2], [84, -2.4], [88, -1.6], [92, -1.9], [98, -2.4],
  [101, -4.4], [104, -4.0], [106, -3.8],
];
const wiggle = (i: number) => Math.sin(i * 1.7) * 0.18 + Math.sin(i * 0.53) * 0.12;
export const FOEHN_START = { day: 0, hour: 13 }; // Monday 13:00
export const FOEHN_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'];
export const FOEHN_SERIES: number[] = Array.from({ length: 107 }, (_, i) => {
  const k = FOEHN_KEYS.findIndex(([h]) => h >= i);
  if (k <= 0) return FOEHN_KEYS[0][1];
  const [h0, v0] = FOEHN_KEYS[k - 1];
  const [h1, v1] = FOEHN_KEYS[k];
  return v0 + ((v1 - v0) * (i - h0)) / (h1 - h0) + wiggle(i);
});
export const FOEHN_NOW_INDEX = 23; // Tuesday 12:00
export const FOEHN_NOW_HPA = '+2.3 hPa';
export const FOEHN_PAIR = 'Lugano–Rheintal';

// ---------- Community (app/(tabs)/index.tsx PostCard) ----------

// `photo` and `avatar` pick the image in PostCard. Without an avatar photo
// the app shows initials on an AvatarPalette colour (components/Avatar.tsx).
export type FeedPost = {
  author: string;
  when: string;
  body: string;
  comments: number;
  photo: 'heli' | 'freefly';
  avatar?: 'michael';
  init?: string;
  color?: string;
};

export const POST: FeedPost = {
  author: 'Michael Gassner',
  when: '5 weeks ago · Edited',
  body: 'We just did our yearly home town heli jump! what a great start into the day! 😎🚁',
  comments: 2,
  photo: 'heli',
  avatar: 'michael',
};

// The Home feed scrolled to "Friends" (Posts column): the heli jump first.
export const FEED_POSTS: FeedPost[] = [
  POST,
  {
    author: 'Jana Meier',
    when: '2 days ago',
    body: 'Head down 4-way on a bluebird day. All the points, finally! 🙌',
    comments: 4,
    photo: 'freefly',
    init: 'JM',
    color: '#8A4FA0',
  },
];

// ---------- Community: Home and Events phone mocks ----------
// Sample content for the Home screen (app/(tabs)/index.tsx) and the Events
// list (app/events.tsx). Real events from the Events list, not live data.

export const HOME_GREETING = 'Hi, Michael';
export const HOME_UPCOMING_COUNT = 13;

export type HomeEvent = { title: string; place: string; meta: string; badge?: { day: string; month: string } };
// EventCard: "Skydive Spain · Bollullos de la Mitación", "7 days · 200 €".
export const HOME_EVENTS: HomeEvent[] = [
  { title: 'XMAS Boogie', place: 'Skydive Spain · Bollullos de la Mitación', meta: '7 days · 200 €', badge: { day: '25–31', month: 'DEC' } },
  { title: 'XMAS Boogie', place: 'Skydive Sardegna · Serdiana', meta: '11 days', badge: { day: '27–6', month: 'DEC–JAN' } },
];

// "Jumpers you may know": suggestionReasonText() in ARC utils/friends.ts.
export type Suggestion = { name: string; init: string; color: string; reason: string };
export const HOME_SUGGESTIONS: Suggestion[] = [
  { name: 'Lea Brunner', init: 'LB', color: '#2B6F8A', reason: '3 mutual friends' },
  { name: 'Nico Ammann', init: 'NA', color: '#2F7D5B', reason: 'Also jumps at Skydive Hohenems' },
];

// Events list chips (app/events.tsx FILTERS), "All" picked.
export const EVENT_CHIPS = ['All', 'Friends going', 'Boogies', 'Near me', 'Camps', 'Tunnel camps', 'Courses', 'Past'];

export type ListEvent = { thumb: string; date: string; title: string; sub: string };
// EventListRow: date line in caps ("25–31 DEC · 7 DAYS"), title, "place, town · price".
export const EVENT_GROUPS: { title: string; items: ListEvent[] }[] = [
  { title: 'December 2026', items: [
    { thumb: 'spain', date: '25–31 Dec · 7 days', title: 'XMAS Boogie', sub: 'Skydive Spain, Bollullos de la Mitación · 200 €' },
    { thumb: 'sardegna', date: '27 Dec – 6 Jan · 11 days', title: 'XMAS Boogie', sub: 'Skydive Sardegna, Serdiana' },
  ] },
  { title: 'January 2027', items: [
    { thumb: 'mini-moving-days', date: '13–15 Jan · 3 days', title: 'Mini Moving Days Xielo', sub: 'Xielo Skydive, Ricaurte · $540' },
    { thumb: 'moving-days', date: '18–22 Jan · 5 days', title: 'Moving Days Xielo', sub: 'Xielo Skydive, Ricaurte · $820' },
    { thumb: 'thailand', date: '19–31 Jan · 13 days', title: 'Thailand Experience 2027', sub: 'Thai Sky Adventures, Bang Phra · 400€' },
  ] },
  { title: 'March 2027', items: [
    { thumb: 'indoor-swiss', date: '5–6 Mar · 2 days', title: 'Indoor Swiss Championship 2027', sub: 'RealFly, Sion' },
  ] },
];
