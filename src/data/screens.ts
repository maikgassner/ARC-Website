// App screens on the landing page, built from real iPhone screenshots
// (1170 × 2532) by a script: one status bar for all, personal details
// blurred, long pages stitched into one tall image.
//
// A *page* scrolls inside the phone: `body` is the whole page, `head`
// (status bar + header) and `foot` (tab bar / Save bar) stay fixed on top.
// Heights are in px of the 640 px wide files. Scroll positions (`y` on the
// tabs) are in screenshot px (1170 wide), so they match the raw captures.

export type Page = { body: number; foot?: 'png' | 'jpg' };

export const PAGES: Record<string, Page> = {
  feed: { body: 2681, foot: 'png' },
  profile: { body: 2824, foot: 'png' },
  logjump: { body: 2552, foot: 'jpg' },
  logtun: { body: 1885, foot: 'jpg' },
  stats: { body: 5449 },
  dz: { body: 5804 },
};

/** One screen in a phone: a scrolling page or a single screenshot. */
export type Screen = { id: string; alt: string; page?: keyof typeof PAGES; src?: string };
