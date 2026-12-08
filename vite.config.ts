import { defineConfig, type Plugin } from 'vite';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const root = import.meta.dirname;
const PARTIALS = resolve(root, 'partials');

// Every page is a real HTML file → Cloudflare Pages serves /keychains/ from keychains/index.html.
const PAGES = ['index.html', '404.html', 'keychains/index.html', 'lithophanes/index.html', 'coasters/index.html', 'bookmarks/index.html',
  'fidget/index.html', 'custom-stl/index.html', 'shop/index.html', 'product/index.html', 'contact/index.html', 'admin/index.html'];

/** `<!-- include:name -->` pastes partials/name.html, so header, footer and cart are written once for all pages. */
function htmlIncludes(): Plugin {
  let base = '/';
  const include = (html: string, depth = 0): string => html.replace(/<!--\s*include:([\w-]+)\s*-->/g, (_, name: string) => {
    if (depth > 4) throw new Error(`include loop at ${name}`);
    return include(readFileSync(resolve(PARTIALS, `${name}.html`), 'utf8'), depth + 1);
  });
  return {
    name: 'html-includes',
    configResolved(c) { base = c.base; },
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const out = include(html);
        // page links are written as /shop/ etc.; prefix them when the site lives under a sub-path (GitHub Pages)
        return base === '/' ? out : out.replace(/(<a\b[^>]*?\shref=")\/(?!\/)/g, `$1${base}`);
      }
    },
    handleHotUpdate({ file, server }) {
      if (file.startsWith(PARTIALS)) { server.ws.send({ type: 'full-reload' }); return []; }
    }
  };
}

export default defineConfig({
  // '/' for Cloudflare Pages; the GitHub Pages workflow sets BASE_PATH=/<repo-name>/
  base: process.env.BASE_PATH ?? '/',
  plugins: [htmlIncludes()],
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: { input: Object.fromEntries(PAGES.map(p => [p.replace(/\/?index\.html$|\.html$/, '') || 'main', resolve(root, p)])) }
  },
  server: { proxy: { '/api': 'http://localhost:8788' } }
});
