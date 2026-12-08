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

## Step 2 — Shop front (design B) ✅ done
- **2a** B palette with Light / Dark / **System**, flag language menu + theme menu in the header, B footer (contact incl. WhatsApp, PLA disclaimer, price note).
- **2b** Home: hopping Spikey hero, seasonal banners (categories with `places.banner`, with their end date), gift finder, category tiles in admin order, live name personaliser → cart, link into the 3D chapters. Shop `/shop/?cat=…&f=under10|name|photo`: chips, featured tile, grid with quick add. Sticky cart bar.
- **2c** Product page `/product/?id=…`: photos · video · 360° model, options, personalisation (name on the 3D model, photo on the lithophane, file → STL page), related items, sticky Add to cart.
- **2d** "Print your file" `/custom-stl/`: file (3D preview + real size), colour, quantity, note, contact → `POST /api/stl` with upload progress. The animated 3D chapter stays below.
- **2e** Seasonal hero (snow, swaying product, "until …") on seasonal categories; checkout in the cart drawer (bottom sheet on phones): name, Instagram / WhatsApp / e-mail, delivery / pick-up, PLA checkbox, one send button.
- Kept: printer loader (once per visit), 3D "comes apart" chapters, lithophane light switch, Spikey sun, fly-to-cart, page transitions.
- Default product pictures: renders of the 3D models in `public/products/` until real photos are uploaded.

## Step 3 — Admin (phone first) ✅
Overview · Categories & seasons (reorder, show always/dates/hidden, places, cover, tile colour) · Product editor (media upload with progress, names in 3 languages, options & prices, flags) · STL inbox (3D preview, download, quote → opens Instagram/WhatsApp/e-mail with the message ready, status).

## Step 4 — Polish & launch
- ✅ Old price-list admin and `/api/prices` removed; `src/pricing.ts` trimmed to the helpers still in use.
- ✅ Customer contact checked on the server too (Instagram name / phone / e-mail shape), since it becomes a link in the admin.
- ✅ `robots.txt` keeps `/admin/` and `/api/` out of search engines.
- ✅ End-to-end checks at 390 px: API, shop → product → cart → checkout (EN/ΕΛ/RU), STL upload, the whole admin.
- ☐ Cloudflare (needs the owner's login): create the R2 bucket `goldenlayer-media`, bind it as `MEDIA`, check `PRICES`, `ADMIN_PASSWORD`, `SESSION_SECRET` (README → Deploy), then merge `develop` into `main`.
