# Admin UI design system

The admin pages (`/admin/*`) share one look, taken from the "Arc 2.0" admin
template and the app's tokens. This file says what exists and when to use it.

- Tokens: `src/styles/admin-tokens.css` (mirrors `ARC/constants/tokens.ts`, synced 2026-12-09)
- Component styles: `src/styles/admin-ui.css` (all classes start with `a-`)
- Shell: `src/layouts/AdminShell.astro` with `src/components/admin/Sidebar.astro` and `PageHeader.astro`
- Builders for content rendered in the browser: `src/lib/adminUi.ts` (built on `el()` from `src/lib/admin.ts`)

Both stylesheets are loaded only by `AdminShell`, and the tokens are scoped to
`html.arc-admin`. Public pages keep `src/styles/global.css`, which uses some of
the same names with other values (for example `--fg-2`).

## Tokens

| Group | Names | Notes |
|---|---|---|
| Surfaces | `--bg`, `--surface`, `--surface2` | Page grey, white cards, field tile fill |
| Text | `--fg`, `--fg2`, `--fg3` | Main, secondary (nav, icons), meta and labels |
| Lines | `--border`, `--hairline` | Input rings, row dividers |
| Coral | `--action`, `--accentText`, `--brand`, `--coral50`, `--coral200`, `--coral600`, `--coral800` | `--action` for filled buttons, links, badges. `--brand` only for bars and tints, never text |
| Neutral ramp | `--ink100` to `--ink900` | `--ink100` = secondary button, segment track, chips, skeleton |
| Status | `--amber50` / `--amber500` / `--warnFg`, `--dangerBg` / `--dangerFg`, `--successFill`, `--green*` | Banner, flagged tiles, errors |
| Avatars | `--avatar1` to `--avatar8` | White initials on top, picked from the id |
| Shadow | `--shadow-sm`, `--shadow-card`, `--shadow-md`, `--shadow-lg` | Card shadow is barely there |
| Spacing | `--s1` 4, `--s2` 8, `--s3` 12, `--s4` 16, `--s5` 20, `--s6` 24, `--s8` 32, `--s10` 40, `--s12` 48, `--s16` 64 | |
| Radius | `--radius-xs` 8, `--radius-sm` 12, `--radius-md` 16, `--radius-lg` 20, `--radius-pill` | Tiles 12, buttons and banners 16, cards 20 |
| Type | `--text-page-title`, `--text-card-title`, `--text-tile-label`, `--text-tile-value`, `--text-stat`, `--text-chip`, `--text-body`, `--text-list-title`, `--text-list-sub`, `--text-helper`, `--text-link`, `--text-button`, `--text-group-label` | Use with `font:`. Labels are uppercase with letter spacing |

The old names (`--fg-2`, `--fg-3`, `--ink-100`, `--accent-text`, `--no`, `--ok`,
`--amber`, `--shadow`, `--font` and others) are aliases at the bottom of the
tokens file. Pages still use them. Remove each alias once no page needs it.

Charts (`src/lib/charts.ts`, styles in `admin-ui.css` under "Charts") take
their colours from the `--chart*` tokens: `--chartSingle` for one series
(bars, funnels, histograms), `--chartFocus1` to `--chartFocus4` for up to four
series (coral, ink, slate, mist), `--chartSeries1` to `--chartSeries8` in
fixed order when there are more (friction parts), `--chartSeq1` to
`--chartSeq6` for amounts (retention heatmap, `--chartSeq3` skipped for cells
with text because neither dark nor white text reaches 4.5:1 on it; the
weekday × hour `weekHeatmap()` has no text in its cells and uses all six,
with `weekScale()` for "Fewer … More" and `weekPeak()` for the busiest two
hours),
`--chartNone` for none / too few, `--chartGrid` for grid lines. Text in a
chart is always in text colours. Pass the drawing `width` close to the card's
real width so axis text stays about 11 px.

## Shell

`<AdminShell title sub active>` gives every page:

