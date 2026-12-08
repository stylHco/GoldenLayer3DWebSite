# Build plan — GoldenLayer e-shop (design B "Daylight Studio")

Design reference: the "GoldenLayer — mobile e-shop" design canvas (row **B** = customer side, row **Admin**).
Everything stays on the Cloudflare free tier: Pages + Pages Functions + KV + R2.

Each step leaves the site working, so it can be deployed at any point.

## Step 1 — Data & server ✅ done
- `shared/catalog.ts` — one catalogue for server and browser:
  - **categories**: name (EN/ΕΛ/RU), tile colour, cover image, order, `show: always | dates | hidden` with `from`/`until`
    (Cyprus time), where it appears (`places.home / banner / tab`), `kind: 'stl'` for the "Print your file" page, link to its 3D story page.
  - **products**: main `category`, `alsoIn` (e.g. a season), `media[]` (photo / video / 3D model), `visible`, `featured`, `isNew`, options & prices.
  - `publicView()` — what visitors may see today; `validateCatalog()` — checked before every save; `toCatalog()` — upgrades the old price list automatically.
- API (Pages Functions):
  | Endpoint | Who | What |
  |---|---|---|
  | `GET /api/catalog` | everyone | today's live categories + visible products |
  | `GET /api/catalog?all=1` · `PUT /api/catalog` | admin | the whole catalogue |
  | `POST /api/media` · `DELETE /api/media?src=` | admin | upload/remove photos, videos (≤95 MB), GLB models → R2 |
  | `GET /media/<file>` | everyone | uploaded media (cached, supports video seeking) |
  | `POST /api/stl` | everyone | customer sends a 3D file (≤50 MB, .stl/.3mf/.obj) + contact; 6 per hour per IP |
  | `GET /api/stl` · `GET/PATCH/DELETE /api/stl/:id` · `GET /api/stl/:id/file` | admin | STL inbox, quote/status, download |
  | `GET/PUT /api/prices` | — | kept for the current site/admin until steps 2–3 replace them |

## Step 2 — Shop front (design B)
- Tokens + themes: light / dark / **system**; header with the flag language menu and theme menu (all pages).
- Home: hero, seasonal banner (from categories with `places.banner`), marquee, gift chips, category tiles (from the catalogue, admin order), live name personaliser, "In real life", full footer with the PLA disclaimer.
- Shop `/shop/?cat=…` (tabs = live categories with `places.tab`), product page `/product/?id=…` (media gallery: photos, video, 360° 3D), checkout (Instagram / WhatsApp / e-mail, delivery / pick-up).
- Seasonal page = the shop filtered to the seasonal category, with its own hero.
- "Print your file" `/custom-stl/`: 3D preview in the browser, colour, quantity, note, contact → `POST /api/stl`.
- Keep: printer loader (once per visit), the 3D "comes apart" story pages, lithophane light switch, Spikey sun, fly-to-cart, page transitions.

## Step 3 — Admin (phone first)
Overview · Categories & seasons (reorder, show always/dates/hidden, places, cover, tile colour) · Product editor (media upload with progress, names in 3 languages, options & prices, flags) · STL inbox (3D preview, download, quote → opens Instagram/WhatsApp/e-mail with the message ready, status).

## Step 4 — Polish & launch
Phone checks (390 px), Greek/Russian copy, accessibility pass, Cloudflare setup (R2 bucket + binding), deploy.
