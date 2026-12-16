import { describe, it, after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { spawn, type ChildProcess } from 'node:child_process';
import path from 'node:path';

const require = createRequire(import.meta.url);
const { isViteResponse } = require('../server-manager/readiness.cjs');
const { webAppStore } = require('../server-manager/passcodeStore.cjs');

describe('Server Manager Readiness & Passcode Store', () => {
  it('identifies ShipCost Vite responses and rejects unrelated services on the port', () => {
    const validBody = `
      <html>
        <head>
          <meta name="shipcost-optimizer" content="shipcost-manager" />
          <script type="module" src="/@vite/client"></script>
        </head>
      </html>
    `;
    assert.equal(isViteResponse(200, { 'content-type': 'text/html; charset=utf-8' }, validBody), true);
    assert.equal(isViteResponse(404, { 'content-type': 'text/html' }, validBody), false);
    assert.equal(isViteResponse(200, { 'content-type': 'application/json' }, validBody), false);
    assert.equal(
      isViteResponse(200, { 'content-type': 'text/html' }, '<script src="/@vite/client"></script>'),
      false,
    );
  });

  it('encrypts, verifies, and clears passcodes with AES-256-GCM without leaving test artifacts', () => {
    const hadEnc = fs.existsSync(webAppStore.PASSCODE_FILE);
    const hadKey = fs.existsSync(webAppStore.KEY_FILE);
    const prevEnc = hadEnc ? fs.readFileSync(webAppStore.PASSCODE_FILE) : null;
    const prevKey = hadKey ? fs.readFileSync(webAppStore.KEY_FILE) : null;

    try {
      assert.throws(() => webAppStore.savePasscode('   '), /cannot be empty/);
      webAppStore.savePasscode('shipcost-qa-2026');
      assert.equal(webAppStore.hasPasscode(), true);
      assert.equal(webAppStore.verifyPasscode('shipcost-qa-2026'), true);
      assert.equal(webAppStore.verifyPasscode('wrong-passcode'), false);

      webAppStore.clearPasscode();
      assert.equal(webAppStore.hasPasscode(), false);
    } finally {
      if (prevEnc !== null) fs.writeFileSync(webAppStore.PASSCODE_FILE, prevEnc);
      else if (fs.existsSync(webAppStore.PASSCODE_FILE)) fs.unlinkSync(webAppStore.PASSCODE_FILE);

      if (prevKey !== null) fs.writeFileSync(webAppStore.KEY_FILE, prevKey);
      else if (fs.existsSync(webAppStore.KEY_FILE)) fs.unlinkSync(webAppStore.KEY_FILE);
    }
  });
});

describe('Server Manager HTTP Security & Endpoints', () => {
  let proc: ChildProcess | null = null;
  const testPort = 9198;

  after(() => {
    if (proc && !proc.killed) {
      proc.kill('SIGTERM');
    }
  });

  it('serves dashboard with security headers, reports /status, and blocks cross-origin POSTs', async () => {
    const serverPath = path.resolve(import.meta.dirname, '../server-manager/server.js');
    proc = spawn('node', [serverPath], {
      env: { ...process.env, PORT: String(testPort) },
      stdio: 'ignore',
    });

    // Wait for server to listen
    let ready = false;
    for (let i = 0; i < 30; i++) {
      try {
        const res = await fetch(`http://127.0.0.1:${testPort}/status`);
        if (res.ok) {
          ready = true;
          break;
        }
      } catch {
        // retry
      }
      await new Promise((r) => setTimeout(r, 100));
    }
    assert.equal(ready, true, 'Server manager failed to start on test port');

    const homeRes = await fetch(`http://127.0.0.1:${testPort}/`);
    assert.equal(homeRes.status, 200);
    assert.equal(homeRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(homeRes.headers.get('x-frame-options'), 'DENY');
    assert.ok(homeRes.headers.get('content-security-policy')?.includes("frame-ancestors 'none'"));

    const statusRes = await fetch(`http://127.0.0.1:${testPort}/status`);
    assert.equal(statusRes.status, 200);
    const statusJson = (await statusRes.json()) as { status?: string; defaultCurrency?: string };
    assert.ok(typeof statusJson.status === 'string');
    assert.equal(statusJson.defaultCurrency, 'MAD');

    // Cross-origin POST rejection
    const csrfRes = await fetch(`http://127.0.0.1:${testPort}/save-settings`, {
      method: 'POST',
      headers: {
        Origin: 'https://evil.example',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ websiteTitle: 'Hacked' }),
    });
    assert.equal(csrfRes.status, 403);
  });
});
