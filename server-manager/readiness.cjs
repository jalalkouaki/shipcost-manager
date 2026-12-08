const http = require('http');

function isViteResponse(statusCode, headers, body) {
  const isHtml = String(headers['content-type'] || '').toLowerCase().includes('text/html');
  const hasViteClient = /(?:src|href)=["']\/@vite\/client["']/.test(body);
  const hasShipCostIdentity = /<meta\s+name=["']shipcost-optimizer["']\s+content=["']shipcost-manager["']\s*\/>/i.test(body);
  return statusCode === 200 && isHtml && hasViteClient && hasShipCostIdentity;
}

/** Distinguish the Vite app from any unrelated process occupying its port. */
function inspectVitePort({ host = '127.0.0.1', port = 5173, timeoutMs = 600 } = {}) {
  return new Promise((resolve) => {
    const request = http.get({ host, port, path: '/' }, (response) => {
      let body = '';
      response.setEncoding('utf8');
      response.on('data', (chunk) => {
        if (body.length < 64 * 1024) body += chunk.slice(0, 64 * 1024 - body.length);
      });
      response.on('end', () => {
        resolve({
          responding: true,
          ready: isViteResponse(response.statusCode, response.headers, body),
        });
      });
      response.on('error', () => resolve({ responding: true, ready: false }));
    });
    request.setTimeout(timeoutMs, () => {
      request.destroy();
      resolve({ responding: false, ready: false });
    });
    request.on('error', () => resolve({ responding: false, ready: false }));
  });
}

module.exports = { inspectVitePort, isViteResponse };
