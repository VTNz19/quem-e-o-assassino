const ROLES = { villager: 'Civil', wolf: 'Assassino', seer: 'Investigador', doctor: 'Anjo', kamikaze: 'Kamikaze' };
const SESSION_KEY = 'werewolf-session';
const app = document.getElementById('app');
const toast = document.getElementById('toast');

let ws;
let view = null;
let replaced = false;
let toastTimer;

// --- DOM helpers: always textContent, never innerHTML with player data ---
function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { onclick, className, ...rest } = props;
  if (className) node.className = className;
  if (onclick) node.addEventListener('click', onclick);
  Object.entries(rest).forEach(([k, v]) => { node[k] = v; });
  children.flat().forEach((c) => node.append(c));
  return node;
}
const text = (tag, str, className) => el(tag, { textContent: str, className });

function showError(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.hidden = true; }, 4000);
}

// --- connection ---
const loadSession = () => { try { return JSON.parse(localStorage.getItem(SESSION_KEY)); } catch { return null; } };
const saveSession = (s) => localStorage.setItem(SESSION_KEY, JSON.stringify(s));
const clearSession = () => localStorage.removeItem(SESSION_KEY);
const send = (msg) => { if (ws?.readyState === WebSocket.OPEN) ws.send(JSON.stringify(msg)); };

function connect() {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  ws = new WebSocket(`${proto}://${location.host}`);
  ws.addEventListener('open', () => {
    const s = loadSession();
    if (s) send({ type: 'resume', code: s.code, token: s.token });
  });
  ws.addEventListener('message', (e) => onMessage(JSON.parse(e.data)));
  ws.addEventListener('close', (e) => {
    if (e.code === 4000) { replaced = true; render(); return; } // opened elsewhere: don't fight for the seat
    setTimeout(connect, 1500);
  });
}

function onMessage(msg) {
  if (msg.type === 'joined') saveSession({ code: msg.code, token: msg.token });
  else if (msg.type === 'state') { view = msg.view; render(); }
  else if (msg.type === 'error') {
    if (msg.code === 'session_invalid' || msg.code === 'room_not_found') { clearSession(); view = null; render(); }
    showError(msg.message);
  }
}

// --- screens ---
function homeScreen() {
  const name = el('input', { placeholder: 'Seu apelido', maxLength: 16, autocomplete: 'off' });
  const code = el('input', { placeholder: 'Código da sala', maxLength: 4, autocapitalize: 'characters' });
  return [
    text('h1', '🔪 Quem é o Assassino?'),
    el('div', { className: 'card' }, name,
      el('button', { textContent: 'Criar sala', onclick: () => send({ type: 'create', name: name.value }) })),
    el('div', { className: 'card' }, code,
      el('button', {
        className: 'secondary',
        textContent: 'Entrar',
        onclick: () => send({ type: 'join', code: code.value, name: name.value }),
      })),
  ];
}

function playerList(v) {
  return el('ul', {}, v.players.map((p) => text('li', p.name + (p.role ? ` — ${ROLES[p.role]}` : ''), p.alive ? '' : 'dead')));
}

function lobbyScreen(v, code) {
  const enough = v.players.length >= 5;
  return [
    text('p', 'Código da sala', 'muted center'),
    text('div', code ?? '----', 'code'),
    el('div', { className: 'card' }, text('h2', `Jogadores (${v.players.length})`), playerList(v)),
    el('label', { className: 'card option' },
      el('input', {
        type: 'checkbox',
        checked: v.options.kamikaze,
        disabled: !v.you.isHost,
        onchange: (e) => send({ type: 'option', key: 'kamikaze', value: e.target.checked }),
      }),
      text('span', 'Incluir o Kamikaze (opcional)')),
    v.you.isHost
      ? el('button', { textContent: enough ? 'Iniciar jogo' : 'Mínimo de 5 jogadores', disabled: !enough, onclick: () => send({ type: 'start' }) })
      : text('p', 'Aguardando a anfitriã iniciar…', 'muted center'),
  ];
}

function targetButtons(v, type, filter) {
  const me = v.you.id;
  return el('ul', {}, v.players.filter((p) => p.alive && p.id !== me && filter(p)).map((p) =>
    el('li', {}, el('button', { textContent: p.name, className: 'full', disabled: p.id === v.blockedTargetId, onclick: () => send({ type, target: p.id }) }))));
}

