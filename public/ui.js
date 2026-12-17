// Shared building blocks used by several screens.
import { el, text, avatar, stagger, ROLE_NAMES, ROLE_GOALS } from './dom.js';
import { icon, emblem } from './icons.js';

// ---------- secret role card (press and hold to reveal) ----------
let revealHeld = false;

function setRevealed(card, on) {
  card.classList.toggle('revealed', on);
  card.setAttribute('aria-pressed', on ? 'true' : 'false');
}

function releaseAll() {
  revealHeld = false;
  document.querySelectorAll('.secret.revealed').forEach((c) => setRevealed(c, false));
}
// A re-render can swap the card while a finger is still down; the release is caught globally.
['pointerup', 'pointercancel', 'blur'].forEach((t) => window.addEventListener(t, releaseAll));
document.addEventListener('visibilitychange', releaseAll);

function bindHold(card) {
  const show = () => { revealHeld = true; setRevealed(card, true); };
  card.addEventListener('pointerdown', (e) => { if (e.button === 0) show(); });
  card.addEventListener('pointerleave', releaseAll);
  card.addEventListener('contextmenu', (e) => e.preventDefault());
  card.addEventListener('keydown', (e) => {
    if (e.key === ' ' || e.key === 'Enter') { e.preventDefault(); show(); }
  });
  card.addEventListener('keyup', (e) => { if (e.key === ' ' || e.key === 'Enter') releaseAll(); });
  card.addEventListener('blur', releaseAll);
}

/*
 * TRADEOFF (privacy vs. testability/accessibility): the role name and goal stay in the DOM
 * text at all times, so body.innerText reads "Seu papel <Role>" (the browser test relies on
 * it) and screen readers can announce it. Concealment is purely visual: the face is
 * opacity 0 + blurred under an opaque cover until the card is held. Never hide it with
 * display:none / visibility:hidden / removal, or innerText loses the role.
 * The page itself is never tinted with the role colour, so a glance at the screen leaks nothing.
 * While covered the card has a FIXED height (CSS --secret-h) for every role, so its size
 * cannot give the role away either; it only grows to fit secret intel while it is held.
 */
export function roleCard(role, { calm = false, intel = [] } = {}) {
  const card = el('button', {
    type: 'button',
    className: `secret r-${role}${calm ? ' secret--calm' : ''}`,
    attrs: { 'aria-pressed': 'false' },
  },
  el('span', { className: 'secret-face' },
    el('span', { className: 'secret-emblem' }, emblem(role)),
    el('span', { className: 'secret-text' },
      text('span', 'Seu papel', 'kicker'),
      text('span', ROLE_NAMES[role] ?? role, 'role'),
      text('span', ROLE_GOALS[role] ?? '', 'goal')),
    intel.length ? el('span', { className: 'secret-intel' }, intel) : null),
  el('span', { className: 'secret-cover', attrs: { 'aria-hidden': 'true' } },
    el('span', { className: 'secret-seal' }, icon('hand')),
    el('span', { className: 'secret-hint' },
      text('span', 'Confidencial', 'stamp'),
      text('strong', 'Segure para ver seu papel'),
      text('small', 'Solte para esconder de novo'))));
  bindHold(card);
  if (revealHeld) setRevealed(card, true);
  return card;
}

// ---------- headers, notes ----------
const PHASE = { night: ['moon', 'Noite'], day: ['sun', 'Dia'] };

export function phaseHeader(kind, round, sub) {
  const [ico, label] = PHASE[kind];
  return el('header', { className: `phase phase--${kind}` },
    el('span', { className: 'phase-icon' }, icon(ico)),
    el('div', { className: 'phase-copy' },
      text('p', sub, 'kicker'),
      text('h1', `${label} ${round}`, 'phase-title display')));
}

export const note = (str, ico, className = '') =>
  el('p', { className: `note ${className}`.trim() }, ico ? icon(ico) : null, text('span', str));

export const sectionTitle = (str, className = '') => text('h2', str, `section-title ${className}`.trim());

// ---------- player roster ----------
function roleTag(role) {
  return el('span', { className: `role-tag r-${role}` }, emblem(role), text('span', ROLE_NAMES[role] ?? role));
}

export function roster(players, { youId, hostId, variant = 'chips', isNew = () => false, won = () => false } = {}) {
  const items = players.map((p) => el('li', {
    className: [
      'player',
      p.alive ? '' : 'dead',
      p.id === youId ? 'me' : '',
      isNew(p.id) ? 'pop' : '',
      p.role ? `r-${p.role}` : '',
      won(p) ? 'won' : '',
    ].filter(Boolean).join(' '),
  },
  avatar(p.name),
  el('span', { className: 'player-main' },
    text('span', p.name, 'player-name'),
    el('span', { className: 'player-tags' },
      p.id === hostId ? el('span', { className: 'tag tag--host' }, icon('crown'), text('span', 'anfitriã')) : null,
      p.id === youId ? text('span', 'você', 'tag tag--you') : null,
      p.alive ? null : el('span', { className: 'tag tag--dead' }, icon('skull'), text('span', 'eliminado')))),
  p.role ? roleTag(p.role) : null));
  return el('ul', { className: `roster--${variant}` }, stagger(items));
}

// ---------- target picker ----------
// Every target is a <button> inside a <ul>: one tap sends the action (no confirm step),
// the tapped row is marked as chosen and the rest dim until the server answers.
export function targetList(players, { onPick, blockedId, blockedNote, actionIcon, tone }) {
  const list = el('ul', { className: `targets tone-${tone}` });
  const choose = (btn, player) => {
    if (list.classList.contains('busy')) return;
    list.classList.add('busy');
    btn.classList.add('chosen');
    onPick(player);
  };
  const items = players.map((p) => {
    const blocked = p.id === blockedId;
    const btn = el('button', { type: 'button', className: 'target', disabled: blocked },
      avatar(p.name),
      el('span', { className: 'target-label' },
        text('span', p.name),
        blocked ? text('span', blockedNote, 'target-note') : null),
      el('span', { className: 'target-go' }, icon(blocked ? 'ban' : actionIcon, 'go-idle'), icon('check', 'go-done')));
    btn.addEventListener('click', () => choose(btn, p));
    return el('li', {}, btn);
  });
  list.append(...stagger(items));
  return list;
}
