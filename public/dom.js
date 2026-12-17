// DOM helpers. SECURITY: player and server text only ever goes through
// textContent / createTextNode; there is no innerHTML anywhere in the client.

export function el(tag, props = {}, ...children) {
  const node = document.createElement(tag);
  const { onclick, className, dataset, attrs, ...rest } = props;
  if (className) node.className = className;
  if (onclick) node.addEventListener('click', onclick);
  if (dataset) Object.entries(dataset).forEach(([k, v]) => { node.dataset[k] = v; });
  if (attrs) Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, v));
  Object.entries(rest).forEach(([k, v]) => { node[k] = v; });
  children.flat().filter((c) => c !== null && c !== undefined && c !== false && c !== '')
    .forEach((c) => node.append(c));
  return node;
}

export const text = (tag, str, className) => el(tag, { textContent: str, className });

export const ROLE_NAMES = {
  villager: 'Civil', wolf: 'Assassino', seer: 'Investigador', doctor: 'Anjo', kamikaze: 'Kamikaze',
};

export const ROLE_GOALS = {
  villager: 'Descubra quem são os assassinos e elimine-os na votação do dia.',
  wolf: 'À noite, escolha uma vítima com seus parceiros. De dia, finja inocência.',
  seer: 'Toda noite, investigue alguém e descubra se é assassino.',
  doctor: 'Toda noite, proteja alguém. Pode ser você, mas nunca a mesma pessoa duas noites seguidas.',
  kamikaze: 'Seu objetivo: ser eliminado pelos civis na votação. Se os assassinos te matarem, você perde.',
};

// Stable hue per nickname so each player keeps the same avatar colour everywhere.
function hueOf(name) {
  let h = 2166136261;
  for (const ch of name) h = Math.imul(h ^ ch.codePointAt(0), 16777619);
  return Math.round(((h >>> 0) % 997) * 137.508) % 360; // golden-angle spread
}

function initials(name) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = Array.from(words[0] ?? '?');
  const digits = first.join('').match(/\d+$/)?.[0];
  const chars = words.length > 1 ? [first[0], Array.from(words[1])[0]]
    : digits && digits.length < first.length ? [first[0], digits.slice(-2)] : first.slice(0, 2);
  return chars.join('').toUpperCase();
}

export function avatar(name, className = '') {
  const node = el('span', { className: `avatar ${className}`.trim(), textContent: initials(name), attrs: { 'aria-hidden': 'true' } });
  node.style.setProperty('--h', String(hueOf(name))); // CSSOM, allowed by the CSP
  return node;
}

// Index used by CSS for staggered entrance animations.
export function stagger(nodes, step = 1) {
  nodes.forEach((n, i) => { if (n instanceof HTMLElement) n.style.setProperty('--i', String(i * step)); });
  return nodes;
}

export async function copyText(value) {
  try {
    await navigator.clipboard.writeText(value);
    return true;
  } catch {
    const area = el('textarea', { value, readOnly: true, className: 'sr-only' });
    document.body.append(area);
    area.select();
    let ok = false;
    try { ok = document.execCommand('copy'); } catch { ok = false; }
    area.remove();
    return ok;
  }
}
