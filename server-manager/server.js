const express = require('express');
const cors = require('cors');
const crypto = require('crypto');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { inspectVitePort } = require('./readiness.cjs');
const { webAppStore, employerStore } = require('./passcodeStore.cjs');

const app = express();
const PORT = process.env.PORT || 9000;

function escapeHtml(str) {
  if (typeof str !== 'string') return '';
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

// Security headers
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Content-Security-Policy', "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; connect-src 'self'; img-src 'self' data:; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
  next();
});

const allowedOrigins = new Set([
  'http://localhost:9000',
  'http://127.0.0.1:9000',
  'http://localhost:5173',
  'http://127.0.0.1:5173'
]);
allowedOrigins.add(`http://localhost:${PORT}`);
allowedOrigins.add(`http://127.0.0.1:${PORT}`);

app.use(cors({
  origin: (origin, callback) => {
    callback(null, !origin || allowedOrigins.has(origin));
  }
}));

app.use((req, res, next) => {
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(req.method)) {
    const origin = req.get('Origin');
    if (origin && !allowedOrigins.has(origin)) {
      return res.status(403).json({ error: 'Cross-origin control requests are not allowed.' });
    }
  }
  next();
});

app.use(express.json({ limit: '16kb' }));

const CONFIG_PATH = path.join(__dirname, 'config.json');
const PARENT_DIR = path.join(__dirname, '..');

const DEFAULT_CONFIG = {
  websiteTitle: 'ShipCost Optimizer',
  appPort: 5173,
  defaultCurrency: 'MAD',
  defaultLanguage: 'en',
  lockWebApp: true,
  autoStartWebApp: false,
};

let config = { ...DEFAULT_CONFIG };
if (fs.existsSync(CONFIG_PATH)) {
  try {
    config = { ...DEFAULT_CONFIG, ...JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8')) };
  } catch {
    console.error('Error reading config.json, using defaults.');
  }
} else {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

function persistConfig() {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

const unlockTokens = new Set();

function isAuthorized(req) {
  if (!employerStore.hasPasscode()) return true;
  const token = req.get('X-Manager-Token');
  return Boolean(token && unlockTokens.has(token));
}

let childProcess = null;
let childStatus = 'stopped';
let childError = '';
let lastMessage = '';

function getValidPort(port) {
  const num = Number(port);
  return Number.isInteger(num) && num >= 1024 && num <= 65535 ? num : 5173;
}

function startServer(title) {
  if (childProcess) return false;

  const home = process.env.HOME || '';
  const extraPaths = [
    path.join(home, '.nodejs', 'bin'),
    path.join(home, '.local', 'bin'),
    '/usr/local/bin'
  ].join(path.delimiter);
  const fullPath = `${extraPaths}${path.delimiter}${process.env.PATH || ''}`;

  const env = {
    ...process.env,
    PATH: fullPath,
    VITE_APP_TITLE: title || config.websiteTitle
  };

  const port = getValidPort(config.appPort);
  const args = port === 5173 ? ['run', 'dev'] : ['run', 'dev', '--', '--port', String(port)];
  const isWindows = process.platform === 'win32';
  const proc = spawn('npm', args, {
    cwd: PARENT_DIR,
    env,
    shell: isWindows,
    detached: !isWindows,
    stdio: ['ignore', 'ignore', 'ignore'],
  });

  childProcess = proc;
  childStatus = 'starting';
  childError = '';
  proc.on('exit', (code, signal) => {
    if (childProcess === proc) {
      childProcess = null;
      childStatus = childStatus === 'stopping' || code === 0 ? 'stopped' : 'error';
      if (childStatus === 'error') childError = `The web app stopped (code ${code ?? signal ?? 'unknown'}).`;
    }
  });
  proc.on('error', (err) => {
    if (childProcess === proc) {
      childProcess = null;
      childStatus = 'error';
      childError = `Could not start the web app: ${err.message}`;
    }
  });

  return true;
}

function stopServer() {
  const proc = childProcess;
  if (!proc) return Promise.resolve(false);
  childStatus = 'stopping';
  return new Promise((resolve) => {
    let settled = false;
    const finish = () => {
      if (settled) return;
      settled = true;
      if (childProcess === proc) {
        childProcess = null;
        childStatus = 'stopped';
      }
      resolve(true);
    };
    proc.once('exit', finish);
    if (process.platform === 'win32') {
      execFile('taskkill', ['/pid', String(proc.pid), '/T', '/F'], () => finish());
    } else {
      try { process.kill(-proc.pid, 'SIGTERM'); } catch { try { proc.kill('SIGTERM'); } catch { finish(); } }
      const killTimer = setTimeout(() => {
        if (proc.exitCode === null) {
          try { process.kill(-proc.pid, 'SIGKILL'); } catch { try { proc.kill('SIGKILL'); } catch {} }
        }
        finish();
      }, 2500);
      killTimer.unref();
    }
  });
}

app.get('/status', async (req, res) => {
  const port = getValidPort(config.appPort);
  const portState = await inspectVitePort({ port });
  const ready = portState.ready;
  if (childProcess && ready) childStatus = 'online';
  else if (childProcess && childStatus === 'online') childStatus = 'starting';
  const portConflict = portState.responding && !ready && !childProcess;
  const status = ready ? 'online' : portConflict ? 'error' : childStatus;
  res.json({
    running: ready,
    managed: !!childProcess,
    status,
    url: ready ? `http://localhost:${port}` : null,
    title: config.websiteTitle,
    appPort: port,
    defaultCurrency: config.defaultCurrency,
    defaultLanguage: config.defaultLanguage,
    lockWebApp: config.lockWebApp !== false,
    autoStartWebApp: Boolean(config.autoStartWebApp),
    employerPasscodeEnabled: employerStore.hasPasscode(),
    passcodeEnabled: webAppStore.hasPasscode(),
    settingsUnlocked: isAuthorized(req),
    message: lastMessage,
    error: portConflict ? `Port ${port} is occupied by another local service, not the ShipCost app.` : childError,
  });
  if (lastMessage) lastMessage = '';
});

app.post('/unlock-settings', (req, res) => {
  const { passcode } = req.body || {};
  if (!employerStore.hasPasscode()) {
    return res.json({ unlocked: true, token: null });
  }
  if (!employerStore.verifyPasscode(passcode)) {
    return res.status(401).json({ error: 'Incorrect employer passcode.' });
  }
  const token = crypto.randomBytes(24).toString('hex');
  unlockTokens.add(token);
  res.json({ unlocked: true, token });
});

app.post('/lock-settings', (req, res) => {
  const token = req.get('X-Manager-Token');
  if (token) unlockTokens.delete(token);
  res.json({ locked: true });
});

app.post('/start', async (req, res) => {
  const port = getValidPort(config.appPort);
  if (!childProcess) {
    const portState = await inspectVitePort({ port });
    if (portState.ready) {
      return res.status(409).json({ success: false, message: `The ShipCost app is already responding on localhost:${port}.` });
    }
    if (portState.responding) {
      return res.status(409).json({ success: false, message: `Port ${port} is occupied by another local service. Stop it or configure another port before starting ShipCost.` });
    }
  }
  if (childProcess) {
    return res.status(409).json({ success: false, message: 'The web app is already starting or running.' });
  }
  if (!startServer()) return res.status(500).json({ success: false, message: 'Could not start the web app.' });
  lastMessage = 'Web app startup requested.';
  res.status(202).json({ success: true, message: lastMessage });
});

app.post('/stop', async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ success: false, message: 'Unlock critical settings with the employer passcode before stopping the server.' });
  }
  if (!childProcess) return res.status(409).json({ success: false, message: 'The web app is not running.' });
  await stopServer();
  lastMessage = 'Web app stopped.';
  res.json({ success: true, message: lastMessage });
});

