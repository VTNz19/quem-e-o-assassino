// Screens outside a match: home, lobby and the "opened elsewhere" screen.
import { el, text, stagger, copyText, ROLE_NAMES, ROLE_GOALS } from './dom.js';
import { icon, emblem } from './icons.js';
import { roster, note } from './ui.js';

const NAME_KEY = 'werewolf-name';
const MAX_PLAYERS = 20;
const MIN_PLAYERS = 5;

function initialDraft() {
  let name = '';
  try { name = localStorage.getItem(NAME_KEY) ?? ''; } catch { name = ''; }
  const fromLink = new URLSearchParams(location.search).get('sala') ?? '';
  return {
    name: [...name].length <= 16 ? name : '',
    code: /^[A-Za-z]{4}$/.test(fromLink) ? fromLink.toUpperCase() : '',
  };
}
// Survives re-renders (e.g. an error toast) so typed values are never wiped.
const draft = initialDraft();

function rememberName(name) {
  try { localStorage.setItem(NAME_KEY, name.trim()); } catch { /* storage full or blocked: not critical */ }
}

const btn = (label, className, onclick, ico) =>
  el('button', { type: 'button', className: `btn ${className}`, onclick }, ico ? icon(ico) : null, text('span', label));

function howTo() {
  const roles = ['villager', 'wolf', 'seer', 'doctor', 'kamikaze'].map((r) => el('li', { className: `howto-role r-${r}` },
    emblem(r), el('span', {}, text('strong', r === 'kamikaze' ? `${ROLE_NAMES[r]} (opcional)` : ROLE_NAMES[r]), text('span', ROLE_GOALS[r]))));
  return el('details', { className: 'howto' },
    el('summary', {}, text('span', 'Como jogar'), icon('plus')),
    el('ol', { className: 'howto-steps' },
      text('li', 'Uma pessoa cria a sala e mostra o código de 4 letras.'),
      text('li', 'À noite, todos fecham os olhos e só quem tem poder age no celular.'),
      text('li', 'De dia, o app conta quem morreu. Discutam e votem para eliminar alguém.')),
    el('ul', { className: 'howto-roles' }, roles));
}

export function homeScreen(ctx) {
  const name = el('input', {
    id: 'nick', placeholder: 'Como te chamam?', maxLength: 16, autocomplete: 'off', spellcheck: false, value: draft.name,
  });
  const code = el('input', {
    id: 'room', className: 'code-input', placeholder: 'ABCD', maxLength: 4, autocomplete: 'off',
    autocapitalize: 'characters', spellcheck: false, value: draft.code,
  });
  name.addEventListener('input', () => { draft.name = name.value; });
  code.addEventListener('input', () => { draft.code = code.value; });

  const sync = () => { draft.name = name.value; draft.code = code.value; rememberName(name.value); };
  const create = () => {
    sync();
    ctx.send({ type: 'create', name: name.value });
  };
  const join = () => {
    sync();
    ctx.send({ type: 'join', code: code.value, name: name.value });
  };
  name.addEventListener('keydown', (e) => { if (e.key === 'Enter') (code.value.trim() ? join : create)(); });
  code.addEventListener('keydown', (e) => { if (e.key === 'Enter') join(); });

  return [
    el('section', { className: 'hero' },
      el('div', { className: 'logo' }, emblem('logo')),
      el('h1', { className: 'title' }, text('span', 'Quem é o', 'title-a'), el('span', { className: 'title-b display' }, 'Assassino', text('span', '?', 'qmark'))),
      text('p', 'Um jogo de mentiras e deduções para 5 a 20 pessoas na mesma sala. Cada um no seu celular, o app narra a noite.', 'tagline')),
    el('section', { className: 'panel entry' },
      el('label', { className: 'field-label', htmlFor: 'nick' }, 'Seu apelido'),
      name,
      btn('Criar sala', 'btn-primary btn-block', create),
      el('div', { className: 'divider' }, text('span', 'ou entre numa sala')),
      el('label', { className: 'field-label', htmlFor: 'room' }, 'Código de 4 letras'),
      el('div', { className: 'join-row' }, code, btn('Entrar', 'btn-secondary', join))),
    howTo(),
  ];
}

// Mirrors src/roles.js (wolves: 1 for 5-7, 2 for 8-11, 3 for 12+). Display only.
function lineup(count, kamikaze) {
  if (count < MIN_PLAYERS) return null;
  const wolves = count >= 12 ? 3 : count >= 8 ? 2 : 1;
  const civis = count - wolves - 2 - (kamikaze ? 1 : 0);
  const items = [
    ['wolf', wolves, wolves > 1 ? 'Assassinos' : 'Assassino'],
    ['seer', 1, 'Investigador'], ['doctor', 1, 'Anjo'],
    ...(kamikaze ? [['kamikaze', 1, 'Kamikaze']] : []),
    ['villager', civis, civis > 1 ? 'Civis' : 'Civil'],
  ];
  return el('div', { className: 'lineup' },
    text('p', 'Nesta partida', 'kicker'),
    el('ul', { className: 'lineup-list' }, items.map(([r, n, label]) =>
      el('li', { className: `r-${r}` }, emblem(r), text('span', `${n} ${label}`)))));
}