- **Sidebar** (240 px): Arc logo, PROD / TEST switch with a note under it
  ("Live data. Changes reach every user." / "Test data. Safe to try things."),
  sections Inbox (Moderation, Support), Content (Places, Facts, Events),
  Insights (Analytics), System (Storage), the signed-in admin and Sign out.
  Active item: coral50 fill, coral text. Inbox items have a count badge
  (`data-nav-badge`): Moderation = `moderation.total`, Support =
  `support.total` from `admin_inbox_counts()` (0211, counts only). `initAdmin()`
  loads it after sign-in, on Refresh and env switch, every 60 s while the tab
  is visible, and when a page calls `inboxChanged()` from `admin.ts` (after a
  moderation decision, a support status change, a reply, or opening a
  conversation with new messages). Hidden at 0, on any error, and while the
  function is missing (PROD before 0211). More than 99 shows "99+". The last
  counts per database stay in sessionStorage and an inline script in
  `Sidebar.astro` paints them before the first frame (like the PROD / TEST
  label), then they refresh. Sign out clears them.
- Pages without their own item light up their parent: Import and the place
  editor under Places, the event editor and Import events under Events.
  `/admin/reports` only forwards to `/admin/analytics#content` (stage 8).
- **Page header** with title, sub line and the Refresh button.
- Login card, status line, lightbox, toast. `initAdmin()` wires all of it.
- Under 900 px: a top bar (menu button, "Arc ADMIN", PROD / TEST tag) and the
  sidebar opens as a drawer (scrim, Escape and links close it). No horizontal
  scroll at 390 px.

## Components

All builders take text as plain strings and nodes as DOM nodes. None of them
accepts HTML.

