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

Analytics keeps its own chart colours as `--cat1` to `--cat4` on `.an`
(they were `--s1` to `--s4`, which now mean spacing).

## Shell

`<AdminShell title sub active>` gives every page:

- **Sidebar** (240 px): Arc logo, PROD / TEST switch with a note under it
  ("Live data. Changes reach every user." / "Test data. Safe to try things."),
  sections Inbox (Moderation, Support), Content (Places, Facts, Events),
  Insights (Analytics), System (Storage), the signed-in admin and Sign out.
  Active item: coral50 fill, coral text. Inbox items have a count badge
  (`data-nav-badge`), hidden until a cheap count source exists.
- Pages without their own item light up their parent: Import under Places,
  Event import under Events, Reports under Analytics. They are reached by URL.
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
| `statTile({ label, value, note, active, onSelect })` | Uppercase label, big number, note | static, selectable, active (coral ring) | Top row of a page. With `onSelect` it filters the list below |
| `tileRow(...)` | Responsive grid of tiles | | |
| `segmented({ label, options, value, onChange })` | Grey track, white thumb | | 2 to 4 exclusive views (All / Dropzones / Tunnels) |
| `pillSelect({ label, options, value, onChange })` | "Country: All" pill on a native select | focus ring | Filters with many values |
| `searchField({ label, placeholder, onInput })` | Round search field | focus ring | First item of a filter row |
| `filterRow(...)` | Wrapping row for search, segments, pills | | |
| `chip({ label, kind, onClick, onRemove })`, `chips(...)` | rest (grey), selected (coral, x), suggest (coral tint, "+") | | Picked values and suggestions (aircraft) |
| `button({ label, kind, plus, href, onClick, disabled })` | primary (coral fill), secondary (grey fill), ghost (coral text), danger (coral text) | disabled | One primary per view. Danger only for delete / decline and always with a confirm |
| `externalLink(label, url)` | Link to another site | non-http(s) shows as plain text | Any URL from data |
| `badge(text, tone)` | Neutral pill, tones neutral / coral / slate | | Kind of thing ("Dropzone", "Tunnel", "By Arc"). Not for status |
| `progressBar({ value, max, label })` | Thin coral bar with "4/8" | | Completeness |
| `avatar({ id, name, size })` | Initials on `--avatarN` | | People and places without a photo |
| `fieldTile({ label, control, value, flagged, hint, error })`, `fieldGrid(...)` | Uppercase label above the value, grey tile | focus (coral ring), flagged (amber, "check this"), error (coral ring + line), read-only | Every form field and read-only value |
| `dataTable({ columns, rows, footer, empty })` | Header row in uppercase, rows as links or buttons with a chevron | hover, empty | Lists of things you open (places, events). Under 700 px rows stack |
| `banner({ title, text, action })` | Amber warning box with icon | | Something needs a check before it reaches users |
| `saveBar({ start, status, actions })` | Sticky footer | | Edit pages: Delete left, "3 unsaved changes", Cancel, Save |
| `inboxLayout(list, detail)`, `inboxList(...)`, `inboxItem(...)` | List left, detail right | active item (coral50) | Moderation, Support |
| `emptyState({ title, text, action })` | | | A list with nothing in it. Say why and what next |
| `loadingState(rows)` | Grey bones | reduced motion: no pulse | While loading. Never an endless skeleton |
| `errorState({ message, onRetry })` | Coral tint, "Try again" | | A load failed. Never show an empty list instead |
| `toast(msg)` (in `admin.ts`) | Dark pill at the bottom | | Short confirmation after an action |

Formatting: `formatNumber(1284)` gives `1'284`.

## Page patterns

1. **List page** (Places, Events): header with the primary action right, a
   row of filter tiles, a filter row (search, segments, pill selects), a data
   table with "Showing N of M" and "Show more" in the footer.
2. **Inbox** (Moderation, Support): header with "N waiting for you", filter
   tiles by kind, inbox layout. Decisions in the detail: danger left, primary
   right, a line saying who gets told.
3. **Edit page** (place, event): back link, title with avatar, cards with
   field tiles in a two-column grid, a helper rail on the right (fill from
   website, checklist), save bar at the bottom.
4. **Dashboard** (Analytics): header with period segments and pill filters,
   stat tiles, cards with charts.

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
