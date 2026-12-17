// Entry point: connection, session and screen routing. Screens live in screens-*.js.
import { stagger } from './dom.js';
import { homeScreen, lobbyScreen, replacedScreen } from './screens-lobby.js';
import { nightScreen, dayScreen, endedScreen } from './screens-game.js';

const SESSION_KEY = 'werewolf-session';
const app = document.getElementById('app');
const toastEl = document.getElementById('toast');
const netEl = document.getElementById('net');
const themeMeta = document.querySelector('meta[name="theme-color"]');

let ws;
let view = null;
let replaced = false;
let toastTimer;
let netTimer;
let lastKey = '';
let seenPlayers = new Set();
let choice = null; // { key, name } of the player this client just picked, for the waiting screen

function toast(message, kind = 'error') {
  toastEl.textContent = message;
  toastEl.className = `toast toast--${kind}`;
  toastEl.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toastEl.hidden = true; }, 4000);
}

// --- connection ---
const loadSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const saveSession = (s) => localStorage.setItem(SESSION_KEY, JSON.stringify(s));
const clearSession = () => localStorage.removeItem(SESSION_KEY);
const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };

function setOnline(online) {
  clearTimeout(netTimer);
  // Only show the banner if the outage lasts, so normal reconnect blips stay invisible.
  if (online) netEl.hidden = true;
  else netTimer = setTimeout(() => { netEl.hidden = replaced; }, 1200);
}

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.addEventListener('open', () => {
    setOnline(true);
    const s = loadSession();
    if (s) send({ type: 'resume', code: s.code, token: s.token });
  });
  ws.addEventListener('message', (e) => onMessage(JSON.parse(e.data)));
  ws.addEventListener('close', (e) => {
    if (e.code === 4000) { replaced = true; setOnline(true); render(); return; } // opened elsewhere: don't fight for the seat
    setOnline(false);
    setTimeout(connect, 1500);
  });
}

function onMessage(msg) {
  if (msg.type === 'joined') saveSession({ code: msg.code, token: msg.token });
  else if (msg.type === 'state') { view = msg.view; render(); }
  else if (msg.type === 'error') {
    if (msg.code === 'session_invalid' || msg.code === 'room_not_found') { clearSession(); view = null; }
    if (view || msg.code === 'session_invalid' || msg.code === 'room_not_found') render(); // clears a pending pick
    toast(msg.message);
  }
}

// --- screen context shared with the screen modules ---
const phaseKey = (v) => `${v.phase}-${v.round}`;
const ctx = {
  send,
  toast,
  choose: (p) => { choice = { key: phaseKey(view), name: p.name }; },
  chosen: (v) => (choice?.key === phaseKey(v) ? choice.name : null),
  leave: () => { clearSession(); location.reload(); },
};

function screenOf(v) {
  if (replaced) return 'replaced';
  if (!v) return 'home';
  if (v.phase === 'night') return v.you.alive && v.needsAction ? 'night' : 'night-calm';
  return v.phase;
}

const THEME = { 'night-calm': '#000000', night: '#000000', day: '#f2c99a', ended: '#0b0d15' };

function build(screen, s) {
  if (screen === 'replaced') return replacedScreen(() => { replaced = false; connect(); render(); });
  if (screen === 'home') return homeScreen(ctx);
  if (screen === 'lobby') return lobbyScreen(view, s?.code, ctx, (id) => !seenPlayers.has(id) && seenPlayers.size > 0);
  if (screen === 'night' || screen === 'night-calm') return nightScreen(view, ctx);
  if (screen === 'day') return dayScreen(view, ctx);
  return endedScreen(view, ctx);
}

function render() {
  const s = loadSession();
  const screen = screenOf(view);
  const key = `${screen}|${view ? phaseKey(view) : ''}`;
  const nodes = build(screen, s).filter(Boolean);
  if (view?.phase === 'lobby') seenPlayers = new Set(view.players.map((p) => p.id));

  document.body.dataset.screen = screen;
  document.body.dataset.winner = view?.winner ?? '';
  document.body.classList.toggle('dark', screen === 'night' || screen === 'night-calm'); // both nights stay dim
  themeMeta?.setAttribute('content', THEME[screen] ?? '#0b0d15');

  const entering = key !== lastKey;
  app.replaceChildren(...stagger(nodes));
  if (entering) {
    lastKey = key;
    app.classList.remove('enter');
    void app.offsetWidth; // restart the entrance animation
    app.classList.add('enter');
    window.scrollTo({ top: 0 });
  }
}

render();
connect();
