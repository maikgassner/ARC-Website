// @ts-check
import { defineConfig } from 'astro/config';

// Static site, deployed on Vercel.
export default defineConfig({
  site: 'https://www.logwitharc.app',
  // The dev toolbar injects an inline script that the admin CSP blocks
  // (lib/adminCsp.ts), which would show as a console error on every admin
  // page in `npm run dev`. Dev only, the build never has it.
  devToolbar: { enabled: false },
  vite: {
    build: {
      // Astro copies small scripts into the HTML. The admin CSP allows no
      // inline scripts (lib/adminCsp.ts), so the admin shell's script stays a
      // file. Everything else keeps Vite's default (inline below 4 kB).
      assetsInlineLimit: (file) => (/AdminShell\.astro.*type_script/.test(file) ? false : undefined),
    },
  },
});
