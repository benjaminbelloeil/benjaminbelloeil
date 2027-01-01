// Builds the static part of the README: name header, link buttons, project cards, tech stack, Readmade card and footer.
// To change any of them, edit NOW, PROJECTS or STACK below and push: header-cards.yml rebuilds the images.
// Icons are "folder/file" from Devicon, or "si:name#colour" from Simple Icons (no colour: the text colour).
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { C, frame, svg, text, variants } from './profile-cards.mjs';

const NOW = ['Now building JobBear', ', a job tracker that updates itself'];

// Each id is also the name of the app icon in project-icons/.
const PROJECTS = [
  { id: 'jobbear', name: 'JobBear', kind: 'Open-source web app',
    about: 'Reads recruiter emails, logs every status change and shows which channels get you replies.',
    tech: [['FastAPI', 'fastapi/fastapi-original'], ['React', 'react/react-original'], ['PostgreSQL', 'postgresql/postgresql-original']] },
  { id: 'whats-normal', name: 'What’s Normal', kind: 'iOS app for anxious flyers',
    about: 'Explains what is happening during a flight, with offline tracking and guided breathing.',
    tech: [['SwiftUI', 'swift/swift-original']] },
  { id: 'nudge', name: 'Nudge', kind: 'iOS app',
    about: 'Breaks a task into small steps based on your energy and mood. Shipped to the App Store in 24 hours.',
    tech: [['SwiftUI', 'swift/swift-original'], ['Foundation Models', 'si:apple']] },
  { id: 'kitsoft', name: 'KitSoft', kind: 'Web app, team of 4',
    about: 'Staffing and career platform built with Accenture: 89 API routes with role-based access.',
    tech: [['Next.js', 'si:nextdotjs'], ['TypeScript', 'typescript/typescript-original'], ['Supabase', 'supabase/supabase-original']] }
];

// Three groups of six, so every row is full in both layouts.
const STACK = [
  ['Mobile & web', [
    ['Swift', 'swift/swift-original'], ['TypeScript', 'typescript/typescript-original'],
    ['JavaScript', 'javascript/javascript-original'], ['React', 'react/react-original'],
    ['Next.js', 'si:nextdotjs'], ['Tailwind', 'tailwindcss/tailwindcss-original']
  ]],
  ['Backend & data', [
    ['Python', 'python/python-original'], ['FastAPI', 'fastapi/fastapi-original'],
    ['Node.js', 'nodejs/nodejs-original'], ['.NET', 'dot-net/dot-net-original'],
    ['PostgreSQL', 'postgresql/postgresql-original'], ['MongoDB', 'mongodb/mongodb-original']
  ]],
  ['Cloud & tools', [
    ['Docker', 'docker/docker-original'], ['AWS', 'amazonwebservices/amazonwebservices-original'],
    ['Google Cloud', 'googlecloud/googlecloud-original'], ['Git', 'git/git-original'],
    ['Xcode', 'xcode/xcode-original'], ['Figma', 'figma/figma-original']
  ]]
];

const LINKS = [
  ['linkedin', 'LinkedIn', 'linkedin/linkedin-original'],
  ['hackerrank', 'HackerRank', 'si:hackerrank#00EA64'],
  ['instagram', 'Instagram', 'si:instagram#E4405F'],
  ['spotify', 'Spotify', 'si:spotify#1DB954']
];

const modules = resolve(process.env.ICON_MODULES || 'node_modules');
const output = process.env.CARDS_OUTPUT_DIR || 'assets';

const sources = new Map();
for (const [, , source] of LINKS) sources.set(source);
for (const [, source] of [...STACK.flatMap(([, items]) => items), ...PROJECTS.flatMap((p) => p.tech)]) sources.set(source);
for (const source of sources.keys()) {
  const file = source.startsWith('si:') ? `simple-icons/icons/${source.slice(3).split('#')[0]}` : `devicon/icons/${source}`;
  sources.set(source, await readFile(`${modules}/${file}.svg`, 'utf8'));
}
for (const project of PROJECTS) {
  project.icon = `data:image/png;base64,${await readFile(new URL(`./project-icons/${project.id}.png`, import.meta.url), 'base64')}`;
}

