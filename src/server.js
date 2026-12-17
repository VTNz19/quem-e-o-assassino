import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';
import { createRegistry } from './rooms.js';
import { viewFor } from './view.js';

const PUBLIC_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'public');
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
};

const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "default-src 'self'; connect-src 'self' ws: wss:; frame-ancestors 'none'; base-uri 'none'",
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'no-referrer',
};
const RATE_WINDOW_MS = 1000;
const RATE_MAX = 20;

async function serveStatic(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(PUBLIC_DIR, `.${rel}`);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new Error('forbidden');
    const body = await readFile(file);
    res.writeHead(200, {
      'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream',
      ...SECURITY_HEADERS,
    });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS });
    res.end('Não encontrado');
  }
}

const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

// Only sends when this recipient's view actually changed, so frame timing/count
// does not reveal what other players did during the night.
function broadcast(room) {
  for (const [playerId, ws] of room.conns) {
    const frame = JSON.stringify({ type: 'state', view: viewFor(room.game, playerId) });
    if (ws.lastFrame === frame || ws.readyState !== 1) continue;
    ws.lastFrame = frame;
    ws.send(frame);
  }
}

function attach(registry, ws, joined) {
  if (ws.seat) throw new Error('Você já está em uma sala.');
  const room = registry.getRoom(joined.code);
  const old = room.conns.get(joined.playerId);
  if (old && old !== ws) old.close(4000, 'replaced');
  room.conns.set(joined.playerId, ws);
  ws.seat = { code: joined.code, playerId: joined.playerId };
  ws.lastFrame = undefined;
  send(ws, { type: 'joined', ...joined });
  broadcast(room);
}

function handle(registry, ws, msg) {
  switch (msg?.type) {
    case 'create':
      if (ws.seat) throw new Error('Você já está em uma sala.');
      return attach(registry, ws, registry.createRoom(msg.name));
    case 'join': return attach(registry, ws, registry.joinRoom(msg.code, msg.name, msg.token));
    case 'resume': return attach(registry, ws, registry.resumeRoom(msg.code, msg.token));
    case 'start': case 'night': case 'vote': case 'option': {
      if (!ws.seat) throw new Error('Entre em uma sala primeiro.');
      registry.applyAction(ws.seat.code, ws.seat.playerId, { type: msg.type, target: msg.target, key: msg.key, value: msg.value });
      return broadcast(registry.getRoom(ws.seat.code));
    }
    default: throw new Error('Mensagem desconhecida.');
  }
}

function sameOrigin(info) {
  if (!info.origin) return true;
  try { return new URL(info.origin).host === info.req.headers.host; } catch { return false; }
}

function tooFast(ws) {
  const now = Date.now();
  if (!ws.window || now - ws.window.start > RATE_WINDOW_MS) ws.window = { start: now, count: 0 };
  ws.window.count += 1;
  return ws.window.count > RATE_MAX;
}

export function startServer(port = 0) {
  const registry = createRegistry();
  const server = http.createServer(serveStatic);
  const wss = new WebSocketServer({ server, maxPayload: 4096, verifyClient: sameOrigin });
  wss.on('error', () => {});

  wss.on('connection', (ws) => {
    ws.on('error', () => ws.terminate());
    ws.on('message', (data) => {
      if (tooFast(ws)) { ws.close(1008, 'rate limit'); return; }
      try {
        handle(registry, ws, JSON.parse(data.toString()));
      } catch (err) {
        const known = err?.constructor === Error;
        send(ws, {
          type: 'error',
          code: known ? err.code : undefined,
          message: known ? err.message : 'Mensagem inválida.',
        });
      }
    });
    ws.on('close', () => {
      const room = ws.seat && registry.getRoom(ws.seat.code);
      if (room && room.conns.get(ws.seat.playerId) === ws) room.conns.delete(ws.seat.playerId);
    });
  });

  const sweeper = setInterval(() => registry.sweep(), 10 * 60 * 1000);
  sweeper.unref();

  return new Promise((resolve) => {
    server.listen(port, () => {
      resolve({
        port: server.address().port,
        close: () => new Promise((done) => {
          clearInterval(sweeper);
          wss.clients.forEach((c) => c.terminate());
          server.close(() => done());
        }),
      });
    });
  });
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT) || 3000;
  startServer(port).then(({ port: p }) => console.log(`Werewolf rodando em http://localhost:${p}`));
}
