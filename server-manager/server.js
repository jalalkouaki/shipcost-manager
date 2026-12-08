const express = require('express');
const cors = require('cors');
const { spawn, execFile } = require('child_process');
const fs = require('fs');
const path = require('path');
const { inspectVitePort } = require('./readiness.cjs');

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

// Restrict CORS to localhost/local dev origins and direct navigation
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
    if (origin && !allowedOrigins.has(origin)) return res.status(403).json({ error: 'Cross-origin control requests are not allowed.' });
  }
  next();
});

app.use(express.json({ limit: '16kb' }));

const CONFIG_PATH = path.join(__dirname, 'config.json');
const PARENT_DIR = path.join(__dirname, '..');

// Ensure config exists
let config = { websiteTitle: 'ShipCost Optimizer' };
if (fs.existsSync(CONFIG_PATH)) {
  try {
    config = JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch {
    console.error('Error reading config.json, using defaults.');
  }
} else {
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
}

let childProcess = null;
let childStatus = 'stopped';
let childError = '';
let lastMessage = '';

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
  
  const isWindows = process.platform === 'win32';
  const proc = spawn('npm', ['run', 'dev'], {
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
  const portState = await inspectVitePort();
  const ready = portState.ready;
  if (childProcess && ready) childStatus = 'online';
  else if (childProcess && childStatus === 'online') childStatus = 'starting';
  const portConflict = portState.responding && !ready && !childProcess;
  const status = ready ? 'online' : portConflict ? 'error' : childStatus;
  res.json({
    running: ready,
    managed: !!childProcess,
    status,
    url: ready ? 'http://localhost:5173' : null,
    title: config.websiteTitle,
    message: lastMessage,
    error: portConflict ? 'Port 5173 is occupied by another local service, not the ShipCost app.' : childError,
  });
  // clear transient message after sending once
  if (lastMessage) lastMessage = '';
});

app.post('/start', async (req, res) => {
  if (!childProcess) {
    const portState = await inspectVitePort();
    if (portState.ready) {
      return res.status(409).json({ success: false, message: 'The ShipCost app is already responding on localhost:5173.' });
    }
    if (portState.responding) {
      return res.status(409).json({ success: false, message: 'Port 5173 is occupied by another local service. Stop it or configure another port before starting ShipCost.' });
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
  if (!childProcess) return res.status(409).json({ success: false, message: 'The web app is not running.' });
  await stopServer();
  lastMessage = 'Web app stopped.';
  res.json({ success: true, message: lastMessage });
});

app.post('/set-title', async (req, res) => {
  const { title } = req.body;
  if (!title || typeof title !== 'string') {
    return res.status(400).json({ error: 'Title is required and must be a string' });
  }
  
  const cleanTitle = title.trim().replace(/[\r\n\t]/g, '').slice(0, 100);
  if (!cleanTitle) {
    return res.status(400).json({ error: 'Title cannot be empty' });
  }
  
  config.websiteTitle = cleanTitle;
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2));
  
  if (childProcess) {
    await stopServer();
    startServer(cleanTitle);
    lastMessage = 'Title saved. Web app restarting.';
    res.status(202).json({ success: true, message: lastMessage });
  } else {
    lastMessage = 'Title updated. Start the server to see changes.';
    res.json({ success: true, message: 'Title updated' });
  }
});

app.get('/', (req, res) => {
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
      margin: 0;
      min-height: 100vh;
      padding: 48px 20px;
      background: var(--canvas);
      color: var(--ink);
      font: 15px/1.5 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
    }
    .shell { width: min(100%, 720px); margin: 0 auto; }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-top: 3px solid var(--brand);
      border-radius: 14px;
      padding: 32px;
      box-shadow: 0 8px 24px rgba(23, 43, 77, 0.06);
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 18px;
      margin-bottom: 28px;
      padding-bottom: 22px;
      border-bottom: 1px solid var(--border);
    }
    .identity { display: flex; align-items: center; gap: 14px; min-width: 0; }
    .mark {
      width: 42px; height: 42px; display: grid; place-items: center; flex: 0 0 auto;
      border-radius: 10px; background: #eaf0f9; color: var(--brand); font-size: 13px; font-weight: 800;
      letter-spacing: .04em;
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
    .section { margin: 0 0 22px; }
    .section-title { margin: 0 0 12px; font-size: 14px; font-weight: 700; }
    label { display: block; margin: 0 0 7px; color: var(--ink); font-size: 12px; font-weight: 700; }
    .hint { margin: 7px 0 0; color: var(--muted); font-size: 12px; }
    .input-group { display: flex; gap: 10px; }
    input[type="text"] {
      width: 100%; min-width: 0; height: 42px; padding: 0 12px;
      border: 1px solid var(--border); border-radius: 8px; background: #fff;
      color: var(--ink); font: inherit; font-size: 14px; outline: none;
    }
    input[type="text"]:focus { border-color: var(--brand); box-shadow: 0 0 0 3px rgba(36,87,166,.12); }
    button {
      min-height: 42px; padding: 0 16px; border: 1px solid transparent; border-radius: 8px;
      font: inherit; font-size: 13px; font-weight: 700; cursor: pointer;
      transition: background-color .15s ease, border-color .15s ease, color .15s ease;
    }
    button:focus-visible { outline: 3px solid rgba(36,87,166,.24); outline-offset: 2px; }
    button:disabled { opacity: .48; cursor: not-allowed; }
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
    .actions { display: flex; gap: 10px; margin-top: 20px; }
    .actions button { flex: 1; }
    #messageBox { min-height: 22px; margin-top: 14px; color: var(--muted); font-size: 12px; }
    #messageBox.error { color: var(--danger); }
    .footer { margin: 14px 0 0; color: var(--muted); font-size: 11px; text-align: center; }
    @media (max-width: 560px) {
      body { padding: 20px 12px; }
      .card { padding: 22px 18px; }
      .header { align-items: flex-start; flex-direction: column; }
      .actions, .input-group { flex-direction: column; }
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
          <p class="subtitle">Start and monitor the local web application.</p>
        </div>
      </div>
      <div id="statusBadge" class="badge" data-status="stopped" role="status" aria-live="polite"><span class="badge-dot" aria-hidden="true"></span><span id="statusText">Stopped</span></div>
    </div>
    
    <section class="section" aria-labelledby="serviceHeading">
      <h2 id="serviceHeading" class="section-title">Web application</h2>
      <div class="service-summary">
        <p id="serviceDescription">The application runs on this computer and is available only from localhost.</p>
        <div class="url-box" id="urlSection" hidden>
          <a id="urlText" href="http://127.0.0.1:5173">http://127.0.0.1:5173</a>
          <button class="btn-outline" type="button" id="copyBtn">Copy address</button>
        </div>
      </div>
      <div class="actions">
        <button id="startBtn" class="btn-success" type="button">Start web app</button>
        <button id="stopBtn" class="btn-danger" type="button" disabled>Stop web app</button>
      </div>
    </section>

    <section class="section" aria-labelledby="settingsHeading">
      <h2 id="settingsHeading" class="section-title">Application settings</h2>
      <label for="titleInput">Application title</label>
      <div class="input-group">
        <input type="text" id="titleInput" value="${escapeHtml(config.websiteTitle)}">
        <button class="btn-primary" type="button" id="saveTitleBtn">Save title</button>
      </div>
      <p class="hint">Saving changes the browser title used by the local application.</p>
    </section>

    <div id="messageBox" role="status" aria-live="polite"></div>
    <p class="footer">Local control panel. No project data is sent to an external service.</p>
  </main>

  <script>
    const startBtn = document.getElementById('startBtn');
    const stopBtn = document.getElementById('stopBtn');
    const titleInput = document.getElementById('titleInput');
    const urlSection = document.getElementById('urlSection');
    const urlText = document.getElementById('urlText');
    const statusBadge = document.getElementById('statusBadge');
    const statusText = document.getElementById('statusText');
    const messageBox = document.getElementById('messageBox');
    let currentState = 'stopped';

    async function fetchStatus() {
      try {
        const res = await fetch('/status');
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
      startBtn.disabled = data.running || currentState === 'starting' || currentState === 'stopping';
      stopBtn.disabled = !data.managed || ['stopped', 'error', 'stopping'].includes(currentState);
      urlSection.hidden = !data.url;
      if (data.url) { urlText.href = data.url; urlText.textContent = data.url; }
      if (document.activeElement !== titleInput && data.title) {
        titleInput.value = data.title;
      }
    }

    async function startServer() {
      try {
        startBtn.disabled = true;
        showMessage('Starting the web application…');
        const res = await fetch('/start', { method: 'POST' });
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
        const res = await fetch('/stop', { method: 'POST' });
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || data.error || 'Could not stop the web application.');
        showMessage(data.message);
        fetchStatus();
      } catch (error) { showMessage(error.message, true); fetchStatus(); }
    }

    async function setTitle() {
      const newTitle = titleInput.value.trim();
      if (!newTitle) { showMessage('Enter a title first.', true); return; }
      try {
        const res = await fetch('/set-title', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ title: newTitle }) });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not save the title.');
        showMessage(data.message);
        fetchStatus();
      } catch (error) { showMessage(error.message, true); }
    }

    async function copyUrl() {
      try { await navigator.clipboard.writeText(urlText.href); showMessage('Application address copied.'); }
      catch { showMessage('Clipboard access is unavailable in this browser.', true); }
    }

    function showMessage(msg, isError = false) {
      messageBox.textContent = msg || '';
      messageBox.classList.toggle('error', isError);
      setTimeout(() => { if (messageBox.textContent === msg) messageBox.textContent = ''; }, 4000);
    }

    startBtn.addEventListener('click', startServer);
    stopBtn.addEventListener('click', stopServer);
    document.getElementById('saveTitleBtn').addEventListener('click', setTitle);
    document.getElementById('copyBtn').addEventListener('click', copyUrl);
    fetchStatus();
    setInterval(fetchStatus, 1500);
  </script>
</body>
</html>
  `);
});

app.listen(PORT, '127.0.0.1', () => {
  console.log(`Server Manager running at http://localhost:${PORT}`);
});