function icon(source, theme) {
  let body = sources.get(source);
  if (source.startsWith('si:')) {
    const colour = source.split('#')[1];
    body = body.replace('<svg ', `<svg fill="${colour ? `#${colour}` : C.text}" `);
  } else if (theme === 'dark') {
    // AWS draws its lettering in a navy that disappears on the dark card.
    body = body.replaceAll('#252f3e', '#FFFFFF');
  }
  return `data:image/svg+xml;base64,${Buffer.from(body).toString('base64')}`;
}

const image = (x, y, size, href) => `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${href}"/>`;

// A contribution-graph pattern. strength(column) from 0 to 1 sets how dense and lit it is.
function pixels({ left, top, columns, rows, strength }) {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const cells = [];
  for (let c = 0; c < columns; c++) {
    const s = strength(c);
    for (let r = 0; r < rows; r++) {
      if (random() > 0.25 + s * 0.75) continue;
      const lit = random() < s * 0.5;
      const fill = lit ? (random() < 0.2 ? C.orange : C.green) : C.cell;
      const opacity = (lit ? 0.3 + random() * 0.7 : 0.4 + s * 0.6).toFixed(2);
      const twinkle = lit && random() < 0.5 ? ` class="twinkle" style="animation-delay:${(-random() * 6).toFixed(1)}s"` : '';
      cells.push(`<g opacity="${opacity}"><rect${twinkle} x="${left + c * 20}" y="${(top + r * 20).toFixed(1)}" width="16" height="16" rx="3" fill="${fill}"/></g>`);
    }
  }
  return cells;
}

// Denser towards the right edge of the header.
function headerPixels(w, h, columns) {
  const rows = Math.floor((h - 40) / 20);
  return pixels({ left: w - 28 - columns * 20, top: (h - rows * 20 + 4) / 2, columns, rows, strength: (c) => (c + 1) / columns });
}

const twinkleStyle = `<style>
.twinkle { animation: twinkle 6s ease-in-out infinite }
@keyframes twinkle { 50% { opacity: .25 } }
@media (prefers-reduced-motion: reduce) { .twinkle { animation: none } }
</style>`;

function header(mobile) {
  const label = `Benjamin Belloeil. Full-stack software and mobile apps. Monterrey, Mexico. ${NOW.join('')}.`;
  const now = (x, y, value, size) => [
    `<circle class="twinkle" cx="${x + 4}" cy="${y - 5}" r="4" fill="${C.green}"/>`,
    text(x + 16, y, value, { size, fill: C.soft })
  ];
  if (mobile) {
    return svg(420, 240, label, [
      twinkleStyle, frame(0, 0, 420, 240), headerPixels(420, 240, 5),
      text(24, 70, 'Benjamin', { size: 46, weight: 700 }), text(24, 118, 'Belloeil', { size: 46, weight: 700 }),
      text(24, 156, 'Full-stack software & mobile apps', { size: 15, fill: C.soft }),
      text(24, 179, 'Monterrey, Mexico', { size: 13, fill: C.muted }),
      now(24, 211, NOW[0], 14)
    ]);
  }
  return svg(900, 220, label, [
    twinkleStyle, frame(0, 0, 900, 220), headerPixels(900, 220, 11),
    text(32, 92, 'Benjamin Belloeil', { size: 64, weight: 700 }),
    text(35, 129, 'Full-stack software & mobile apps', { size: 19, fill: C.soft }),
    text(35, 155, 'Monterrey, Mexico', { size: 15, fill: C.muted }),
    now(35, 188, NOW.join(''), 15)
  ]);
}

// Dense at both ends and empty in the middle, closing the page with the header's pattern.
function footer(mobile) {
  const [w, columns] = mobile ? [420, 21] : [900, 45];
  const middle = (columns - 1) / 2;
  return svg(w, 36, 'Decorative contribution graph pattern', [
    twinkleStyle, pixels({ left: 2, top: 0, columns, rows: 2, strength: (c) => Math.abs(c - middle) / middle })
  ]);
}

// The Readmade logo on a 32 by 32 grid. Its pieces land one after the other.
const MARK = [
  ['#39d353', 'M6.5 5.5h5.7v21H6.5z'],
  ['#8df09d', 'M12.2 5.5h6.3a6.5 6.5 0 0 1 6.5 6.5h-5.7a1.3 1.3 0 0 0-1.3-1.3h-5.8z'],
  ['#26a641', 'M25 12a6.5 6.5 0 0 1-6.5 6.5h-6.3v-5.2h5.8a1.3 1.3 0 0 0 1.3-1.3z'],
  ['#ff8a1f', 'M12.2 18.5h6.3l6.8 8h-7z']
];

const readmadeStyle = `<style>
.piece { animation: land .6s cubic-bezier(.2,.8,.2,1) backwards }
.arrow { animation: nudge 2.4s ease-in-out infinite }
@keyframes land { from { opacity: 0; transform: translateY(-9px) } }
@keyframes nudge { 50% { transform: translateX(4px) } }
@media (prefers-reduced-motion: reduce) { .piece, .arrow { animation: none } }
</style>`;

// The credit: logo and name on the left, pixels building up to a button on the right.
function readmade(mobile) {
  const [w, h, pad, size] = mobile ? [420, 92, 20, 52] : [900, 112, 28, 60];
  const top = (h - size) / 2;
  const left = pad + size + (mobile ? 14 : 20);
  const [bw, bh] = mobile ? [136, 40] : [148, 44];
  const bx = w - pad - bw;
  const by = (h - bh) / 2;
  const arrow = bx + bw - (mobile ? 28 : 34);
  return svg(w, h, 'This profile is built with Readmade. Make yours at readmade.dev.', [
    twinkleStyle, readmadeStyle, frame(0, 0, w, h),
    !mobile && pixels({ left: 424, top: 18, columns: 14, rows: 4, strength: (c) => (c + 1) / 14 }),
    `<g transform="translate(${pad} ${top}) scale(${size / 32})"><rect width="32" height="32" rx="8" fill="#0B0F0C"/><rect x=".25" y=".25" width="31.5" height="31.5" rx="7.75" fill="none" stroke="${C.border}" stroke-width=".5"/>`,
    MARK.map(([fill, d], i) => `<path class="piece" style="animation-delay:${(0.15 + i * 0.14).toFixed(2)}s" fill="${fill}" d="${d}"/>`),
    '</g>',
    text(left, mobile ? 39 : 46, 'This profile is built with', { size: mobile ? 12 : 14, fill: C.muted }),
    `<text x="${left}" y="${mobile ? 66 : 80}" font-size="${mobile ? 27 : 34}" letter-spacing="-.8" font-weight="600" fill="${C.text}">read<tspan font-weight="800" fill="${C.green}">made</tspan></text>`,
    `<rect x="${bx}" y="${by}" width="${bw}" height="${bh}" rx="${bh / 2}" fill="#39D353"/>`,
    text(bx + (mobile ? 18 : 22), by + bh / 2 + 5, 'Make yours', { size: mobile ? 14 : 15, weight: 700, fill: '#0B0F0C' }),
    `<path class="arrow" d="M${arrow} ${h / 2}h11m-5 -5l5 5l-5 5" fill="none" stroke="#0B0F0C" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>`
  ]);
}

// Four links sit edge to edge at 25% width each. Shifting each button inside its image
// leaves even gaps while the row's outer edges stay flush with the cards.
function link(name, href, position, mobile) {
  const [w, h, gap] = mobile ? [105, 66, 8] : [225, 52, 12];
  const x = (position * gap) / LINKS.length;
  const width = w - gap + gap / LINKS.length;
  const center = x + width / 2;
  if (mobile) {
    return svg(w, h, name, [
      frame(x, 0, width, h), image(center - 11, 12, 22, href),
      text(center, 53, name, { size: 12, weight: 600, anchor: 'middle' })
    ]);
  }
  // Icon and label are centred together, using an approximate label width.
  const start = center - (32 + name.length * 8.4) / 2;
  return svg(w, h, name, [
    frame(x, 0, width, h), image(start.toFixed(1), 15, 22, href),
    text((start + 32).toFixed(1), 32, name, { size: 16, weight: 600 })
  ]);
}

function wrap(value, limit) {
  const lines = [''];
  for (const word of value.split(' ')) {
    const line = `${lines.at(-1)} ${word}`.trim();
    if (line.length > limit) lines.push(word);
    else lines[lines.length - 1] = line;
  }
  return lines;
}

// Two cards sit edge to edge at 50% width each, with the gap built in like the links.
function project({ name, kind, about, tech, icon: app }, position, mobile, theme) {
  const [w, h, gap] = mobile ? [210, 240, 8] : [450, 182, 12];
  const x = (position * gap) / 2;
  const width = w - gap / 2;
  const pad = mobile ? 16 : 26;
  const left = x + pad;
  const size = mobile ? 44 : 56;
  const label = `${name}, ${kind}. ${about} Built with ${tech.map(([t]) => t).join(', ')}.`;
  const appIcon = [
    `<clipPath id="app"><rect x="${left}" y="${pad}" width="${size}" height="${size}" rx="${size * 0.23}"/></clipPath>`,
    `<g clip-path="url(#app)">${image(left, pad, size, app)}</g>`,
    `<rect x="${left + 0.5}" y="${pad + 0.5}" width="${size - 1}" height="${size - 1}" rx="${size * 0.23}" fill="none" stroke="${C.border}"/>`
  ];
  if (mobile) {
    return svg(w, h, label, [
      frame(x, 0, width, h), appIcon,
      text(left, 86, name, { size: 17, weight: 600 }), text(left, 105, kind, { size: 12, fill: C.muted }),
      wrap(about, 27).map((line, i) => text(left, 131 + i * 18, line, { size: 13, fill: C.soft })),
      tech.map(([, source], i) => image(left + i * 26, h - 34, 18, icon(source, theme)))
    ]);
  }
  let next = left;
  return svg(w, h, label, [
    frame(x, 0, width, h), appIcon,
    text(left + 72, 51, name, { size: 19, weight: 600 }), text(left + 72, 72, kind, { size: 13, fill: C.muted }),
    wrap(about, 56).map((line, i) => text(left, 110 + i * 20, line, { fill: C.soft })),
    tech.map(([title, source]) => {
      const at = next;
      next += 38 + title.length * 6.6;
      return [image(at.toFixed(1), 147, 16, icon(source, theme)), text((at + 22).toFixed(1), 159, title, { size: 12, fill: C.muted })];
    })
  ]);
}

function stack(mobile, theme) {
  const w = mobile ? 420 : 900;
  const pad = mobile ? 18 : 24;
  const columns = mobile ? 6 : 3;
  const size = mobile ? 32 : 36;
  const row = mobile ? 68 : 78;
  const group = mobile ? w - pad * 2 : (w - pad * 2) / STACK.length;
  const inset = mobile ? 0 : 6;
  const pitch = (group - inset * 2) / columns;
  const height = 52 + (6 / columns) * row + 4;
  const h = mobile ? height * STACK.length : height;
  const body = STACK.map(([title, items], i) => {
    const [x, y] = mobile ? [pad, i * height] : [pad + i * group, 0];
    return [
      i > 0 && (mobile
        ? `<path d="M${pad + 8} ${y + 0.5}H${w - pad - 8}" stroke="${C.grid}"/>`
        : `<path d="M${x + 0.5} 28V${h - 28}" stroke="${C.grid}"/>`),
      text(x + (mobile ? 8 : i ? 26 : 8), y + 36, title, { size: 15, weight: 600 }),
      items.map(([name, source], n) => {
        const cx = x + inset + ((n % columns) + 0.5) * pitch;
        const top = y + 54 + Math.floor(n / columns) * row;
        return [
          image((cx - size / 2).toFixed(1), top, size, icon(source, theme)),
          text(cx.toFixed(1), top + size + 17, name, { size: mobile ? 10 : 11, fill: C.muted, anchor: 'middle' })
        ];
      })
    ];
  });
  return svg(w, h, STACK.map(([title, items]) => `${title}: ${items.map(([n]) => n).join(', ')}`).join('. '), [frame(0, 0, w, h), body]);
}

const files = [
  ...variants('header', header),
  ...variants('footer', footer),
  ...variants('readmade', readmade),
  ...variants('stack', stack),
  ...LINKS.flatMap(([id, name, source], i) => variants(`link-${id}`, (mobile, theme) => link(name, icon(source, theme), i, mobile))),
  ...PROJECTS.flatMap((p, i) => variants(`project-${p.id}`, (mobile, theme) => project(p, i % 2, mobile, theme)))
];
for (const [name, content] of files) await writeFile(resolve(output, name), content);
console.log(`Wrote ${files.map(([name]) => name).join(', ')}`);
