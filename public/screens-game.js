// In-match screens: night, day and the end of the game.
import { el, text, ROLE_NAMES } from './dom.js';
import { icon, emblem } from './icons.js';
import { roleCard, phaseHeader, note, sectionTitle, roster, targetList } from './ui.js';

const nameOf = (v) => (id) => v.players.find((p) => p.id === id)?.name ?? '?';

function voteNews(v, name) {
  const out = v.lastVote.eliminatedId;
  return out ? `Na votação, ${name(out)} foi eliminado.` : 'Na votação, houve empate: ninguém foi eliminado.';
}

const newsLine = (str, className = '') => el('p', { className: `news-line ${className}`.trim() }, icon('vote'), text('span', str));

// Everything that would identify this phone's role lives INSIDE the hold-to-reveal card:
// the role-specific prompt, the wolf partners/picks, the Anjo's restriction and the
// Investigador's verdict (also kept during the day). Outside the card, screens look alike.
const line = (str, className) => text('span', str, `intel-line ${className}`);

function intelFor(v, name, prompt) {
  const out = [];
  const { role, alive } = v.you;
  if (prompt) out.push(line(prompt, 'intel-prompt'));
  if (role === 'wolf') {
    const mates = (v.wolfMates ?? []).map(name).join(', ');
    out.push(line(mates ? `Seus parceiros: ${mates}` : 'Você é o único assassino.', 'intel-mates'));
    Object.entries(v.wolfVotes ?? {}).forEach(([w, t]) => out.push(line(`${name(w)} quer matar ${name(t)}`, 'intel-pick')));
  }
  if (role === 'doctor' && v.phase === 'night' && v.blockedTargetId) {
    out.push(line(`Você protegeu ${name(v.blockedTargetId)} na noite passada: escolha outra pessoa.`, 'intel-note'));
  }
  if (alive && v.seerResult) {
    const { targetId, isWolf } = v.seerResult;
    out.push(line('Sua investigação', 'intel-kicker'),
      line(`${name(targetId)} ${isWolf ? 'É' : 'NÃO é'} assassino.`, `intel-verdict ${isWolf ? 'is-guilty' : 'is-clear'}`));
  }
  return out;
}

// Passive, finished or dead players: a calm, near-black screen (phones lie face up in a dark room).
function calmNight(v, name) {
  const dead = !v.you.alive;
  return [
    el('div', { className: 'calm-moon', attrs: { 'aria-hidden': 'true' } }, icon('moon')),
    text('h1', `Noite ${v.round}`, 'calm-title display'),
    text('p', dead ? 'Você foi eliminado. Observe em silêncio.' : 'Feche os olhos e aguarde…', 'calm-msg'),
    v.lastVote ? newsLine(voteNews(v, name), 'news-line--calm') : null,
    roleCard(v.you.role, { calm: true, intel: intelFor(v, name) }),
  ];
}

const PROMPT = { wolf: 'Escolha a vítima', seer: 'Quem você quer investigar?', doctor: 'Quem você quer proteger?' };

export function nightScreen(v, ctx) {
  const name = nameOf(v);
  if (!v.you.alive || !v.needsAction) return calmNight(v, name);
  const role = v.you.role;
  const me = v.you.id;
  const alive = v.players.filter((p) => p.alive);
  // The Anjo may protect themself (not the same person twice in a row); the others skip themselves.
  const candidates = role === 'wolf'
    ? alive.filter((p) => p.id !== me && !(v.wolfMates ?? []).includes(p.id))
    : alive.filter((p) => role === 'doctor' || p.id !== me);
  const pick = (p) => { ctx.choose(p); ctx.send({ type: 'night', target: p.id }); };
  // Neutral, dim copy for every acting role: the neighbour can't tell who is acting.
  return [
    phaseHeader('night', v.round, 'Sua vez'),
    v.lastVote ? newsLine(voteNews(v, name), 'news-line--calm') : null,
    roleCard(role, { calm: true, intel: intelFor(v, name, PROMPT[role]) }),
    el('div', { className: 'ask-block' },
      sectionTitle('Escolha alguém', 'ask'),
      text('p', 'Segure a carta para ver o que fazer.', 'ask-hint')),
    targetList(candidates, {
      onPick: pick,
      blockedId: role === 'doctor' ? v.blockedTargetId : undefined,
      blockedNote: 'Indisponível esta noite',
      actionIcon: 'arrow',
      tone: 'night',
    }),
  ];
}