| Builder | What | States | When |
|---|---|---|---|
| `pageHeader({ title, sub, back, lead, actions })` | Back link, title, sub line, actions right | with or without back / lead avatar | Pages that build their header in the browser (edit views). The shell renders the static one |
| `card({ title, sub, aside, flush }, ...kids)` | White card, radius 20 | `flush` = no padding (tables, lists) | Every group of content |
| `statTile({ label, value, unit, note, active, onSelect, tone, meter, delta, info })` | Uppercase label, big number (small grey `unit` after it), note, optional thin bar against a limit. `delta` = change against an earlier period ("↑ +86 new in this period", arrow and text in ink, never red / green). `info` = (i) with how it is counted | static, selectable, active (coral ring), tone `coral` (something to act on), tone `warn` (amber, close to a limit) | Top row of a page. With `onSelect` it filters the list below. Only show a delta when the data has both periods |
| `asyncTile({ label, info }, load)` | A stat tile that loads its own number | bone, tile, or "Could not load" with Try again | Dashboard KPI rows where tiles come from different queries |
| `asyncCard({ title, sub, wide, aside, minHeight, keep }, load)` | A card that loads its own content. `load()` returns `{ body, sub?, aside? }`. `minHeight` (px) for the bones (charts ~220). `keep`: a key, and a rebuilt card with the same key shows the last content dimmed until the new one is in (Analytics: tab, period, filters, title) | bones, stale (dimmed), content, inline error with "Try again", hidden when `load()` throws `NotAvailable` | Dashboards: one slow or failing query never blanks the other cards |
| `inlineEmpty(title, text)`, `inlineError({ message, onRetry })`, `inlineLoading(rows)` | The three states, small, inside a card | | Card bodies |
| `infoDot(text)` | Small (i), the text as tooltip and for screen readers | focus ring | How a number is counted |
| `sampleBadge(n, unit, min)` | "n = 86 people" pill, amber "small sample" below `min` (default 20) | | Next to a card title on anything that rests on a count |
| `tabs({ label, options, value, onChange })` | Underlined tabs, arrow keys move | selected: bold, coral underline | Views of one page (Analytics) |
| `tileRow(...)` | Responsive grid of tiles | | |
| `segmented({ label, options, value, onChange })` | Grey track, white thumb | | 2 to 4 exclusive views (All / Dropzones / Tunnels) |
| `pillSelect({ label, options, value, onChange })` | "Country: All" pill on a native select | focus ring | Filters with many values |
| `searchField({ label, placeholder, onInput })` | Round search field | focus ring | First item of a filter row |
| `filterRow(...)` | Wrapping row for search, segments, pills | | |
| `togglePill({ label, pressed, onChange })` | Grey pill, coral when pressed (`aria-pressed`) | focus ring | Yes / no filters ("Show skipped") and picking values (event type, disciplines) |
| `optionTiles({ label, options, value, onChange })` | Big radio tiles with title and sub line, picked one coral tint + ring | focus ring | Picking one of a few sources or modes (Import events: where from) |
| `chip({ label, kind, onClick, onRemove })`, `chips(...)` | rest (grey), selected (coral, x), suggest (coral tint, "+") | | Picked values and suggestions (aircraft) |
| `button({ label, kind, plus, href, onClick, disabled, small, title })` | primary (coral fill), secondary (grey fill), ghost (coral text), danger (coral text) | disabled, `small` (inside table rows) | One primary per view. Danger only for delete / decline and always with a confirm |
| `externalLink(label, url)` | Link to another site | non-http(s) shows as plain text | Any URL from data |
| `mediaCard({ href, label, dim }, media, ...body)`, `mediaGrid(...)` | Card with a picture on top, text under it. `href`: the whole card is a link | hover, `dim` (past, skipped, done) | Things with a picture (events) |
| `mediaCover({ picture, tint, topLeft, bottomLeft, tall })` | The picture area, or a tinted placeholder with an image icon (tints coral, slate, amber, green, ink) | | Top of a media card |
| `mediaTag(text)`, `dateChip({ month, day, tinted })` | White pill on a picture ("By Arc"). "DEC / 25" calendar chip (white on a picture, `tinted` coral50 in a table) | | Event cards and rows |
| `badge(text, tone)` | Neutral pill, tones neutral / coral / slate | | Kind of thing ("Dropzone", "Tunnel", "By Arc"). Not for status |
| `progressBar({ value, max, label, showCount, tone })` | Thin coral bar with "4/8" | tone `warn` (amber) | Completeness, use against a limit |
| `meter({ label, sub, amount, value, max, tone })` | Grey tile: label and amount on top, note, bar | tone `warn` | A share of a whole (storage per bucket) |
| `avatar({ id, name, size })` | Initials on `--avatarN` | | People and places without a photo |
| `fieldTile({ label, control, value, flagged, hint, error })`, `fieldGrid(...)` (`value` may be a node, e.g. a mail link) | Uppercase label above the value, grey tile | focus (coral ring), flagged (amber, "check this"), error (coral ring + line), read-only | Every form field and read-only value |
| `dataTable({ columns, rows, footer, empty })` | Header row in uppercase, rows as links or buttons with a chevron | hover, empty | Lists of things you open (places, events). Under 700 px rows stack |
| `banner({ title, text, action })` | Amber warning box with icon | | Something needs a check before it reaches users |
| `saveBar({ start, status, actions })` | Sticky footer | | Edit pages: Delete left, "3 unsaved changes", Cancel, Save. Under 700 px the place editor keeps it in one row (Cancel hidden, the back link leaves) |
| `inboxLayout(list, detail)`, `inboxList(...)`, `inboxItem({ lead, title, meta, sub, tag, active, onClick })` | List left, detail right. `tag` = small grey pill under the sub line ("Bug · Map", "2 new"). A photo as `lead`: `img.a-inbox-lead` | active item (coral50) | Moderation, Support. Under 900 px the detail sits below the list; scroll it into view on pick |
| `detailPane({ kicker, title, sub, aside }, ...kids)` | The inbox's right side: uppercase kicker, title, sub line, a link or button on the right | | One detail per inbox |
| `decisionBar({ start, actions, note, keys })` | Hairline, danger left, the rest right, a small line under it. `keys` ("Keys: J next") is hidden under 900 px and on touch screens | | Bottom of a detail: Decline / Approve, Keep / Delete |
| `compareTable({ headers, rows })` | Field / Now / Suggested, now grey, suggested coral50 | under 700 px the label goes above the two values | Edit suggestions |
| `noteBox({ label, text, quote })` | Grey box with an uppercase label, line breaks kept | `quote`: left rule (a reported post) | Anything a person wrote. Plain text only |
| `thumb({ src, alt, onOpen, size })`, `thumbs(...)` | Image button that opens the lightbox | size in px or `'wide'` | Photos to review, screenshots |
| `bubble({ text, meta, mine })` in a `.a-thread` box | Chat message, ours right in coral | | Support conversations |
| `checkbox({ label, checked, onChange })` | Coral checkbox with a label | | "Mark as done after sending" |
| `toggleSwitch({ label, checked, onChange })` | Coral on / off switch with a label | focus ring, reduced motion | A setting that shows or hides more fields ("Also show fixed opening hours in the app") |
| `fileButton({ label, kind, small, multiple, accept, onFiles, dropTarget })` | Button that opens the file picker. Files can also be dropped on it or on `dropTarget` | drag over: coral tint | Uploads (profile photo, gallery). Images only by default |
| `stepper(steps)` | Row of steps with a number, `done` (green tick), `active` (coral ring), `todo` | | Flows in steps (Import: region, candidates, add) |
| `checkList(items)` | Ticked list, open items bold with an optional action ("Add") | | An edit page's Checklist card |
| `alertLine(text)` | Coral-tint line with role alert, hidden while empty | | A failed action where it happened (the list stays) |
| `emptyState({ title, text, action })` | | | A list with nothing in it. Say why and what next |
| `loadingState(rows)` | Grey bones | reduced motion: no pulse | While loading. Never an endless skeleton |
| `errorState({ message, onRetry })` | Coral tint, "Try again" | | A load failed. Never show an empty list instead |
| `toast(msg)` (in `admin.ts`) | Dark pill at the bottom | | Short confirmation after an action |