app.post('/save-settings', async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unlock critical settings with the employer passcode first.' });
  }

  const body = req.body || {};
  const cleanTitle = typeof body.websiteTitle === 'string'
    ? body.websiteTitle.trim().replace(/[\r\n\t]/g, '').slice(0, 100)
    : config.websiteTitle;
  if (!cleanTitle) {
    return res.status(400).json({ error: 'Application title cannot be empty.' });
  }

  const portNum = Number(body.appPort ?? config.appPort);
  if (!Number.isInteger(portNum) || portNum < 1024 || portNum > 65535) {
    return res.status(400).json({ error: 'Web app port must be an integer between 1024 and 65535.' });
  }

  const allowedCurrencies = new Set(['MAD', '$', '€', 'SAR', 'AED', '£', '¥', 'CHF']);
  const nextCurrency = allowedCurrencies.has(body.defaultCurrency) ? body.defaultCurrency : config.defaultCurrency;

  const allowedLanguages = new Set(['en', 'ar', 'fr', 'es', 'zh-CN', 'de', 'pt-BR']);
  const nextLanguage = allowedLanguages.has(body.defaultLanguage) ? body.defaultLanguage : config.defaultLanguage;

  const nextLockWebApp = body.lockWebApp !== undefined ? Boolean(body.lockWebApp) : (config.lockWebApp !== false);
  const nextAutoStart = body.autoStartWebApp !== undefined ? Boolean(body.autoStartWebApp) : Boolean(config.autoStartWebApp);

  const portChanged = portNum !== config.appPort;
  const titleChanged = cleanTitle !== config.websiteTitle;
  const currencyChanged = nextCurrency !== config.defaultCurrency;
  const languageChanged = nextLanguage !== config.defaultLanguage;
  const lockWebAppChanged = nextLockWebApp !== (config.lockWebApp !== false);
  const autoStartChanged = nextAutoStart !== Boolean(config.autoStartWebApp);

  const hasChanges = portChanged || titleChanged || currencyChanged || languageChanged || lockWebAppChanged || autoStartChanged;

  if (!hasChanges) {
    lastMessage = 'No changes detected. Current configuration remains unchanged.';
    return res.json({ success: true, changed: false, message: lastMessage });
  }

  config = {
    ...config,
    websiteTitle: cleanTitle,
    appPort: portNum,
    defaultCurrency: nextCurrency,
    defaultLanguage: nextLanguage,
    lockWebApp: nextLockWebApp,
    autoStartWebApp: nextAutoStart,
    updatedAt: new Date().toISOString(),
  };
  persistConfig();

  if (childProcess && (portChanged || titleChanged)) {
    await stopServer();
    startServer(cleanTitle);
    lastMessage = 'Changes applied successfully. Web app is restarting with your updated configuration.';
    return res.status(202).json({ success: true, changed: true, message: lastMessage });
  }

  const portState = await inspectVitePort({ port: config.appPort });
  if (nextAutoStart && !childProcess && !portState.responding) {
    startServer(cleanTitle);
    lastMessage = 'Changes applied successfully. Auto-starting web app now.';
    return res.status(202).json({ success: true, changed: true, message: lastMessage });
  }

  lastMessage = portState.ready
    ? 'Changes applied successfully. Refresh the web app tab to see the updated settings.'
    : 'Changes applied successfully.';
  res.json({ success: true, changed: true, message: lastMessage });
});

app.post('/set-title', async (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unlock critical settings with the employer passcode first.' });
  }
  const { title } = req.body;
  if (!title || typeof title !== 'string') {
    return res.status(400).json({ error: 'Title is required and must be a string' });
  }

  const cleanTitle = title.trim().replace(/[\r\n\t]/g, '').slice(0, 100);
  if (!cleanTitle) {
    return res.status(400).json({ error: 'Title cannot be empty' });
  }

  config.websiteTitle = cleanTitle;
  persistConfig();

  if (childProcess) {
    await stopServer();
    startServer(cleanTitle);
    lastMessage = 'Title saved. Web app restarting.';
    res.status(202).json({ success: true, message: lastMessage });
  } else {
    const portState = await inspectVitePort({ port: getValidPort(config.appPort) });
    lastMessage = portState.ready
      ? 'Title saved. Refresh the web app tab to see the updated title.'
      : 'Title updated. Start the server to see changes.';
    res.json({ success: true, message: lastMessage });
  }
});

app.get('/passcode-status', (req, res) => {
  res.json({ required: webAppStore.hasPasscode() && config.lockWebApp !== false });
});

app.post('/verify-passcode', (req, res) => {
  const { passcode } = req.body || {};
  const valid = webAppStore.verifyPasscode(passcode);
  res.status(valid ? 200 : 401).json({ valid });
});