export function dayScreen(v, ctx) {
  const name = nameOf(v);
  const killed = v.lastNight?.killedId;
  const news = killed ? `${name(killed)} foi morto durante a noite.` : 'Ninguém morreu esta noite.';
  const head = [
    phaseHeader('day', v.round, 'A cidade acorda'),
    el('article', { className: `gazette${killed ? ' gazette--death' : ''}` },
      el('div', { className: 'gazette-mast' }, text('span', 'Notícias da madrugada'), text('span', `Edição ${v.round}`)),
      text('p', news, 'gazette-head'),
      text('p', killed ? 'A cidade está de luto. Alguém aqui sabe o que aconteceu.' : 'O Anjo trabalhou bem, ou os assassinos erraram.', 'gazette-sub')),
  ];
  // Acting first (thumb reach), then the table and the secret card for reference.
  const tail = [
    el('section', { className: 'panel' },
      sectionTitle('Na mesa'),
      roster(v.players, { youId: v.you.id })),
    roleCard(v.you.role, { intel: intelFor(v, name) }),
  ];
  if (!v.you.alive) return [...head, note('Você foi eliminado e não vota.', 'skull', 'note--dead'), ...tail];
  if (!v.needsAction) {
    const chosen = ctx.chosen(v);
    return [...head, el('div', { className: 'voted' },
      note('Voto registrado. Aguardando os outros…', 'check', 'note--ok'),
      chosen ? text('p', `Você votou em ${chosen}.`, 'voted-who') : null), ...tail];
  }
  const pick = (p) => { ctx.choose(p); ctx.send({ type: 'vote', target: p.id }); };
  const others = v.players.filter((p) => p.alive && p.id !== v.you.id);
  return [...head,
    el('div', { className: 'ask-block' }, text('p', 'Discutam pessoalmente!', 'kicker'), sectionTitle('Em quem você vota?', 'ask')),
    targetList(others, { onPick: pick, actionIcon: 'vote', tone: 'day' }),
    ...tail];
}

const WIN = {
  villagers: { title: 'Os civis venceram!', sub: 'A cidade amanheceu em paz.', emblem: 'villager', team: ['villager', 'seer', 'doctor'] },
  wolves: { title: 'Os assassinos venceram!', sub: 'A cidade caiu nas sombras.', emblem: 'wolf', team: ['wolf'] },
  kamikaze: { title: 'O Kamikaze venceu!', sub: 'Ele queria exatamente isso.', emblem: 'kamikaze', team: ['kamikaze'] },
};

export function endedScreen(v, ctx) {
  const win = WIN[v.winner] ?? WIN.villagers;
  const mine = win.team.includes(v.you.role);
  return [
    el('section', { className: `banner win-${v.winner}` },
      el('div', { className: 'banner-emblem' }, emblem(win.emblem)),
      text('p', 'Fim de jogo', 'kicker'),
      text('h1', win.title, 'banner-title display'),
      text('p', win.sub, 'banner-sub'),
      text('p', mine ? `Você venceu como ${ROLE_NAMES[v.you.role]}.` : 'Não foi desta vez.', `banner-you${mine ? ' is-win' : ''}`)),
    el('section', { className: 'panel' },
      sectionTitle('Papéis revelados'),
      roster(v.players, { youId: v.you.id, variant: 'rows', won: (p) => win.team.includes(p.role) })),
    el('button', { type: 'button', className: 'btn btn-ghost btn-block', onclick: ctx.leave }, icon('logout'), text('span', 'Sair')),
  ];
}