Formatting: `formatNumber(1284)` gives `1'284`. `formatPercent(48)` gives
`48 %` (a space before the sign, everywhere in the admin; charts use the same
via `nf()` in `charts.ts`). `formatBytes(n)` gives
`212 MB` / `1.4 GB` (binary units, `MB` and `GB` constants exported).
`timeAgo(iso)` gives "Just now", "35 min ago", "5 h ago", "Yesterday",
"3 days ago", then a date.

Shell props: `back={{ href, label }}` puts a back link above the title
(Import). `header={false}` hides the static header for pages that build their
own with `pageHeader()` (the place editor). Slot `actions` adds buttons next
to Refresh ("Bulk add", "Add place"). Give them `hidden` and show them in the
page's `initAdmin()` callback.

Helpers: `setPageSub(text)` replaces the shell's sub line under the title
(PageHeader marks it `data-page-sub`), so pages can put real numbers there
("12 waiting for you · oldest from 2 days ago"). `onShortcut(handler)` wires
single-key shortcuts (J / K / A / D) that never fire while typing in a field,
with a modifier key, or while a dialog is open. `errorText(message)` in
`admin.ts` turns an RPC error into words (not an admin, functions missing).
`isMissingFunction(error, name)` in `admin.ts` is true for PostgREST's
PGRST202 / "Could not find the function". Anything built on a migration that
may not have run on PROD yet uses it and hides that part instead of failing:
an `asyncTile` / `asyncCard` whose `load()` throws `NotAvailable` (from
`adminUi.ts`) hides itself. Today that is 0211: sidebar badges, Support's
"Done this week" (shown only when the inbox rows carry `done_at`), Analytics'
"Time per day" and "When people use Arc" (Jumps logged and Actions made fall
back to `admin_ux_report`), Storage's "Growth, last 30 days", the place
editor's home-DZ count, and the Tunnel camp event type (saving it on a
database without 0211 says "Tunnel camp needs database update 0211.").

Every page shows `loadingState()` on first load, `errorState()` with
"Try again" when the load fails, and `emptyState()` when a list is empty.
When a page's `initAdmin()` callback throws, the shell shows `errorState()`
with "Try again" in its place.

Unsaved changes: `initAdmin(onReady, demo, { canLeave })`. `canLeave()` is
asked before the PROD / TEST switch, Refresh and Sign out. It returns false
on Cancel, and then nothing changes (env, stored env, label, the page's
client). The place editor and the event editor use it.