app.post('/set-employer-passcode', (req, res) => {
  const { passcode, currentPasscode, clear } = req.body || {};

  if (employerStore.hasPasscode()) {
    if (typeof currentPasscode !== 'string' || !currentPasscode.trim()) {
      return res.status(401).json({ error: 'Please enter your current employer passcode to make changes.' });
    }
    if (!employerStore.verifyPasscode(currentPasscode)) {
      return res.status(401).json({ error: 'The current employer passcode is incorrect. Passcode was not changed.' });
    }
  }

  if (clear || (typeof passcode === 'string' && passcode.trim() === '')) {
    employerStore.clearPasscode();
    unlockTokens.clear();
    lastMessage = 'Employer passcode removed.';
    return res.json({ success: true, employerPasscodeEnabled: false, message: lastMessage });
  }
  if (typeof passcode !== 'string' || !passcode.trim()) {
    return res.status(400).json({ error: 'Employer passcode is required and must be a string' });
  }
  try {
    employerStore.savePasscode(passcode);
    unlockTokens.clear();
    lastMessage = 'Employer passcode saved for Service Manager settings.';
    res.json({ success: true, employerPasscodeEnabled: true, message: lastMessage });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save employer passcode.' });
  }
});

app.post('/set-passcode', (req, res) => {
  if (!isAuthorized(req)) {
    return res.status(401).json({ error: 'Unlock critical settings with the employer passcode first.' });
  }
  const { passcode, currentPasscode, clear } = req.body || {};

  if (webAppStore.hasPasscode()) {
    if (typeof currentPasscode !== 'string' || !currentPasscode.trim()) {
      return res.status(401).json({ error: 'Please enter the current web app passcode to make changes.' });
    }
    if (!webAppStore.verifyPasscode(currentPasscode)) {
      return res.status(401).json({ error: 'The current web app passcode is incorrect. Passcode was not changed.' });
    }
  }

  if (clear || (typeof passcode === 'string' && passcode.trim() === '')) {
    webAppStore.clearPasscode();
    lastMessage = 'Web app passcode removed.';
    return res.json({ success: true, passcodeEnabled: false, message: lastMessage });
  }
  if (typeof passcode !== 'string' || !passcode.trim()) {
    return res.status(400).json({ error: 'Passcode is required and must be a string' });
  }
  try {
    webAppStore.savePasscode(passcode);
    lastMessage = 'Web app passcode saved and encrypted.';
    res.json({ success: true, passcodeEnabled: true, message: lastMessage });
  } catch (err) {
    res.status(400).json({ error: err.message || 'Could not save passcode.' });
  }
});

