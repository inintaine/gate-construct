import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Worker } from 'node:worker_threads';

const root = path.dirname(fileURLToPath(import.meta.url));
const host = '127.0.0.1';
const port = Math.max(1024, Math.min(65535, Number(process.env.LOGIC_PORT) || 4177));
const worker = new Worker(new URL('./simulation-worker.mjs', import.meta.url));
let state = null;
let layout = null;
let revision = 0;

worker.on('message', message => {
  if (message.type === 'layout') layout = message;
  if (message.type === 'state') state = message;
});
worker.on('error', error => console.error('Simulation worker error:', error));
worker.on('exit', code => { if (code !== 0) console.error(`Simulation worker exited with code ${code}`); });

function sendJson(res, status, value) {
  const body = JSON.stringify(value);
  res.writeHead(status, {
    'Content-Type':'application/json; charset=utf-8',
    'Cache-Control':'no-store',
    'Access-Control-Allow-Origin':'http://127.0.0.1:' + port,
  });
  res.end(body);
}

async function readJson(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > 128 * 1024 * 1024) throw new Error('Circuit exceeds the 128 MB size limit');
    chunks.push(chunk);
  }
  return JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}');
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url || '/', `http://${host}:${port}`);
  try {
    if (req.method === 'GET' && url.pathname === '/api/health') {
      sendJson(res, 200, { ok:true, name:'Gate Construct', revision });
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/layout') {
      sendJson(res, 200, layout);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/performance') {
      sendJson(res, 200, {revision, sample:state?.revision === revision ? state.performanceSample : null});
      return;
    }
    if (req.method === 'GET' && url.pathname === '/api/state') {
      if (!state || state.revision !== revision) {
        res.writeHead(204, {'Cache-Control':'no-store'});
        res.end();
        return;
      }
      res.writeHead(200, {
        'Content-Type':'application/octet-stream', 'Cache-Control':'no-store',
        'X-Revision':state.revision, 'X-Tick':state.tick, 'X-TPS':state.tps,
      });
      res.end(Buffer.from(state.words.buffer, state.words.byteOffset, state.words.byteLength));
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/circuit') {
      const config = await readJson(req);
      revision++;
      worker.postMessage({ type:'configure', revision, config });
      sendJson(res, 200, { ok:true, revision });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/control') {
      const control = await readJson(req);
      worker.postMessage({ type:'control', paused:!!control.paused, active:!!control.active });
      sendJson(res, 200, { ok:true });
      return;
    }
    if (req.method === 'POST' && url.pathname === '/api/step') {
      worker.postMessage({ type:'step' });
      sendJson(res, 200, { ok:true });
      return;
    }
    if (req.method === 'GET' && (url.pathname === '/' || url.pathname === '/index.html')) {
      res.writeHead(200, { 'Content-Type':'text/html; charset=utf-8', 'Cache-Control':'no-store' });
      fs.createReadStream(path.join(root, 'index.html')).pipe(res);
      return;
    }
    if (req.method === 'GET' && url.pathname === '/favicon.ico') {
      res.writeHead(204); res.end(); return;
    }
    if (req.method === 'GET' && url.pathname === '/i18n.js') {
      res.writeHead(200, { 'Content-Type':'text/javascript; charset=utf-8', 'Cache-Control':'no-store' });
      fs.createReadStream(path.join(root, 'i18n.js')).pipe(res);
      return;
    }
    sendJson(res, 404, { error:'Not found' });
  } catch (error) {
    sendJson(res, 400, { error:error?.message || 'Invalid request' });
  }
});

server.on('error', error => {
  console.error(`Could not start Gate Construct at ${host}:${port}: ${error.message}`);
  process.exitCode = 1;
  worker.terminate();
});
server.listen(port, host, () => {
  console.log('Gate Construct simulation server');
  console.log(`Open http://${host}:${port}/`);
  console.log('A dedicated Node.js worker runs the simulation.');
  console.log('Press Ctrl+C to stop the server.');
});

function shutdown() {
  server.close(() => process.exit());
  worker.terminate();
  setTimeout(() => process.exit(), 1000).unref();
}
process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
