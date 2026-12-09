# Public site UI

The landing page (`src/pages/index.astro`) is built only from the components
in `src/components/site/`. Redesign of 2026-12-09, reference: "website
redesign (web).html" and "(mobile).html" (Maik's design files).

- Tokens: `src/styles/tokens.css` (mirrors `ARC/constants/tokens.ts`, one
  source for the site and the admin; `admin-tokens.css` imports it)
- Site base styles: `src/styles/site.css` (fonts, layout, type, button,
  field, app card base)
- Layout: `src/layouts/SiteLayout.astro` (head, meta, analytics, skip link,
  nav, footer). Legal and support pages keep `src/layouts/Base.astro`.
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
| `SiteNav` | Fixed bar: logo, section links, "Get in touch". Transparent over the hero, solid after it. Below 980 px a menu button: Escape closes, focus stays in the menu, a link closes it |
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
| `CommunityCards` | Home and Events (screen crops) and the real post card |
| `AboutSection` | Coral band, text and founders' photo |
| `ContactForm` | Name, email, message via Web3Forms (`SITE.web3formsKey`), honeypot, error line with the email address, "Thanks, got it." |
| `SiteFooter` | Support, Contact, Privacy, Terms, Imprint, year |
| `Icon` | Lucide icons by their app names, inline SVG, always `aria-hidden` |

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
| `PostCard` | `app/(tabs)/index.tsx` PostCard, `components/PostPhotoGrid.tsx` |
| `AppCardTitle` | `components/DayCarousel.tsx` Header / `components/DetailField.tsx` CardTitle |

The dropzone logos are the places' avatars (`dropzones.avatar_path`, public
storage), saved in `src/assets/site/logos/`.