app.get('/', (req, res) => {
  const lockedByDefault = employerStore.hasPasscode();
  const webAppLockedByDefault = webAppStore.hasPasscode();
  res.send(`
<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <meta name="theme-color" content="#f3f5f8">
  <title>Local Service Manager | ShipCost Optimizer</title>
  <style>
    :root {
      color-scheme: light;
      --canvas: #f3f5f8;
      --surface: #ffffff;
      --surface-subtle: #f8fafc;
      --ink: #172b4d;
      --muted: #667085;
      --border: #dce2ea;
      --brand: #2457a6;
      --brand-hover: #1b478d;
      --success: #17835d;
      --success-bg: #edf7f2;
      --danger: #b42318;
      --danger-bg: #fdf1f0;
      --warning: #a15c00;
    }
    * { box-sizing: border-box; }
    body {
      margin: 0; min-height: 100vh; padding: 40px 20px;
      background: var(--canvas); color: var(--ink);
      font: 15px/1.5 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .shell { width: min(100%, 760px); margin: 0 auto; }
    .card {
      background: var(--surface); border: 1px solid var(--border);
      border-top: 3px solid var(--brand); border-radius: 14px;
      padding: 32px; box-shadow: 0 8px 24px rgba(23, 43, 77, 0.06);
    }
    .header {
      display: flex; justify-content: space-between; align-items: center;
      gap: 18px; margin-bottom: 24px; padding-bottom: 20px;
      border-bottom: 1px solid var(--border);
    }
    .identity { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .mark {
      width: 42px; height: 42px; display: grid; place-items: center; flex: 0 0 auto;
      border-radius: 10px; background: #eaf0f9; color: var(--brand);
      font-size: 13px; font-weight: 800; letter-spacing: .04em;
    }
    .eyebrow { margin: 0 0 2px; color: var(--muted); font-size: 11px; font-weight: 700; letter-spacing: .09em; text-transform: uppercase; }
    h1 { margin: 0; font-size: 21px; line-height: 1.25; font-weight: 700; letter-spacing: -.02em; }
    .subtitle { margin: 4px 0 0; color: var(--muted); font-size: 13px; }
    .badge {
      display: inline-flex; align-items: center; gap: 8px; flex: 0 0 auto;
      padding: 7px 11px; border: 1px solid var(--border); border-radius: 999px;
      background: var(--surface-subtle); color: var(--muted); font-size: 12px; font-weight: 700;
    }
    .badge[data-status="online"] { background: var(--success-bg); border-color: #c9e7d8; color: var(--success); }
    .badge[data-status="error"] { background: var(--danger-bg); border-color: #f2d0cd; color: var(--danger); }
    .badge[data-status="starting"], .badge[data-status="stopping"] { background: #fff7e8; border-color: #f1dfb7; color: var(--warning); }
    .badge-dot { width: 8px; height: 8px; border-radius: 50%; background: #98a2b3; }
    .badge[data-status="online"] .badge-dot { background: var(--success); }
    .badge[data-status="error"] .badge-dot { background: var(--danger); }
    .badge[data-status="starting"] .badge-dot, .badge[data-status="stopping"] .badge-dot { background: var(--warning); }
    .section { margin: 0 0 24px; }
    .section-header { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 12px; }
    .section-title { margin: 0; font-size: 14px; font-weight: 700; }
    label { display: block; margin: 0 0 6px; color: var(--ink); font-size: 12px; font-weight: 700; }
    .hint { margin: 6px 0 0; color: var(--muted); font-size: 12px; }
    .input-group { display: flex; gap: 10px; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
    input[type="text"], input[type="password"], input[type="number"], select {
      width: 100%; min-width: 0; height: 40px; padding: 0 12px;
      border: 1px solid var(--border); border-radius: 8px; background: #fff;
      color: var(--ink); font: inherit; font-size: 14px; outline: none;
    }
    input:focus, select:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(36,87,166,.12); }
    input:disabled, select:disabled { background: #eef2f6; color: var(--muted); cursor: not-allowed; }
    .checkbox-row { display: flex; align-items: center; gap: 8px; margin-top: 12px; font-size: 13px; color: var(--ink); font-weight: 500; cursor: pointer; }
    .checkbox-row input { width: 16px; height: 16px; accent-color: var(--brand); cursor: pointer; }
    button {
      min-height: 40px; padding: 0 15px; border: 1px solid transparent; border-radius: 8px;
      font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
      transition: background-color .15s ease, border-color .15s ease, color .15s ease;
    }
    button:focus-visible { outline: 3px solid rgba(36,87,166,.24); outline-offset: 2px; }
    button:disabled { opacity: .48; cursor: not-allowed; }
    .btn-sm { min-height: 32px; padding: 0 12px; font-size: 12px; }
    .btn-primary { background: var(--brand); color: white; }
    .btn-primary:hover:not(:disabled) { background: var(--brand-hover); }
    .btn-success { background: var(--success); color: white; }
    .btn-success:hover:not(:disabled) { background: #116b4b; }
    .btn-danger { background: white; border-color: #e6c2bf; color: var(--danger); }
    .btn-danger:hover:not(:disabled) { background: var(--danger-bg); }
    .btn-outline { background: white; border-color: var(--border); color: var(--ink); }
    .btn-outline:hover:not(:disabled) { background: var(--surface-subtle); }
    .service-summary { padding: 18px; border: 1px solid var(--border); border-radius: 10px; background: var(--surface-subtle); }
    .service-summary p { margin: 0; color: var(--muted); font-size: 13px; }
    .url-box { display: flex; align-items: center; justify-content: space-between; gap: 12px; margin-top: 12px; padding: 10px 12px; border: 1px solid var(--border); border-radius: 8px; background: white; }
    .url-box a { overflow-wrap: anywhere; color: var(--brand); font: 13px ui-monospace, SFMono-Regular, Consolas, monospace; text-decoration: none; }
    .url-box a:hover { text-decoration: underline; }
    .actions { display: flex; gap: 10px; margin-top: 16px; }
    .actions button { flex: 1; }
    .lock-banner {
      display: flex; align-items: center; justify-content: space-between; gap: 12px;
      padding: 10px 14px; border-radius: 10px; margin-bottom: 14px;
      border: 1px solid var(--border); background: var(--surface-subtle); font-size: 12px;
    }
    .lock-banner[data-unlocked="false"] { background: #fff7e8; border-color: #f1dfb7; color: var(--warning); }
    .lock-banner[data-unlocked="true"] { background: var(--success-bg); border-color: #c9e7d8; color: var(--success); }
    #messageBox { min-height: 22px; margin-top: 14px; color: var(--muted); font-size: 12px; }
    #messageBox.error { color: var(--danger); }
    .footer { margin: 14px 0 0; color: var(--muted); font-size: 11px; text-align: center; }
    .modal-backdrop {
      position: fixed; inset: 0; z-index: 50; display: grid; place-items: center; padding: 16px;
      background: rgba(15, 23, 42, 0.55); backdrop-filter: blur(3px);
    }
    .modal-backdrop[hidden] { display: none; }
    .modal-card {
      width: min(100%, 440px); background: var(--surface); border: 1px solid var(--border);
      border-radius: 14px; padding: 24px; box-shadow: 0 20px 40px rgba(15, 23, 42, 0.22);
    }
    .modal-title { margin: 0 0 6px; font-size: 16px; font-weight: 700; }
    .modal-desc { margin: 0 0 16px; color: var(--muted); font-size: 13px; }
    .modal-actions { display: flex; justify-content: flex-end; gap: 8px; margin-top: 16px; }
    .link-btn {
      background: none; border: none; padding: 4px 0; min-height: auto; color: var(--brand);
      font-size: 12px; font-weight: 600; cursor: pointer; text-decoration: underline;
    }
    .it-notice {
      margin-top: 12px; padding: 12px; border-radius: 8px; border: 1px solid #c9d8f0;
      background: #f4f7fc; color: var(--ink); font-size: 12px; line-height: 1.5;
    }
    .it-notice[hidden] { display: none; }
    .modal-error { margin-top: 8px; color: var(--danger); font-size: 12px; font-weight: 600; min-height: 18px; }
    @media (max-width: 600px) {
      body { padding: 20px 12px; }
      .card { padding: 22px 18px; }
      .header, .lock-banner { align-items: flex-start; flex-direction: column; }
      .actions, .input-group, .grid-2 { flex-direction: column; grid-template-columns: 1fr; }
      .url-box { align-items: stretch; flex-direction: column; }
    }
  </style>
</head>
<body>
  <main class="shell card">
    <div class="header">
      <div class="identity">
        <div class="mark" aria-hidden="true">SC</div>
        <div>
          <p class="eyebrow">ShipCost Optimizer</p>
          <h1>Local service manager</h1>
          <p class="subtitle">Start, monitor, and configure the local web application.</p>
        </div>
      </div>
      <div id="statusBadge" class="badge" data-status="stopped" role="status" aria-live="polite"><span class="badge-dot" aria-hidden="true"></span><span id="statusText">Stopped</span></div>
    </div>

    <section class="section" aria-labelledby="serviceHeading">
      <h2 id="serviceHeading" class="section-title" style="margin-bottom: 12px;">Web application</h2>
      <div class="service-summary">
        <p id="serviceDescription">The application runs on this computer and is available only from localhost.</p>
        <div class="url-box" id="urlSection" hidden>
          <a id="urlText" href="http://127.0.0.1:${getValidPort(config.appPort)}">http://127.0.0.1:${getValidPort(config.appPort)}</a>
          <button class="btn-outline btn-sm" type="button" id="copyBtn">Copy address</button>
        </div>
      </div>
      <div class="actions">
        <button id="startBtn" class="btn-success" type="button">Start web app</button>
        <button id="stopBtn" class="btn-danger" type="button" disabled>Stop web app</button>
      </div>
    </section>

    <section class="section" aria-labelledby="settingsHeading">
      <div class="section-header">
        <h2 id="settingsHeading" class="section-title">Critical application settings</h2>
      </div>

      <div id="lockBanner" class="lock-banner" data-unlocked="${lockedByDefault ? 'false' : 'true'}" ${lockedByDefault ? '' : 'hidden'}>
        <span id="lockBannerText"><strong>Protected:</strong> Unlock with employer passcode to edit critical settings.</span>
        <button type="button" id="unlockToggleBtn" class="btn-outline btn-sm">Unlock settings</button>
      </div>

      <label for="titleInput">Application title</label>
      <input type="text" id="titleInput" value="${escapeHtml(config.websiteTitle)}" ${lockedByDefault ? 'disabled' : ''}>

      <div class="grid-2">
        <div>
          <label for="portInput">Web app port (1024–65535)</label>
          <input type="number" id="portInput" min="1024" max="65535" value="${getValidPort(config.appPort)}" ${lockedByDefault ? 'disabled' : ''}>
        </div>
        <div>
          <label for="currencySelect">Default currency</label>
          <select id="currencySelect" ${lockedByDefault ? 'disabled' : ''}>
            <option value="MAD" ${config.defaultCurrency === 'MAD' ? 'selected' : ''}>MAD – Moroccan Dirham</option>
            <option value="$" ${config.defaultCurrency === '$' ? 'selected' : ''}>$ – US Dollar</option>
            <option value="€" ${config.defaultCurrency === '€' ? 'selected' : ''}>€ – Euro</option>
            <option value="SAR" ${config.defaultCurrency === 'SAR' ? 'selected' : ''}>SAR – Saudi Riyal</option>
            <option value="AED" ${config.defaultCurrency === 'AED' ? 'selected' : ''}>AED – UAE Dirham</option>
            <option value="£" ${config.defaultCurrency === '£' ? 'selected' : ''}>£ – British Pound</option>
            <option value="¥" ${config.defaultCurrency === '¥' ? 'selected' : ''}>¥ – Japanese Yen</option>
            <option value="CHF" ${config.defaultCurrency === 'CHF' ? 'selected' : ''}>CHF – Swiss Franc</option>
          </select>
        </div>
        <div>
          <label for="languageSelect">Default language</label>
          <select id="languageSelect" ${lockedByDefault ? 'disabled' : ''}>
            <option value="en" ${config.defaultLanguage === 'en' ? 'selected' : ''}>English</option>
            <option value="ar" ${config.defaultLanguage === 'ar' ? 'selected' : ''}>العربية (Arabic)</option>
            <option value="fr" ${config.defaultLanguage === 'fr' ? 'selected' : ''}>Français (French)</option>
            <option value="es" ${config.defaultLanguage === 'es' ? 'selected' : ''}>Español (Spanish)</option>
            <option value="zh-CN" ${config.defaultLanguage === 'zh-CN' ? 'selected' : ''}>简体中文 (Mandarin Chinese)</option>
            <option value="de" ${config.defaultLanguage === 'de' ? 'selected' : ''}>Deutsch (German)</option>
            <option value="pt-BR" ${config.defaultLanguage === 'pt-BR' ? 'selected' : ''}>Português (Brasil)</option>
          </select>
        </div>
      </div>

      <label class="checkbox-row">
        <input type="checkbox" id="lockWebAppToggle" ${config.lockWebApp !== false ? 'checked' : ''} ${lockedByDefault ? 'disabled' : ''}>
        <span>Require passcode when opening the web app</span>
      </label>

      <label class="checkbox-row">
        <input type="checkbox" id="autoStartToggle" ${config.autoStartWebApp ? 'checked' : ''} ${lockedByDefault ? 'disabled' : ''}>
        <span>Auto-start web app when Service Manager launches</span>
      </label>

      <div style="margin-top: 14px;">
        <button class="btn-primary" type="button" id="saveSettingsBtn" ${lockedByDefault ? 'disabled' : ''}>Save settings</button>
      </div>

      <div style="margin-top: 22px; padding-top: 18px; border-top: 1px solid var(--border);">
        <label for="passcodeInput">Web app access passcode <span id="passcodeState" style="font-weight: 600; color: var(--muted);">(${webAppLockedByDefault ? 'Enabled' : 'Not set'})</span></label>
        <div class="input-group">
          <input type="password" id="passcodeInput" placeholder="${webAppLockedByDefault ? 'Web app passcode is set' : 'Optional passcode for the web app'}" autocomplete="new-password" ${lockedByDefault || webAppLockedByDefault ? 'disabled' : ''}>
          <button class="btn-primary" type="button" id="savePasscodeBtn" ${lockedByDefault ? 'disabled' : ''}>${webAppLockedByDefault ? 'Change code' : 'Save passcode'}</button>
          <button class="btn-danger" type="button" id="clearPasscodeBtn" ${lockedByDefault || !webAppLockedByDefault ? 'disabled' : ''}>Remove</button>
        </div>
        <p class="hint">Optional passcode for employees opening the web app itself (localhost:5173). Separate from the Service Manager employer code.</p>
      </div>

      <div style="margin-top: 18px; padding-top: 18px; border-top: 1px solid var(--border);">
        <label for="employerPasscodeInput">Employer passcode (Service Manager only) <span id="employerPasscodeState" style="font-weight: 600; color: var(--muted);">(${lockedByDefault ? 'Enabled' : 'Not set'})</span></label>
        <div class="input-group">
          <input type="password" id="employerPasscodeInput" placeholder="${lockedByDefault ? 'Employer passcode is set' : 'Enter employer passcode for Service Manager'}" autocomplete="new-password" ${lockedByDefault ? 'disabled' : ''}>
          <button class="btn-primary" type="button" id="saveEmployerPasscodeBtn">${lockedByDefault ? 'Change code' : 'Save passcode'}</button>
          <button class="btn-danger" type="button" id="clearEmployerPasscodeBtn" ${lockedByDefault ? '' : 'disabled'}>Remove</button>
        </div>
        <p class="hint">Stored in an encrypted file. Protects only Service Manager settings and never locks the web app.</p>
      </div>
    </section>

    <div id="messageBox" role="status" aria-live="polite"></div>
    <p class="footer">Local control panel. No project data is sent to an external service.</p>
  </main>

  <!-- First-Time Employer Passcode Setup Modal -->
  <div id="firstTimeModal" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="firstTimeTitle">
    <div class="modal-card">
      <h2 id="firstTimeTitle" class="modal-title">First-Time Setup: Set Employer Passcode</h2>
      <p class="modal-desc">Set an employer passcode so employees cannot modify critical server ports, titles, or access settings.</p>
      <label for="setupPasscodeInput">Employer passcode</label>
      <input type="password" id="setupPasscodeInput" placeholder="Create employer passcode" autocomplete="new-password">
      <div style="margin-top: 12px;">
        <label for="setupConfirmInput">Confirm passcode</label>
        <input type="password" id="setupConfirmInput" placeholder="Re-enter passcode" autocomplete="new-password">
      </div>
      <div id="setupError" class="modal-error" role="alert"></div>
      <div class="modal-actions">
        <button type="button" id="setupSubmitBtn" class="btn-primary">Set employer passcode</button>
      </div>
    </div>
  </div>

  <!-- Verify / Change / Unlock Passcode Modal -->
  <div id="verifyModal" class="modal-backdrop" hidden role="dialog" aria-modal="true" aria-labelledby="verifyModalTitle">
    <div class="modal-card">
      <h2 id="verifyModalTitle" class="modal-title">Verify current passcode</h2>
      <p id="verifyModalDesc" class="modal-desc">Enter your existing passcode to authorize this change.</p>
      <label for="oldPasscodeInput">Current passcode</label>
      <input type="password" id="oldPasscodeInput" placeholder="Enter current passcode" autocomplete="current-password">
      <div id="newPasscodeWrapper" style="margin-top: 12px;" hidden>
        <label for="newPasscodeInput">New passcode</label>
        <input type="password" id="newPasscodeInput" placeholder="Enter new passcode" autocomplete="new-password">
      </div>
      <div id="modalError" class="modal-error" role="alert"></div>
      <div style="margin-top: 6px;">
        <button type="button" id="forgotPasscodeBtn" class="link-btn">Forgot password?</button>
      </div>
      <div id="itNotice" class="it-notice" hidden>
        <strong>IT Department Assistance Required</strong><br>
        For security reasons, existing passcodes cannot be recovered or bypassed from this panel. Please contact your IT department or system administrator to verify your identity and issue a reset or authorization code.
      </div>
      <div class="modal-actions">
        <button type="button" id="cancelVerifyBtn" class="btn-outline">Cancel</button>
        <button type="button" id="confirmVerifyBtn" class="btn-primary">Confirm</button>
      </div>
    </div>
  </div>

  <script>
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const titleInput = document.getElementById('titleInput');
    const portInput = document.getElementById('portInput');
    const currencySelect = document.getElementById('currencySelect');
    const languageSelect = document.getElementById('languageSelect');
    const lockWebAppToggle = document.getElementById('lockWebAppToggle');
    const autoStartToggle = document.getElementById('autoStartToggle');
    const saveSettingsBtn = document.getElementById('saveSettingsBtn');
    const lockBanner = document.getElementById('lockBanner');
    const lockBannerText = document.getElementById('lockBannerText');
    const unlockToggleBtn = document.getElementById('unlockToggleBtn');

    const passcodeInput = document.getElementById('passcodeInput');
    const savePasscodeBtn = document.getElementById('savePasscodeBtn');
    const clearPasscodeBtn = document.getElementById('clearPasscodeBtn');
    const passcodeState = document.getElementById('passcodeState');
    const employerPasscodeInput = document.getElementById('employerPasscodeInput');
    const saveEmployerPasscodeBtn = document.getElementById('saveEmployerPasscodeBtn');
    const clearEmployerPasscodeBtn = document.getElementById('clearEmployerPasscodeBtn');
    const employerPasscodeState = document.getElementById('employerPasscodeState');
    const urlSection = document.getElementById('urlSection');
    const urlText = document.getElementById('urlText');
    const statusBadge = document.getElementById('statusBadge');
    const statusText = document.getElementById('statusText');
    const messageBox = document.getElementById('messageBox');

    const firstTimeModal = document.getElementById('firstTimeModal');
    const setupPasscodeInput = document.getElementById('setupPasscodeInput');
    const setupConfirmInput = document.getElementById('setupConfirmInput');
    const setupError = document.getElementById('setupError');
    const setupSubmitBtn = document.getElementById('setupSubmitBtn');

    const verifyModal = document.getElementById('verifyModal');
    const verifyModalTitle = document.getElementById('verifyModalTitle');
    const verifyModalDesc = document.getElementById('verifyModalDesc');
    const oldPasscodeInput = document.getElementById('oldPasscodeInput');
    const newPasscodeWrapper = document.getElementById('newPasscodeWrapper');
    const newPasscodeInput = document.getElementById('newPasscodeInput');
    const modalError = document.getElementById('modalError');
    const itNotice = document.getElementById('itNotice');
    const forgotPasscodeBtn = document.getElementById('forgotPasscodeBtn');
    const cancelVerifyBtn = document.getElementById('cancelVerifyBtn');
    const confirmVerifyBtn = document.getElementById('confirmVerifyBtn');

    let currentState = 'stopped';
    let isEmployerPasscodeEnabled = ${lockedByDefault ? 'true' : 'false'};
    let isWebAppPasscodeEnabled = ${webAppLockedByDefault ? 'true' : 'false'};
    let isSettingsUnlocked = ${lockedByDefault ? 'false' : 'true'};
    let managerToken = sessionStorage.getItem('manager-unlock-token') || '';
    let pendingAction = null;
    let firstTimePromptShown = false;

    function authHeaders(extra = {}) {
      return managerToken ? { ...extra, 'X-Manager-Token': managerToken } : extra;
    }

    async function fetchStatus() {
      try {
        const res = await fetch('/status', { headers: authHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not read service status.');
        updateUI(data);
        if (data.message) showMessage(data.message);
        else if (data.error) showMessage(data.error, true);
      } catch (error) {
        showMessage(error.message || 'Could not connect to the service manager.', true);
      }
    }

    function updateUI(data) {
      currentState = data.status || (data.running ? 'online' : 'stopped');
      statusBadge.dataset.status = currentState;
      statusText.textContent = ({ online: 'Online', starting: 'Starting', stopping: 'Stopping', error: 'Needs attention' })[currentState] || 'Stopped';

      const locked = Boolean(data.employerPasscodeEnabled);
      const webAppLocked = Boolean(data.passcodeEnabled);
      isEmployerPasscodeEnabled = locked;
      isWebAppPasscodeEnabled = webAppLocked;
      isSettingsUnlocked = !locked || Boolean(data.settingsUnlocked);
      if (!locked || !data.settingsUnlocked) {
        if (managerToken && !data.settingsUnlocked) {
          managerToken = '';
          sessionStorage.removeItem('manager-unlock-token');
        }
      }

      startBtn.disabled = data.running || currentState === 'starting' || currentState === 'stopping';
      stopBtn.disabled = !data.managed || ['stopped', 'error', 'stopping'].includes(currentState) || !isSettingsUnlocked;

      urlSection.hidden = !data.url;
      if (data.url) { urlText.href = data.url; urlText.textContent = data.url; }

      if (document.activeElement !== titleInput && data.title) titleInput.value = data.title;
      if (document.activeElement !== portInput && data.appPort) portInput.value = data.appPort;
      if (document.activeElement !== currencySelect && data.defaultCurrency) currencySelect.value = data.defaultCurrency;
      if (document.activeElement !== languageSelect && data.defaultLanguage) languageSelect.value = data.defaultLanguage;
      if (document.activeElement !== lockWebAppToggle) lockWebAppToggle.checked = data.lockWebApp !== false;
      if (document.activeElement !== autoStartToggle) autoStartToggle.checked = Boolean(data.autoStartWebApp);

      const settingsDisabled = locked && !isSettingsUnlocked;
      [titleInput, portInput, currencySelect, languageSelect, lockWebAppToggle, autoStartToggle, saveSettingsBtn].forEach(el => {
        el.disabled = settingsDisabled;
      });

      lockBanner.hidden = !locked;
      lockBanner.dataset.unlocked = isSettingsUnlocked ? 'true' : 'false';
      lockBannerText.innerHTML = isSettingsUnlocked
        ? '<strong>Unlocked:</strong> Critical settings can be edited for this session.'
        : '<strong>Protected:</strong> Unlock with employer passcode to edit critical settings.';
      unlockToggleBtn.textContent = isSettingsUnlocked ? 'Lock settings' : 'Unlock settings';

      passcodeState.textContent = webAppLocked ? '(Enabled)' : '(Not set)';
      passcodeState.style.color = webAppLocked ? 'var(--success)' : 'var(--muted)';
      passcodeInput.disabled = settingsDisabled || webAppLocked;
      passcodeInput.placeholder = webAppLocked ? 'Web app passcode is set' : 'Optional passcode for the web app';
      if (webAppLocked) passcodeInput.value = '';
      savePasscodeBtn.disabled = settingsDisabled;
      savePasscodeBtn.textContent = webAppLocked ? 'Change code' : 'Save passcode';
      clearPasscodeBtn.disabled = settingsDisabled || !webAppLocked;

      employerPasscodeState.textContent = locked ? '(Enabled)' : '(Not set)';
      employerPasscodeState.style.color = locked ? 'var(--success)' : 'var(--muted)';
      employerPasscodeInput.disabled = locked;
      employerPasscodeInput.placeholder = locked ? 'Employer passcode is set' : 'Enter employer passcode for Service Manager';
      if (locked) employerPasscodeInput.value = '';
      saveEmployerPasscodeBtn.textContent = locked ? 'Change code' : 'Save passcode';
      clearEmployerPasscodeBtn.disabled = !locked;

      if (!locked && !firstTimePromptShown) {
        firstTimePromptShown = true;
        firstTimeModal.hidden = false;
        setTimeout(() => setupPasscodeInput.focus(), 20);
      }
    }

    async function startServer() {
      try {
        startBtn.disabled = true;
        showMessage('Starting the web application…');
        const res = await fetch('/start', { method: 'POST', headers: authHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || 'Could not start the web application.');
        showMessage(data.message);
        fetchStatus();
      } catch (error) { showMessage(error.message, true); fetchStatus(); }
    }

    async function stopServer() {
      try {
        stopBtn.disabled = true;
        showMessage('Stopping the web application…');
        const res = await fetch('/stop', { method: 'POST', headers: authHeaders() });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || 'Could not stop the web application.');
        showMessage(data.message);
        fetchStatus();
      } catch (error) { showMessage(error.message, true); fetchStatus(); }
    }

    async function saveAllSettings() {
      const payload = {
        websiteTitle: titleInput.value.trim(),
        appPort: Number(portInput.value),
        defaultCurrency: currencySelect.value,
        defaultLanguage: languageSelect.value,
        lockWebApp: lockWebAppToggle.checked,
        autoStartWebApp: autoStartToggle.checked,
      };
      try {
        const res = await fetch('/save-settings', {
          method: 'POST',
          headers: authHeaders({ 'Content-Type': 'application/json' }),
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save settings.');
        showMessage(data.message);
        fetchStatus();
      } catch (error) { showMessage(error.message, true); }
    }

    function openVerifyModal(action) {
      pendingAction = action;
      oldPasscodeInput.value = '';
      newPasscodeInput.value = '';
      modalError.textContent = '';
      itNotice.hidden = true;
      const isChange = action.type === 'change' || action.type === 'employer-change';
      newPasscodeWrapper.hidden = !isChange;
      if (action.type === 'unlock') {
        verifyModalTitle.textContent = 'Unlock critical settings';
        verifyModalDesc.textContent = 'Enter the employer passcode to edit Service Manager settings.';
      } else if (action.type === 'employer-change') {
        verifyModalTitle.textContent = 'Change employer passcode';
        verifyModalDesc.textContent = 'Enter your current employer passcode and choose a new one (Service Manager only).';
      } else if (action.type === 'employer-clear') {
        verifyModalTitle.textContent = 'Remove employer passcode';
        verifyModalDesc.textContent = 'Enter your current employer passcode to remove Service Manager lock.';
      } else if (isChange) {
        verifyModalTitle.textContent = 'Change web app passcode';
        verifyModalDesc.textContent = 'Enter the current web app passcode and choose a new passcode.';
      } else {
        verifyModalTitle.textContent = 'Remove web app passcode';
        verifyModalDesc.textContent = 'Enter the current web app passcode to remove web app lock.';
      }
      verifyModal.hidden = false;
      setTimeout(() => oldPasscodeInput.focus(), 20);
    }

    function closeVerifyModal() {
      verifyModal.hidden = true;
      pendingAction = null;
      oldPasscodeInput.value = '';
      newPasscodeInput.value = '';
      modalError.textContent = '';
      itNotice.hidden = true;
    }

    async function submitEmployerPasscodeChange(payload) {
      const res = await fetch('/set-employer-passcode', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update employer passcode.');
      managerToken = '';
      sessionStorage.removeItem('manager-unlock-token');
      employerPasscodeInput.value = '';
      showMessage(data.message);
      fetchStatus();
    }

    async function submitPasscodeChange(payload) {
      const res = await fetch('/set-passcode', {
        method: 'POST',
        headers: authHeaders({ 'Content-Type': 'application/json' }),
        body: JSON.stringify(payload)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not update web app passcode.');
      passcodeInput.value = '';
      showMessage(data.message);
      fetchStatus();
    }

    async function saveEmployerPasscode() {
      if (isEmployerPasscodeEnabled) {
        openVerifyModal({ type: 'employer-change' });
        return;
      }
      const passcode = employerPasscodeInput.value.trim();
      if (!passcode) { showMessage('Enter an employer passcode first.', true); return; }
      try {
        await submitEmployerPasscodeChange({ passcode });
      } catch (error) { showMessage(error.message, true); }
    }

    async function removeEmployerPasscode() {
      if (isEmployerPasscodeEnabled) {
        openVerifyModal({ type: 'employer-clear' });
        return;
      }
      try {
        await submitEmployerPasscodeChange({ clear: true });
      } catch (error) { showMessage(error.message, true); }
    }

    async function savePasscode() {
      if (isWebAppPasscodeEnabled) {
        openVerifyModal({ type: 'change' });
        return;
      }
      const passcode = passcodeInput.value.trim();
      if (!passcode) { showMessage('Enter a web app passcode first.', true); return; }
      try {
        await submitPasscodeChange({ passcode });
      } catch (error) { showMessage(error.message, true); }
    }

    async function removePasscode() {
      if (isWebAppPasscodeEnabled) {
        openVerifyModal({ type: 'clear' });
        return;
      }
      try {
        await submitPasscodeChange({ clear: true });
      } catch (error) { showMessage(error.message, true); }
    }

    async function confirmVerify() {
      const currentPasscode = oldPasscodeInput.value.trim();
      if (!currentPasscode) {
        modalError.textContent = 'Please enter your current passcode.';
        return;
      }
      if (!pendingAction) return;
      confirmVerifyBtn.disabled = true;
      modalError.textContent = '';
      try {
        if (pendingAction.type === 'unlock') {
          const res = await fetch('/unlock-settings', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ passcode: currentPasscode }),
          });
          const data = await res.json();
          if (!res.ok) throw new Error(data.error || 'Incorrect employer passcode.');
          managerToken = data.token || '';
          if (managerToken) sessionStorage.setItem('manager-unlock-token', managerToken);
          closeVerifyModal();
          showMessage('Critical settings unlocked for this session.');
          fetchStatus();
          return;
        }
        const isEmployerAction = pendingAction.type === 'employer-clear' || pendingAction.type === 'employer-change';
        const isClear = pendingAction.type === 'clear' || pendingAction.type === 'employer-clear';
        let payload;
        if (isClear) {
          payload = { clear: true, currentPasscode };
        } else {
          const nextPasscode = newPasscodeInput.value.trim();
          if (!nextPasscode) {
            modalError.textContent = 'Please enter a new passcode.';
            return;
          }
          payload = { passcode: nextPasscode, currentPasscode };
        }
        if (isEmployerAction) {
          await submitEmployerPasscodeChange(payload);
        } else {
          await submitPasscodeChange(payload);
        }
        closeVerifyModal();
      } catch (error) {
        modalError.textContent = error.message;
      } finally {
        confirmVerifyBtn.disabled = false;
      }
    }

    async function handleUnlockToggle() {
      if (isSettingsUnlocked) {
        await fetch('/lock-settings', { method: 'POST', headers: authHeaders() });
        managerToken = '';
        sessionStorage.removeItem('manager-unlock-token');
        showMessage('Critical settings locked.');
        fetchStatus();
      } else {
        openVerifyModal({ type: 'unlock' });
      }
    }

    async function submitFirstTimeSetup() {
      const p1 = setupPasscodeInput.value.trim();
      const p2 = setupConfirmInput.value.trim();
      if (!p1) { setupError.textContent = 'Please enter an employer passcode.'; return; }
      if (p1 !== p2) { setupError.textContent = 'Passcodes do not match.'; return; }
      setupSubmitBtn.disabled = true;
      setupError.textContent = '';
      try {
        await submitEmployerPasscodeChange({ passcode: p1 });
        firstTimeModal.hidden = true;
      } catch (error) {
        setupError.textContent = error.message;
      } finally {
        setupSubmitBtn.disabled = false;
      }
    }

    async function copyUrl() {
      try { await navigator.clipboard.writeText(urlText.href); showMessage('Application address copied.'); }
      catch { showMessage('Clipboard access is unavailable in this browser.', true); }
    }

    let messageTimer = null;
    function showMessage(msg, isError = false) {
      if (messageTimer) clearTimeout(messageTimer);
      messageBox.textContent = msg || '';
      messageBox.classList.toggle('error', isError);
      messageTimer = setTimeout(() => {
        if (messageBox.textContent === msg) messageBox.textContent = '';
      }, 4500);
    }

    startBtn.addEventListener('click', startServer);
    stopBtn.addEventListener('click', stopServer);
    saveSettingsBtn.addEventListener('click', saveAllSettings);
    unlockToggleBtn.addEventListener('click', handleUnlockToggle);
    savePasscodeBtn.addEventListener('click', savePasscode);
    clearPasscodeBtn.addEventListener('click', removePasscode);
    passcodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') savePasscode();
    });
    saveEmployerPasscodeBtn.addEventListener('click', saveEmployerPasscode);
    clearEmployerPasscodeBtn.addEventListener('click', removeEmployerPasscode);
    employerPasscodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') saveEmployerPasscode();
    });
    forgotPasscodeBtn.addEventListener('click', () => {
      itNotice.hidden = false;
    });
    cancelVerifyBtn.addEventListener('click', closeVerifyModal);
    confirmVerifyBtn.addEventListener('click', confirmVerify);
    oldPasscodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirmVerify();
    });
    newPasscodeInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') confirmVerify();
    });
    setupSubmitBtn.addEventListener('click', submitFirstTimeSetup);
    setupConfirmInput.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') submitFirstTimeSetup();
    });
    document.getElementById('copyBtn').addEventListener('click', copyUrl);

    fetchStatus();
    setInterval(fetchStatus, 1500);
  </script>
</body>
</html>
  `);
});

const server = app.listen(PORT, '127.0.0.1', async () => {
  console.log(`Server Manager running at http://localhost:${PORT}`);
  if (config.autoStartWebApp) {
    const port = getValidPort(config.appPort);
    const portState = await inspectVitePort({ port });
    if (!portState.responding) {
      console.log(`Auto-starting web app on http://localhost:${port}...`);
      startServer();
    }
  }
});

async function shutdown() {
  await stopServer();
  server.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 1000).unref();
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