Places: `loadPlaces(sb, columns)` in `places.ts` is the one loader for
dropzones and tunnels (both tables, paged past PostgREST's 1000 rows with
`fetchAllRows()` from `admin.ts`). `placeKey(name)` folds accents, case,
spaces and punctuation, `placeIndex(places)` finds a place by its name or a
former name. Used by the import's duplicate check, the event place match,
the Places search and `/admin/places/edit?name=…` (which then switches the
URL to the place's own link).

Number fields in the place editor take 4000, 4'000, 4 000, 1,200 (thousands)
and 32.50 / 32,50. Anything else (units, letters) shows "Numbers only,
e.g. 4000" on the tile and blocks saving.

Checks: `npm run check` runs `astro check`, the build, and
`scripts/check-dist.mjs` (fails when demo data is in `dist/`).

Under 700 px tiles go two per row and decision buttons stretch.

## Page patterns

1. **List page** (Places, Events): header with the primary action right, a
   row of filter tiles, a filter row (search, segments, pill selects), a data
   table with "Showing N of M" and "Show more" in the footer.
2. **Inbox** (Moderation, Support): header with "N waiting for you", filter
   tiles by kind, inbox layout. Decisions in the detail: danger left, primary
   right, a line saying who gets told (only when we know it) and the keys.
   J / K move through the list. In Moderation A approves and D declines
   photos, new places and edit suggestions. Decline asks first (button and
   D key, owner's call 2026-12-09). The A key asks first too: an approve
   can't be undone (no RPC for it) and the person is told in Arc chat. Removing a place and deleting a post
   always ask first.
3. **Edit page** (place: `/admin/places/edit?kind=dz&name=…`, `?new`;
   `/admin/places?open=<name>` still works and forwards there): back link, title with avatar, cards with
   field tiles in a two-column grid, a helper rail on the right (fill from
   website, checklist), save bar at the bottom.
4. **Events** (`/admin/events`, shared code in `src/lib/events.ts`): list
   page with Cards / List view, a banner when imported events have no place
   on Arc. The editor (`/admin/events/new`, `/admin/events/edit?id=…`,
   `src/lib/eventForm.ts`) follows the edit page pattern (cards Basics,
   When and where, Details, Cover, Link, rail with Start from a link,
   Preview in the app, Checklist). Import (`/admin/events/import`): source
   tiles, toggle pills, candidate cards with Skip / Add to Arc, "Change" or
   the title opens the same form. Event types come from one list,
   `EVENT_TYPES` in `src/lib/events.ts` (Boogie, Skills camp, Tunnel camp
   (0211), Competition, Course, Other). The guesser picks Tunnel camp when
   tunnel / indoor comes with camp, clinic, coach or training. Old `/admin/event-import` forwards
   to the list. Form styles: `src/styles/admin-events.css`.
5. **Dashboard** (Analytics, `/admin/analytics`): period segments (7 / 30 / 90
   days, no 12 months until the nightly aggregates exist) and pill filters
   (Platform, Version, People, Plan) next to Refresh, the date range in the sub
   line, tabs (Overview, Onboarding, Flows, Screens, Friction, Releases &
   notes, Users & content), a row of `asyncTile`s, then `asyncCard`s in two
   columns (`wide` spans both). Each card says n and has an (i). Cards whose
   data ignores the filters say so. One request per RPC, period and filters,
   shared by the cards and kept across tabs until Refresh. Overview also
   reads `admin_an_usage` (0211, same period and filters): Time per day,
   Jumps saved (jumps table, "N logged · N imported", filters do not apply),
   Actions made against the period before, and the weekday × hour card.
   Preview:
   `/admin/analytics?demo` (`src/lib/analyticsDemo.ts`, dev only).

## Copy

- English. Sentence case. Short.
- No "—" and no ";" in UI text. Use a full stop or "·" between facts.
- Numbers with the ' thousands separator: 1'284, 4'000 m.
- Jump numbers as "No. 574".
- Buttons say what they do ("Save changes", "Approve all"), not "OK".

## Security

- Data reaches the DOM only through `el()` (text content) and `safeHref()`
  from `src/lib/admin.ts`. No `innerHTML`, no `set:html` with data.
- Components never take HTML strings.
- Links from data: `el('a', { href })` runs `safeHref` (web, mail, blob and
  in-site only). Links to other sites use `externalLink()`: http(s) only, new
  tab, `rel="noopener noreferrer"`.
