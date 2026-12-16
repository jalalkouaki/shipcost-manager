import fs from 'node:fs'
import path from 'node:path'
import { createRequire } from 'node:module'
import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

const require = createRequire(import.meta.url)
const passcodeStore = require('./server-manager/passcodeStore.cjs')

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;')
}

function getManagerConfig(): {
  websiteTitle?: string
  defaultCurrency?: string
  defaultLanguage?: string
  lockWebApp?: boolean
  updatedAt?: string
} {
  try {
    const configPath = path.resolve(import.meta.dirname, 'server-manager/config.json')
    if (fs.existsSync(configPath)) {
      return JSON.parse(fs.readFileSync(configPath, 'utf8')) || {}
    }
  } catch {
    // Fall back to defaults
  }
  return {}
}

function getConfiguredAppTitle(): string {
  const title = typeof getManagerConfig().websiteTitle === 'string'
    ? getManagerConfig().websiteTitle!.trim()
    : ''
  if (title) return title
  return process.env.VITE_APP_TITLE?.trim() || 'ShipCost Optimizer'
}

function attachPasscodeMiddleware(middlewares: ViteDevServer['middlewares'] | PreviewServer['middlewares']) {
  middlewares.use('/__passcode/status', (_req, res) => {
    const cfg = getManagerConfig()
    const required = passcodeStore.hasPasscode() && cfg.lockWebApp !== false
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({ required }))
  })

  middlewares.use('/__app-config', (_req, res) => {
    const cfg = getManagerConfig()
    res.setHeader('Content-Type', 'application/json')
    res.end(JSON.stringify({
      defaultCurrency: cfg.defaultCurrency || 'MAD',
      defaultLanguage: cfg.defaultLanguage || 'en',
      updatedAt: cfg.updatedAt || '',
    }))
  })

  middlewares.use('/__passcode/verify', (req, res) => {
    if (req.method !== 'POST') {
      res.statusCode = 405
      res.setHeader('Content-Type', 'application/json')
      res.end(JSON.stringify({ error: 'Method not allowed' }))
      return
    }
    let body = ''
    req.on('data', (chunk: Buffer) => {
      if (body.length < 4096) body += chunk.toString('utf8')
    })
    req.on('end', () => {
      try {
        const parsed = JSON.parse(body || '{}')
        const valid = passcodeStore.verifyPasscode(parsed.passcode)
        res.statusCode = valid ? 200 : 401
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ valid }))
      } catch {
        res.statusCode = 400
        res.setHeader('Content-Type', 'application/json')
        res.end(JSON.stringify({ valid: false }))
      }
    })
  })
}

// https://vite.dev/config/
export default defineConfig({
  build: {
    rolldownOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react/') || id.includes('node_modules/react-dom/')) {
            return 'react-vendor'
          }
          if (id.includes('node_modules/i18next') || id.includes('node_modules/react-i18next')) {
            return 'i18n-vendor'
          }
        },
      },
    },
  },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'default-app-title',
      transformIndexHtml: {
        order: 'post',
        handler(html) {
          const title = escapeHtml(getConfiguredAppTitle())
          return html
            .replace(/%VITE_APP_TITLE%/g, title)
            .replace(/<title>.*?<\/title>/, `<title>${title}</title>`)
        },
      },
    },
    {
      name: 'passcode-gate-middleware',
      configureServer(server) {
        attachPasscodeMiddleware(server.middlewares)
      },
      configurePreviewServer(server) {
        attachPasscodeMiddleware(server.middlewares)
      },
    },
  ],
})
