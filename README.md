# GoldenLayer · 3D showcase site

A scroll-driven, animated showcase for the GoldenLayer 3D printing studio, organised in five categories: **keychains** (2 designs + customise your own), **lithophanes** (Plain, Light Box, Frame, each in grayscale or colour), **coasters** (Honeycomb, Waves + customise your own), **bookmarks** (cat clip) and **custom STL** prints (visitors can preview their own .stl in the browser). As you scroll, each product comes apart in 3D, with labels on every part, and every model can be dragged to spin 360°. The **Shop** section has category tabs and a 360° viewer for every product. It includes an animated cart that sends orders to Instagram, e-mail or WhatsApp, an admin price editor, dark and light themes, EN/ΕΛ/RU, and quiet sound effects.

Hosting: **Cloudflare Pages (free plan)**, plus Pages Functions and KV for live prices.

## Run locally

```bash
npm install
npm run dev        # site only, at http://localhost:5173 (uses the default prices)
npm run cf:dev     # full stack: site + /api + local KV, at http://localhost:8788 (admin password: admin)
```

For `cf:dev`, the local secrets live in `.dev.vars` (git-ignored):
```
ADMIN_PASSWORD=admin
SESSION_SECRET=local-dev-secret-change-me
```

## Deploy to Cloudflare Pages (free)

1. Push this repo to GitHub.
2. In the Cloudflare dashboard, go to **Workers & Pages → Create → Pages → Connect to Git** and pick the repo.
   - Build command: `npm run build`
   - Output directory: `dist`
3. Go to **Workers & Pages → KV → Create namespace** and call it `goldenlayer-prices`.
4. In the Pages project, open **Settings → Bindings → Add → KV namespace**. Use variable name `PRICES` and select the namespace from step 3.
5. In **Settings → Variables and secrets**, add these as *Secret*:
   - `ADMIN_PASSWORD`: your admin password (make it long)
   - `SESSION_SECRET`: any long random text
6. **File storage (photos, videos, customers' STL files):** go to **R2 → Create bucket** and call it `goldenlayer-media` (or run `npx wrangler r2 bucket create goldenlayer-media`). Then in the Pages project, open **Settings → Bindings → Add → R2 bucket**, with variable name `MEDIA`, and pick that bucket. Until this is done, the site works, but uploads say "not set up yet".
7. Redeploy.

The build plan for the new shop and admin is in [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md). To test everything locally (KV + R2 emulated, admin password `admin`), run `npm run cf:dev`.

The site is a **multi-page app**: every page is a real HTML file in `dist/` (`/keychains/` → `dist/keychains/index.html`), so Cloudflare Pages serves it directly with no routing rules. `dist/404.html` makes unknown URLs return a proper 404 page (without it, Pages would treat the site as a single-page app). To add a page, create `<name>/index.html` from an existing one and add it to `PAGES` in `vite.config.ts`. The site is live at `https://<project>.pages.dev` (you can add your own domain under **Custom domains**).

Optional extra protection: **Zero Trust → Access → Applications** can put Cloudflare's login in front of `/admin*` (free for up to 50 users).

## Updating prices (admin)

Open `/admin`, log in, edit names, sizes, prices and visibility in EN/ΕΛ/RU, and press **Save**. The change is live straight away; other locations can take up to about a minute because of edge caching. The same page also holds the **Instagram handle, contact e-mail, WhatsApp number and currency**.

Until you save once, the site uses `public/prices.default.json`. **The prices in that file are placeholders. Set your real ones in /admin.**

## Where things live

| What | File |
|---|---|
| Home page (hero, collections grid, studio, care note, contact) | `index.html` |
| One page per category | `keychains/`, `lithophanes/`, `coasters/`, `bookmarks/`, `fidget/`, `custom-stl/` (each an `index.html`) |
| Shop, contact, not-found pages | `shop/index.html` (`/shop/?cat=coasters` opens a tab), `contact/index.html`, `404.html` |
| Shared header, menu, footer, cart, care note, contact cards | `partials/*.html`, pasted in with `<!-- include:name -->` (see `vite.config.ts`) |
| Greek / Russian translations | `src/i18n.ts` |
| Brand name, logo paths | `src/config.ts` |
| Styles, dark/light theme tokens | `src/styles/main.css` |
| 3D stage (one shared WebGL canvas) | `src/three/stage.ts` |
| 3D models (built in code) | `src/three/models/*.ts` |
| Scroll choreography per product | `src/three/exhibits.ts` |
| Scroll / lithophane controls wiring (builds only the 3D models a page uses) | `src/scenes.ts` |
| Cart and order messages (Instagram, e-mail, WhatsApp) | `src/ui/cart.ts` |
| Sound effects (synthesised, no files) | `src/ui/sound.ts` |
| Price API and admin login | `functions/api/*.ts` |

## Assets

- `npm run assets` regenerates the 3D font (DejaVu Sans Bold → Latin + Greek + Cyrillic, so names like ΕΛΕΝΗ or МАША work) and the transparent logo cut from `scripts/logo-source.png`.
- The default lithophane photo is drawn in code (`samplePhoto()` in `src/three/models/litho.ts`). Visitors can preview their own photo; it is processed in the browser and never uploaded.
- **Real print files.** The cactus keychains (Spikey Happy / Angry / Gun), the Light Box shell, the Frame and the Snap Cookie fidget (top, bottom, snap cover) come straight from the studio's Bambu Studio `.3mf` / `.stl` files. `npm run models -- "/path/to/folder"` converts them into small `public/models/*.glb` files (one mesh per filament colour, welded, simplified and meshopt-compressed); edit the `JOBS` list in `scripts/convert-models.mjs` to add more. `src/three/glb.ts` loads them, turns them Y-up and gives them PLA materials.
- Everything else (name tags, coasters, bookmark, magnets, LED boards, lithophane panel, key-ring hardware) is built in code so every part can come apart.

### Categories and 3D models

Each product in /admin has a **Category** (which shop tab it appears under) and a **3D model** (what the 360° viewer shows). Lithophane options whose id or English label contains “colour” or “color” switch the viewer to the colour version. **Customer adds → STL file** makes the cart ask the customer to e-mail the file.

If your KV still holds a price list from an older version of the site (before categories, or before the cactus keychains and the fidget were added), the site upgrades it automatically to the new catalogue, keeping your settings and any matching prices. Open /admin once and press **Save** to store the upgraded list.