function codePanel(code, ctx) {
  const tiles = [...code].map((ch) => text('span', ch, 'code-tile'));
  const link = `${location.origin}/?sala=${encodeURIComponent(code)}`;
  const copy = async () => ctx.toast(await copyText(code) ? 'Código copiado.' : 'Não deu para copiar. Dite o código.', 'info');
  const share = async () => {
    if (navigator.share) {
      try { await navigator.share({ title: 'Quem é o Assassino?', text: `Entre na sala ${code}`, url: link }); } catch { /* user cancelled */ }
      return;
    }
    ctx.toast(await copyText(link) ? 'Link da sala copiado.' : 'Não deu para copiar o link.', 'info');
  };
  return el('section', { className: 'code-panel' },
    text('p', 'Código da sala', 'kicker'),
    el('div', { className: 'code' }, tiles),
    text('p', 'Todos abrem o site e digitam este código.', 'code-hint'),
    el('div', { className: 'code-actions' },
      btn('Copiar', 'btn-ghost', copy, 'copy'),
      btn('Compartilhar', 'btn-ghost', share, 'share')));
}

function optionCard(v, ctx) {
  const box = el('input', {
    type: 'checkbox', className: 'switch', id: 'opt-kamikaze',
    checked: v.options.kamikaze, disabled: !v.you.isHost,
    onchange: (e) => ctx.send({ type: 'option', key: 'kamikaze', value: e.target.checked }),
  });
  return el('label', { className: `option r-kamikaze${v.options.kamikaze ? ' on' : ''}`, htmlFor: 'opt-kamikaze' },
    el('span', { className: 'option-emblem' }, emblem('kamikaze')),
    el('span', { className: 'option-copy' },
      text('strong', 'Incluir o Kamikaze (opcional)'),
      text('small', v.you.isHost
        ? 'Ganha sozinho se for eliminado pelos civis na votação.'
        : 'Só a anfitriã pode mudar esta opção.')),
    box);
}

export function lobbyScreen(v, code, ctx, isNew) {
  const n = v.players.length;
  const enough = n >= MIN_PLAYERS;
  const meter = el('div', { className: 'meter', attrs: { role: 'presentation' } }, el('span', { className: 'meter-fill' }));
  meter.firstChild.style.setProperty('--fill', String(Math.min(n / MIN_PLAYERS, 1)));
  const status = enough
    ? `Pronto para começar · máximo ${MAX_PLAYERS}`
    : `Faltam ${MIN_PLAYERS - n} para começar`;
  const action = v.you.isHost
    ? el('button', {
      type: 'button', className: 'btn btn-primary btn-block btn-start', disabled: !enough,
      onclick: () => ctx.send({ type: 'start' }),
    }, text('span', enough ? 'Iniciar jogo' : 'Mínimo de 5 jogadores'))
    : el('p', { className: 'waiting' }, el('span', { className: 'dots', attrs: { 'aria-hidden': 'true' } }), text('span', 'Aguardando a anfitriã iniciar…'));

  return [
    el('header', { className: 'topbar' }, emblem('logo'), text('span', 'Quem é o Assassino?', 'wordmark')),
    el('div', { className: 'lobby-grid' },
      el('div', { className: 'lobby-side' },
        codePanel(code ?? '----', ctx),
        optionCard(v, ctx),
        lineup(n, v.options.kamikaze),
        el('div', { className: v.you.isHost ? 'dock' : 'dock dock--static' }, action)),
      el('section', { className: 'panel players' },
        el('div', { className: 'players-head' },
          text('h2', `Jogadores (${n})`, 'section-title'),
          text('span', `${n}/${MAX_PLAYERS}`, 'count')),
        meter,
        text('p', status, 'meter-label'),
        // The creator always takes the first seat, so players[0] is the host.
        roster(v.players, { youId: v.you.id, hostId: v.players[0]?.id, isNew }))),
  ];
}

export function replacedScreen(onReclaim) {
  return stagger([
    el('div', { className: 'replaced-art' }, icon('phones')),
    text('h1', 'Sessão aberta em outro lugar', 'display replaced-title'),
    text('p', 'Este jogador entrou em outra aba ou aparelho. Só um pode ocupar a cadeira por vez.', 'lead'),
    el('button', { type: 'button', className: 'btn btn-primary btn-block', onclick: onReclaim }, 'Usar aqui'),
    note('A outra aba vai mostrar este mesmo aviso.', 'phones', 'note--soft'),
  ]);
}
