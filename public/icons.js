// Inline SVG icons and role emblems, built with createElementNS from static,
// developer-controlled path data (never from player or server text).
const NS = 'http://www.w3.org/2000/svg';

// Each shape is [tag, attributes, cls]; cls picks the paint mode in CSS:
//   (none) = stroke only, 'f' = solid fill, 's' = soft tinted fill + stroke.
function build(viewBox, shapes, className) {
  const root = document.createElementNS(NS, 'svg');
  root.setAttribute('viewBox', viewBox);
  root.setAttribute('aria-hidden', 'true');
  root.setAttribute('focusable', 'false');
  root.setAttribute('class', className);
  shapes.forEach(([tag, attrs, cls]) => {
    const node = document.createElementNS(NS, tag);
    Object.entries(attrs).forEach(([k, v]) => node.setAttribute(k, String(v)));
    if (cls) node.setAttribute('class', cls);
    root.append(node);
  });
  return root;
}

const p = (d, cls) => ['path', { d }, cls];
const c = (cx, cy, r, cls) => ['circle', { cx, cy, r }, cls];

// 24x24 stroke icons (Lucide-style geometry).
const ICONS = {
  moon: [p('M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z')],
  sun: [c(12, 12, 4), p('M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41')],
  copy: [['rect', { x: 8, y: 8, width: 14, height: 14, rx: 2 }], p('M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2')],
  share: [c(18, 5, 3), c(6, 12, 3), c(18, 19, 3), p('M8.59 13.51l6.83 3.98M15.41 6.51l-6.82 3.98')],
  crown: [p('M11.56 3.27a.5.5 0 0 1 .88 0l2.95 5.6a1 1 0 0 0 1.52.3l4.27-3.67a.5.5 0 0 1 .8.52l-2.83 10.25a1 1 0 0 1-.96.73H5.81a1 1 0 0 1-.96-.73L2.02 6.02a.5.5 0 0 1 .8-.52l4.28 3.67a1 1 0 0 0 1.51-.3z'), p('M5 21h14')],
  check: [p('M20 6 9 17l-5-5')],
  skull: [c(9, 12, 1), c(15, 12, 1), p('M8 20v2h8v-2'), p('M16 20a2 2 0 0 0 1.56-3.25 8 8 0 1 0-11.12 0A2 2 0 0 0 8 20')],
  eye: [p('M2.06 12.35a1 1 0 0 1 0-.7 10.75 10.75 0 0 1 19.88 0 1 1 0 0 1 0 .7 10.75 10.75 0 0 1-19.88 0'), c(12, 12, 3)],
  hand: [p('M18 11V6a2 2 0 0 0-4 0M14 10V4a2 2 0 0 0-4 0v2M10 10.5V6a2 2 0 0 0-4 0v8'), p('M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15')],
  phones: [['rect', { x: 2, y: 4, width: 9, height: 16, rx: 2 }], ['rect', { x: 13, y: 4, width: 9, height: 16, rx: 2 }], p('M6.5 17h.01M17.5 17h.01')],
  logout: [p('M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4'), p('m16 17 5-5-5-5'), p('M21 12H9')],
  arrow: [p('M5 12h14'), p('m12 5 7 7-7 7')],
  plus: [p('M12 5v14M5 12h14')],
  ban: [c(12, 12, 10), p('m4.9 4.9 14.2 14.2')],
  shield: [p('M20 13c0 5-3.5 7.5-7.66 8.95a1 1 0 0 1-.67-.01C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.24-2.72a1.17 1.17 0 0 1 1.52 0C14.51 3.81 17 5 19 5a1 1 0 0 1 1 1z')],
  vote: [p('m9 12 2 2 4-4'), p('M5 7c0-1.1.9-2 2-2h10a2 2 0 0 1 2 2v12H5V7Z'), p('M22 19H2')],
};

// 64x64 role emblems: hand-drawn, distinctive silhouettes for each role.
const EMBLEMS = {
  villager: [ // noir fedora over a face: the ordinary citizen
    p('M12 58c0-12 9-17 20-17s20 5 20 17', 's'),
    c(32, 30, 8, 's'),
    p('M20 24l2.5-11q4-5 9.5-1.5 5.5-3.5 9.5 1.5L44 24Z', 'f'),
    p('M12 24q20 6 40 0'),
  ],
  wolf: [ // dagger with a drop of blood
    p('M32 60l-5.5-28h11Z', 's'),
    p('M32 35v19'),
    p('M18 28q14 6 28 0'),
    ['rect', { x: 29, y: 12, width: 6, height: 14, rx: 2 }, 's'],
    c(32, 8.5, 3.5, 'f'),
    p('M47 46s-3.5 4.6-3.5 7a3.5 3.5 0 0 0 7 0c0-2.4-3.5-7-3.5-7Z', 'f'),
  ],
  seer: [ // magnifying glass with an open eye
    c(27, 27, 16, 's'),
    p('M39 39l15 15'),
    p('M16 27q11-9 22 0-11 9-22 0Z'),
    c(27, 27, 3.5, 'f'),
  ],
  doctor: [ // halo and wings
    ['ellipse', { cx: 32, cy: 10, rx: 10, ry: 3.5 }],
    c(32, 22, 5, 'f'),
    p('M32 30l-7 26h14Z', 's'),
    p('M28 34C21 25 9 24 4 30c4 2 6 4 6 6-4 2-4 6-2 8 6 0 14-2 19-6', 's'),
    p('M36 34c7-9 19-10 24-4-4 2-6 4-6 6 4 2 4 6 2 8-6 0-14-2-19-6', 's'),
  ],
  kamikaze: [ // bomb with a lit fuse
    c(28, 39, 17, 's'),
    p('M19 33q2-6 8-8'),
    p('M36 23l5-5'),
    p('M41 17q5-8 11-6'),
    p('M55 2v4M55 13v4M48 9.5h3.5M58.5 9.5H62M50 4.5l2 2M58 12.5l2 2M60 4.5l-2 2'),
  ],
  logo: [ // crescent moon cut by a dagger
    p('M40 6a24 24 0 1 0 18 34A19 19 0 1 1 40 6Z', 's'),
    p('M30 60l-4.5-23h9Z', 'f'),
    p('M19 34q11 5 22 0'),
    ['rect', { x: 27.5, y: 20, width: 5, height: 12, rx: 1.5 }, 's'],
    c(30, 16.5, 3, 'f'),
  ],
};

export const icon = (name, className = '') => build('0 0 24 24', ICONS[name], `ico ${className}`.trim());
export const emblem = (role, className = '') => build('0 0 64 64', EMBLEMS[role] ?? EMBLEMS.villager, `emblem ${className}`.trim());