const GOALS = { kamikaze: 'Seu objetivo: ser eliminado pelos civis na votação. Se os assassinos te matarem, você perde.' };

const roleCard = (v) => el('div', { className: 'card' }, text('p', 'Seu papel', 'muted center'), text('div', ROLES[v.you.role], 'role'),
  GOALS[v.you.role] ? text('p', GOALS[v.you.role], 'muted center') : '');

function voteNews(v, name) {
  const out = v.lastVote.eliminatedId;
  return out ? `Na votação, ${name(out)} foi eliminado.` : 'Na votação, houve empate: ninguém foi eliminado.';
}

function replacedScreen() {
  return [text('h2', 'Sessão aberta em outro lugar'),
    text('p', 'Este jogador entrou em outra aba ou aparelho.', 'muted'),
    el('button', { textContent: 'Usar aqui', onclick: () => { replaced = false; connect(); render(); } })];
}

function nightScreen(v) {
  const name = (id) => v.players.find((p) => p.id === id)?.name ?? '?';
  const head = [text('h2', `Noite ${v.round}`), roleCard(v)];
  if (v.lastVote) head.push(text('p', voteNews(v, name), 'center'));
  if (!v.you.alive) return [...head, text('p', 'Você foi eliminado. Observe em silêncio.', 'muted center')];
  if (v.seerResult) {
    head.push(text('p', `${name(v.seerResult.targetId)} ${v.seerResult.isWolf ? 'É' : 'NÃO é'} assassino.`, 'center'));
  }
  if (!v.needsAction) return [...head, text('p', 'Feche os olhos e aguarde…', 'muted center')];
  const role = v.you.role;
  if (role === 'wolf') {
    const mates = (v.wolfMates ?? []).map(name).join(', ');
    const picks = Object.entries(v.wolfVotes ?? {}).map(([w, t]) => text('p', `${name(w)} quer matar ${name(t)}`, 'muted'));
    return [...head, text('p', mates ? `Seus parceiros: ${mates}` : 'Você é o único assassino.', 'muted'), ...picks,
      text('h3', 'Escolha a vítima'), targetButtons(v, 'night', (p) => !(v.wolfMates ?? []).includes(p.id))];
  }
  if (role === 'seer') return [...head, text('h3', 'Quem você quer investigar?'), targetButtons(v, 'night', () => true)];
  return [...head, text('h3', 'Quem você quer proteger?'), targetButtons({ ...v, you: { ...v.you, id: null } }, 'night', () => true)];
}

function dayScreen(v) {
  const name = (id) => v.players.find((p) => p.id === id)?.name;
  const killed = v.lastNight?.killedId;
  const news = killed ? `${name(killed)} foi morto durante a noite.` : 'Ninguém morreu esta noite.';
  const out = [text('h2', `Dia ${v.round}`), text('p', news, 'center'), roleCard(v),
    el('div', { className: 'card' }, text('h3', 'Discutam pessoalmente!'), playerList(v))];
  if (!v.you.alive) return [...out, text('p', 'Você foi eliminado e não vota.', 'muted center')];
  if (!v.needsAction) return [...out, text('p', 'Voto registrado. Aguardando os outros…', 'muted center')];
  return [...out, text('h3', 'Em quem você vota?'), targetButtons(v, 'vote', () => true)];
}

function endedScreen(v) {
  const won = { villagers: 'Os civis venceram!', wolves: 'Os assassinos venceram!', kamikaze: 'O Kamikaze venceu!' }[v.winner];
  return [text('div', won, 'win'), el('div', { className: 'card' }, text('h3', 'Papéis revelados'), playerList(v)),
    el('button', { className: 'secondary', textContent: 'Sair', onclick: () => { clearSession(); location.reload(); } })];
}

function render() {
  const s = loadSession();
  let nodes;
  if (replaced) nodes = replacedScreen();
  else if (!view) nodes = homeScreen();
  else if (view.phase === 'lobby') nodes = lobbyScreen(view, s?.code);
  else if (view.phase === 'night') nodes = nightScreen(view);
  else if (view.phase === 'day') nodes = dayScreen(view);
  else nodes = endedScreen(view);
  document.body.classList.toggle('dark', view?.phase === 'night' && !view.needsAction);
  app.replaceChildren(...nodes);
}

render();
connect();
