# GoldenLayer · 3D showcase site

A mobile-first shop and animated showcase for the GoldenLayer 3D printing studio (design “B · Daylight Studio”).

- **Shop**: home with seasonal banners and category tiles, shop with category chips and gift filters, a product page with photos, video and a 360° model, a cart with checkout that sends the order to Instagram, WhatsApp or e-mail (no online payment).
- **Print your file**: customers upload an .STL / .3MF / .OBJ, see it in 3D and ask for a price.
- **Showcase**: every category has its own scroll page where the products come apart in 3D (printer loader, lithophane light switch, the Spikey sun, page transitions).
- **Admin** (`/admin`, made for a phone): categories and seasons (shown always, between dates, or hidden), products with photos / videos / 3D models, prices in EN/ΕΛ/RU, and the STL request inbox.
- Light / dark / system theme, English / Ελληνικά / Русский, quiet sound effects.

Hosting: **Cloudflare Pages (free plan)** with Pages Functions, **KV** (the catalogue and STL requests) and **R2** (uploaded photos, videos and customers' 3D files).

## Run locally

```bash
npm install
npm run dev        # site only, at http://localhost:5173 (uses the starting catalogue)
npm run cf:dev     # full stack: site + /api + local KV and R2, at http://localhost:8788 (admin password: admin)
npm run typecheck  # site + functions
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

How it was built, step by step: [docs/BUILD-PLAN.md](docs/BUILD-PLAN.md).

The site is a **multi-page app**: every page is a real HTML file in `dist/` (`/keychains/` → `dist/keychains/index.html`), so Cloudflare Pages serves it directly with no routing rules. `dist/404.html` makes unknown URLs return a proper 404 page (without it, Pages would treat the site as a single-page app). To add a page, create `<name>/index.html` from an existing one and add it to `PAGES` in `vite.config.ts`. The site is live at `https://<project>.pages.dev` (you can add your own domain under **Custom domains**).

Optional extra protection: **Zero Trust → Access → Applications** can put Cloudflare's login in front of `/admin*` (free for up to 50 users).

## The admin (`/admin`)

Log in with `ADMIN_PASSWORD`. Every change waits in a sticky **Save** bar, and one tap on **Save** publishes the whole catalogue (live everywhere within about a minute).

- **Overview**: new STL requests, products, the switch and dates for each seasonal collection, and an on/off switch for every category.
- **Categories**: drag ⋮⋮ (or focus it and use the arrow keys) to change the order on the site. Tap one to edit its name in EN/ΕΛ/RU, cover photo, tile colour, **when it is shown** (Always / between two dates in Cyprus time / Hidden), and where (home tile, banner under the hero, shop tab).
- **Products**: photos (shrunk on the phone before upload), videos (up to 95 MB, or a YouTube/Instagram link), a `.glb` 3D model, names and descriptions per language (an empty Greek or Russian text falls back to English), category plus “also show in” (e.g. Christmas), options and prices, what the customer adds (nothing, a name, a photo, a file), and the *Visible*, *Most loved* and *New* switches. A new product stays hidden until you switch it on.
- **STL**: New / Quoted / Printing / Done. Open a request to see the file in 3D, download it, type a price and send it. Instagram, WhatsApp or e-mail opens with the message written in the customer's language. Deleting a request also deletes the file.
- **Contact & settings** (from Overview): Instagram name, order e-mail, WhatsApp number (empty = hidden on the site), currency.

Until you save once, the site uses `public/prices.default.json` (an older price list is upgraded automatically). **Those prices are placeholders. Set your real ones in /admin.** Product pictures default to renders of the 3D models in `public/products/` until you upload real photos.

## Where things live

| What | File |
|---|---|
| Home (hero, seasonal banners, gift finder, categories, name tag, studio, care note) | `index.html`, `src/ui/home.ts` |
| Shop and product pages | `shop/`, `product/` · `src/ui/shop.ts`, `src/ui/product.ts` |
| Print your file (STL upload) | `custom-stl/index.html`, `src/ui/stl-form.ts` |
| One 3D scroll page per category | `keychains/`, `lithophanes/`, `coasters/`, `bookmarks/`, `fidget/`, `custom-stl/` |
| Shared header (language + theme menus), footer, cart / checkout | `partials/*.html` (pasted in with `<!-- include:name -->`, see `vite.config.ts`), `src/ui/cart.ts` |
| Catalogue: categories, products, seasons, validation (shared by site and server) | `shared/catalog.ts`, `src/catalog.ts` |
| Admin | `admin/index.html`, `src/admin/*.ts`, `src/styles/admin.css` |
| API: catalogue, uploads, STL requests, login | `functions/api/**`, `functions/media/[[path]].ts`, `functions/_lib/*` |
| Greek / Russian translations | `src/i18n.ts` |
| Styles: design B tokens and components (on top of the original animations) | `src/styles/main.css`, `src/styles/b.css` |
| 3D stage, models, scroll choreography, 360° viewer | `src/three/*`, `src/scenes.ts` |
| Sound effects (synthesised, no files) | `src/ui/sound.ts` |

### API

| Endpoint | Who | What |
|---|---|---|
| `GET /api/catalog` | everyone | today's live categories and visible products |
| `GET /api/catalog?all=1`, `PUT /api/catalog` | admin | the whole catalogue |
| `POST /api/media`, `DELETE /api/media?src=` | admin | photos, videos, `.glb` models → R2 |
| `GET /media/<file>` | everyone | uploaded media (cached for a year, video seeking works) |
| `POST /api/stl` | everyone | a customer's 3D file (≤ 50 MB) + contact; 6 per hour per visitor |
| `GET /api/stl`, `GET/PATCH/DELETE /api/stl/:id`, `GET /api/stl/:id/file` | admin | the STL inbox |
| `GET/POST/DELETE /api/login` | — | admin session (signed cookie) |

## Assets

- `npm run assets` regenerates the 3D font (DejaVu Sans Bold → Latin + Greek + Cyrillic, so names like ΕΛΕΝΗ or МАША work) and the transparent logo cut from `scripts/logo-source.png`.
- The default lithophane photo is drawn in code (`samplePhoto()` in `src/three/models/litho.ts`). Visitors can preview their own photo; it is processed in the browser and never uploaded.
- **Real print files.** The cactus keychains (Spikey Happy / Angry / Gun), the Light Box shell, the Frame and the Snap Cookie fidget (top, bottom, snap cover) come straight from the studio's Bambu Studio `.3mf` / `.stl` files. `npm run models -- "/path/to/folder"` converts them into small `public/models/*.glb` files (one mesh per filament colour, welded, simplified and meshopt-compressed); edit the `JOBS` list in `scripts/convert-models.mjs` to add more. `src/three/glb.ts` loads them, turns them Y-up and gives them PLA materials.
- Everything else (name tags, coasters, bookmark, magnets, LED boards, lithophane panel, key-ring hardware) is built in code so every part can come apart.

### 3D models

In the product editor, **3D model in the 360° view** picks one of the built-in models (or the category's default). If you upload a `.glb` file, it is shown instead, centred and sized automatically. Lithophane options whose id or English label contains “colour” or “color” switch the viewer to the colour version.
