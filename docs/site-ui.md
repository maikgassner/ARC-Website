# Public site UI

Every public page (landing, support, privacy, terms, imprint, auth, open,
404) is built only from the components in `src/components/site/`. Redesign of 2026-12-09, reference: "website
redesign (web).html" and "(mobile).html" (Maik's design files).

- Tokens: `src/styles/tokens.css` (mirrors `ARC/constants/tokens.ts`, one
  source for the site and the admin; `admin-tokens.css` imports it)
- Site base styles: `src/styles/site.css` (fonts, layout, type, button,
  field, app card base)
- Layout: `src/layouts/SiteLayout.astro` (head, meta, analytics, skip link,
  nav, footer) for every public page. `noindex` for auth, open and imprint.
  The admin has its own `AdminShell.astro` (it still imports `global.css`
  for its base styles).
- Subpages: `<div class="wrap site-page">` starts the content under the fixed
  nav, `site-column` narrows it to a centred reading column (support, legal).
  `.site-page-h1` is the page title size.
- Logo: `ArcLogo` everywhere (site and admin sidebar). Source is the iOS app
  icon, `src/assets/brand/arc-icon.png` (copy of `ARC/assets/icon.png`). The
  favicons (`public/favicon.png`, `favicon.ico`) and `public/img/arc-icon*.png`
  (Open Graph, apple-touch, the auth emails) are made from it. Change the
  icon there and regenerate them.
- Sample content for the app cards: `src/data/landing.ts`
- Images: `src/assets/site/` (optimised by Astro: webp / avif, several widths)

## Rules

- **Text first.** On narrow screens every section shows its heading and text
  before its picture. In the DOM the text always comes first. `FeatureRow`
  moves the picture to the left only from 800 px (`mediaSide="left"`), the
  community cards put the picture on top only from 1000 px (three columns).
- Copy rules as in the app: no "—" and no ";" in visible text, jump numbers
  as "No. 574", "Arc" / "Arc Skydiving Logbook", place names as the place
  writes itself ("Skydive Zürich").
- Anchors sit under the fixed nav: `html { scroll-padding-top: var(--site-nav-h) }`.
  Smooth scrolling only without reduced motion.
- No layout shift: every image has its size (Astro adds width and height).
  Only the hero photo loads eagerly with high priority, the rest lazily.

## Page components (`src/components/site/`)

| Component | Purpose |
|---|---|
| `SiteNav` | Fixed bar: logo, section links, "Get in touch". On the landing page transparent over the hero, solid after it. On every other page solid from the start, links go to `/#section` Below 980 px a menu button: Escape closes, focus stays in the menu, a link closes it |
| `Hero` | Full-bleed photo (`<Picture>`, avif + webp, `priority`), shade, h1, lead, `WaitlistForm`, "Scroll to see the app". On phones the photo keeps the jumpers in view (`object-position: 68%`) |
| `WaitlistForm` | "Get early access": email into the `join_waitlist` RPC (PROD). Error line under the form, success message. Remove at launch with the admin push (ARC migration 0200) |
| `StatStrip` | White band: 320+ / 80+ / 5-day and three feature lines |
| `SectionHeader` | Eyebrow, h2, lead paragraphs (slot). `center`, `onDark` |
| `FeatureRow` | Text (slot) + picture (slot `media`). `mediaSide`, `wideMedia` (statistics cards) |
| `MediaCard` | Grey rounded panel (slate50) around a phone or an app card |
| `PhoneMock` | Screenshot (640 x 1385) in a dark phone frame, or bare (`frame={false}`) |
| `CalloutBar` | One-line white card with an icon ("Sign a jump.") |
| `StatsCards` | The four statistics app cards: two columns, below 640 px a sideways carousel with dots |
| `WeatherCards` | Air profile, clouds and Föhn cards in the dark Weather band |
| `CommunityCards` | Three phones of the same size: Home (`HomeScreen`), Posts (`HomeScreen view="feed"`, Home scrolled to the Friends feed) and Events (`EventsScreen`). Text first on small screens. From 1000 px the phones share one grid row (subgrid), all three on one line |
| `AboutSection` | Coral band, text and founders' photo |
| `ContactForm` | Name, email, message via Web3Forms (`SITE.web3formsKey`), honeypot, error line with the email address, "Thanks, got it." |
| `SiteFooter` | Support, Contact (`/#contact` off the landing page), Privacy, Terms, Imprint, year |
| `ArcLogo` | The app icon via Astro `<Image>` (1x / 2x / 3x), radius 22.5 % like iOS. `size` in px |
| `PageIntro` | Top of a subpage: eyebrow, h1 (`.site-page-h1`), lead paragraphs in the slot. `center` (404) |
| `Faq` | List of `FaqItem`, optional h2 `title` (+ `id` for aria-labelledby) |
| `FaqItem` | One question: native `<details>` / `<summary>` (keyboard works without JS), white card, chevron that turns when open. Answer in the slot: `<p>`, `<ol>` (numbered coral steps), `<ul>`, `<strong>` for app labels, links. Pictures in slot `media`: beside the text from 760 px, below it on phones (text first). `id` for deep links (`/support#import`) |
| `AnnotatedShot` | App screenshot with "tap here" marks over it in % (scale with the picture), aria-hidden because the steps say the same. `marks: { x, y, n?, ring?: { w, h } }` in % of the full screenshot: a ring around a button, the number on its corner (or alone, centred on x / y, next to a small button). `crop: { top, bottom }` shows only that band. `width` in px. Lazy, alt text required. Keep marks few, check them at 1440 and 390 |
| `Prose` | Long text: about 68 characters per line, h2 / h3, lists, links in the action colour |
| `LegalText` | Privacy and terms: PageIntro with the draft note and date, then the sections of `src/data/legal.ts` in Prose |
| `Icon` | Lucide icons by their app names, inline SVG, always `aria-hidden` |

