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

async function serveStatic(req, res) {
  try {
    const url = new URL(req.url, 'http://localhost');
    const rel = decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname);
    const file = path.resolve(PUBLIC_DIR, `.${rel}`);
    if (!file.startsWith(PUBLIC_DIR + path.sep)) throw new Error('forbidden');
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': TYPES[path.extname(file)] ?? 'application/octet-stream' });
    res.end(body);
  } catch {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Não encontrado');
  }
}

const send = (ws, msg) => { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); };

function broadcast(room) {
  for (const [playerId, ws] of room.conns) {
    send(ws, { type: 'state', view: viewFor(room.game, playerId) });
  }
}

function attach(registry, ws, joined) {
  const room = registry.getRoom(joined.code);
  const old = room.conns.get(joined.playerId);
  if (old && old !== ws) old.close(4000, 'replaced');
  room.conns.set(joined.playerId, ws);
  ws.seat = { code: joined.code, playerId: joined.playerId };
  send(ws, { type: 'joined', ...joined });
  broadcast(room);
}

function handle(registry, ws, msg) {
  switch (msg?.type) {
    case 'create': return attach(registry, ws, registry.createRoom(msg.name));
    case 'join': return attach(registry, ws, registry.joinRoom(msg.code, msg.name, msg.token));
    case 'start': case 'night': case 'vote': {
      if (!ws.seat) throw new Error('Entre em uma sala primeiro.');
      registry.applyAction(ws.seat.code, ws.seat.playerId, { type: msg.type, target: msg.target });
      return broadcast(registry.getRoom(ws.seat.code));
    }
    default: throw new Error('Mensagem desconhecida.');
  }
}

export function startServer(port = 0) {
  const registry = createRegistry();
  const server = http.createServer(serveStatic);
  const wss = new WebSocketServer({ server, maxPayload: 4096 });

  wss.on('connection', (ws) => {
    ws.on('message', (data) => {
      try {
        handle(registry, ws, JSON.parse(data.toString()));
      } catch (err) {
        const known = err?.constructor === Error;
        send(ws, { type: 'error', message: known ? err.message : 'Mensagem inválida.' });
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
