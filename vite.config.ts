import { cpSync, existsSync, readdirSync, readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { resolve } from 'node:path'
import { defineConfig, type Connect, type Plugin } from 'vite'
import { sharedLayoutPlugin } from './site/shared-layout'

const projectDir = fileURLToPath(new URL('.', import.meta.url))
const siteRoot = resolve(projectDir, 'site')

function htmlInputs(directory: string, relative = ''): Record<string, string> {
  const inputs: Record<string, string> = {}
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    if (!entry.isDirectory()) continue
    const name = relative ? `${relative}/${entry.name}` : entry.name
    const indexFile = resolve(directory, entry.name, 'index.html')
    if (existsSync(indexFile)) inputs[name] = indexFile
  }
  const rootIndex = resolve(directory, 'index.html')
  if (existsSync(rootIndex)) inputs.main = rootIndex
  return inputs
}

function previewRouteMiddleware(): Connect.NextHandleFunction {
  return (req, res, next) => {
    const url = req.url || '/'
    const queryIndex = url.indexOf('?')
    const pathname = queryIndex === -1 ? url : url.slice(0, queryIndex)

    if (pathname !== '/' && !pathname.endsWith('/') && !pathname.includes('.')) {
      const routeName = pathname.replace(/^\/+/, '')
      const builtIndex = resolve(projectDir, 'dist', routeName, 'index.html')
      if (existsSync(builtIndex)) {
        res.statusCode = 200
        res.setHeader('Content-Type', 'text/html')
        res.end(readFileSync(builtIndex, 'utf8'))
        return
      }
    }
    next()
  }
}

function routeMiddleware(): Connect.NextHandleFunction {
  return (req, _res, next) => {
    const url = req.url || '/'
    const queryIndex = url.indexOf('?')
    const pathname = queryIndex === -1 ? url : url.slice(0, queryIndex)
    const query = queryIndex === -1 ? '' : url.slice(queryIndex)

    if (pathname !== '/' && !pathname.endsWith('/') && !pathname.includes('.')) {
      const routeName = pathname.replace(/^\/+/, '')
      const sourceIndex = resolve(siteRoot, routeName, 'index.html')
      if (existsSync(sourceIndex)) {
        req.url = `/${routeName}/index.html${query}`
      }
    }
    next()
  }
}

function goTemplatePreviewPlugin(): Plugin {
  return {
    name: 'go-template-preview-entries',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        const legacyEntry = /<script\b(?=[^>]*\bsrc=["']\/static\/js\/(?:pwa|app)\.js["'])[^>]*>\s*<\/script>/i
        const hadLegacyEntries = legacyEntry.test(html)
        const cleaned = html.replace(/<script\b(?=[^>]*\bsrc=["']\/static\/js\/(?:pwa|app)\.js["'])[^>]*>\s*<\/script>/gi, '')
        if (!hadLegacyEntries || /<script\b(?=[^>]*\bsrc=["']\/src\/main\.ts["'])/i.test(cleaned)) return cleaned
        return cleaned.replace('</body>', '    <script type="module" src="/src/main.ts"></script>\n</body>')
      },
    },
    closeBundle() {
      cpSync(resolve(siteRoot, 'static'), resolve(projectDir, 'dist', 'static'), { recursive: true })
      cpSync(resolve(siteRoot, 'static', 'sw.js'), resolve(projectDir, 'dist', 'sw.js'))
    },
  }
}

export default defineConfig({
  root: siteRoot,
  publicDir: false,
  plugins: [sharedLayoutPlugin(), goTemplatePreviewPlugin()],
  build: {
    outDir: '../dist',
    emptyOutDir: true,
    rollupOptions: {
      input: htmlInputs(siteRoot),
    },
  },
  server: {
    port: 5173,
  },
  configureServer(server) {
    server.middlewares.use(routeMiddleware())
  },
  configurePreviewServer(server) {
    server.middlewares.use(previewRouteMiddleware())
  },
})
