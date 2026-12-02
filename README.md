# GoldenLayer · 3D showcase site

A scroll-driven, animated showcase for the GoldenLayer 3D printing studio: keychains, custom keychains, lithophanes (Wall Box + Frame) and custom bookmarks. As you scroll, each product comes apart in 3D, with labels on every part. It includes an animated cart that sends orders to Instagram, e-mail or WhatsApp, an admin price editor, dark and light themes, EN/ΕΛ/RU, and quiet sound effects.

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
6. Redeploy. The site is live at `https://<project>.pages.dev` (you can add your own domain under **Custom domains**).

Optional extra protection: **Zero Trust → Access → Applications** can put Cloudflare's login in front of `/admin*` (free for up to 50 users).

## Updating prices (admin)

Open `/admin`, log in, edit names, sizes, prices and visibility in EN/ΕΛ/RU, and press **Save**. The change is live straight away; other locations can take up to about a minute because of edge caching. The same page also holds the **Instagram handle, contact e-mail, WhatsApp number and currency**.

Until you save once, the site uses `public/prices.default.json`. **The prices in that file are placeholders. Set your real ones in /admin.**

## Where things live

| What | File |
|---|---|
| Page markup and all copy (EN) | `index.html` |
| Greek / Russian translations | `src/i18n.ts` |
| Brand name, logo paths | `src/config.ts` |
| Styles, dark/light theme tokens | `src/styles/main.css` |
| 3D stage (one shared WebGL canvas) | `src/three/stage.ts` |
| 3D models (built in code) | `src/three/models/*.ts` |
| Scroll choreography per product | `src/three/exhibits.ts` |
| Scroll / lithophane controls wiring | `src/scenes.ts` |
| Cart and order messages (Instagram, e-mail, WhatsApp) | `src/ui/cart.ts` |
| Sound effects (synthesised, no files) | `src/ui/sound.ts` |
| Price API and admin login | `functions/api/*.ts` |

## Assets

- `npm run assets` regenerates the 3D font (DejaVu Sans Bold → Latin + Greek + Cyrillic, so names like ΕΛΕΝΗ or МАША work) and the transparent logo cut from `scripts/logo-source.png`.
- The default lithophane photo is drawn in code (`samplePhoto()` in `src/three/models/litho.ts`). Visitors can preview their own photo; it is processed in the browser and never uploaded.
- The 3D models are built in code so every part can come apart. To use real exports later, replace the geometry in `src/three/models/*` with a `GLTFLoader` load of your `.glb`, keeping the same part names and explode offsets.
