# Go-rendered Production HTML and Static Export

Go templates and `routes.json` are the source of truth for production HTML. The Go server serves these templates directly; Vite is only used to typecheck and preview the newer frontend source/pages. Do not deploy Vite-generated HTML as the production app unless that architecture is intentionally changed.

Build the complete static website into `dist/`:

```powershell
go run . -build dist
```

The Go export:

- Renders every route in `routes.json` to `dist/<route>/index.html`
- Copies `site/static/` into `dist/static/` and places the service worker at `dist/sw.js` for root scope
- Generates `dist/sitemap.xml`
- Adds `.nojekyll` for GitHub Pages

## Hosting

Deploy the contents of `dist/` to any static host, for example GitHub Pages, Cloudflare Pages, Netlify, or an object-storage website endpoint.

The exported site does not require Redis or the API server. Image, PDF, scanner, and camera operations use browser JavaScript plus third-party libraries loaded from pinned CDNs. The Go server's video/PDF API fallback endpoints are unavailable in the static export. The service worker caches local app assets and approved CDN libraries after first successful fetch; offline navigation falls back to pages visited before going offline.

`package.json` contains development-only Vite and TypeScript dependencies. No npm package is required at runtime by the Go server.

## Preview

From the project root:

```powershell
npx serve dist
```

## Server development

Run the dynamic server normally:

```powershell
go run .
```