## Support page

The answers name the app's buttons exactly (checked against ARC on
2026-12-09). When a label or path changes in the app, change the answer, and
move the marks if a screenshot changes. Screenshots: `src/assets/site/`.

## App cards (`src/components/site/app/`)

Web copies of real app cards, so they look exactly like the iOS app. Built in
HTML / SVG (no screenshots), with the app's sizes, weights, colours, radii,
icons and number formats (1'284, "No. 939").

**Sizing.** Every size is the app value in points times `--u`. `--u` is
`100cqi / --app-w`, clamped to 0.8 to 1.7 px, inside a `.app-scope` (a size
container). `--app-w` is 370 (an iPhone 17 card: 402 pt screen minus 2 x 16),
the weather cards use 402 (panel plus card padding). So a card keeps the
app's proportions at any width. Charts are SVG with a viewBox at the app's
width and scale the same way.

**Keep in sync.** When one of these changes in the app, change the web copy:

| Web card | Mirrors (in ARC) |
|---|---|
| `StatsHeroCard` | `components/StatsKit.tsx` HeroCard + BarChart (bars tappable like the app) |
| `StatTiles` | `components/StatsKit.tsx` Tile, tiles in `app/statistics.tsx` |
| `HighlightsCard` | `app/statistics.tsx` Highlights + StatsKit HighlightRow, `components/ListRow.tsx` (tone accent) |
| `DropzonesCard` | `app/statistics.tsx` Dropzones card, `components/PartBar.tsx`, `utils/chartColors.ts`, `components/LocationAvatar.tsx`, StatsKit StatValue |
| `SkillProfileCard` | `app/skydiver-profile.tsx` Skill profile card, `components/SkillRadarCarousel.tsx`, `components/SkillRadarChart.tsx`, `components/PagerDots.tsx` |
| `AirProfileCard` | `app/(tabs)/map.tsx` air profile grid (`panel.air*`, `tempColor`), `components/WindArrow.tsx` |
| `CloudsCard` | `components/CloudProfile.tsx` + CloudLegend |
| `FoehnCard` | `app/(tabs)/map.tsx` Föhn block (`panel.foehn*`), `components/FoehnChart.tsx` |
| `PostCard` | `app/(tabs)/index.tsx` PostCard, `components/PostPhotoGrid.tsx` (frame 4:5 / 1:1 / 4:3 from the photo), `components/Avatar.tsx` (initials when no photo). Takes a `post` (`FeedPost` in `src/data/landing.ts`, default the heli jump) |
| `PhoneFrame` | Dark phone frame (same size as `PhoneMock`) around a whole app screen built in HTML: iPhone 17 screen 402 x 874 pt, status bar (62 pt inset), `--u` = 100cqi / 402 (not clamped). One picture for screen readers (`label`) |
| `HomeScreen` | `app/(tabs)/index.tsx` Home: TabHeader + round icon buttons, composer card, SectionTitle, `components/EventParts.tsx` EventCard + EventDateBadge, SuggestCard / InviteCard, PostCard; tab bar from `app/(tabs)/_layout.tsx` FloatingTabBar. The suggestions row sits above "Friends" (where the app shows it while the feed is empty) so every part fits on one screen. `view="feed"`: the same screen scrolled to the feed (header stays, "Friends", `FEED_POSTS` with the 8 pt FeedSeparator, tab bar) |
| `EventsScreen` | `app/events.tsx` Events list: `components/PageHeaders.tsx` SubPageHeader + AddButton, `components/SearchField.tsx`, `components/Chip.tsx` (FILTERS incl. "Tunnel camps"), month groups with `components/SearchSectionLabel.tsx` and `components/EventParts.tsx` EventListRow |
| `AppCardTitle` | `components/DayCarousel.tsx` Header / `components/DetailField.tsx` CardTitle |

Event posters and thumbnails (`src/assets/site/events/`) are cut from app screenshots of the real events. Sample content for both screens: `src/data/landing.ts` (Community section).

The dropzone logos are the places' avatars (`dropzones.avatar_path`, public
storage), saved in `src/assets/site/logos/`.
