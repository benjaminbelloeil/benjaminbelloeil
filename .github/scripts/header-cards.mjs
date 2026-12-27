// Builds the static part of the README: name header, link buttons and tech stack.
// To change the stack, edit STACK below and push: header-cards.yml rebuilds the images.
// Icons are "folder/file" from Devicon, or "si:name#colour" from Simple Icons.
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { C, frame, svg, text } from './profile-cards.mjs';

const STACK = [
  ['Languages & web', [
    ['Swift', 'swift/swift-original'], ['TypeScript', 'typescript/typescript-original'],
    ['JavaScript', 'javascript/javascript-original'], ['Python', 'python/python-original'],
    ['C++', 'cplusplus/cplusplus-original'], ['HTML5', 'html5/html5-original'],
    ['CSS3', 'css3/css3-original'], ['Next.js', 'si:nextdotjs#FFFFFF'],
    ['React', 'react/react-original'], ['Vue', 'vuejs/vuejs-original'],
    ['Angular', 'angular/angular-original'], ['Tailwind', 'tailwindcss/tailwindcss-original']
  ]],
  ['Backend, cloud & databases', [
    ['Node.js', 'nodejs/nodejs-original'], ['Express', 'si:express#FFFFFF'],
    ['FastAPI', 'fastapi/fastapi-original'], ['Flask', 'si:flask#FFFFFF'],
    ['.NET', 'dot-net/dot-net-original'], ['GraphQL', 'graphql/graphql-plain'],
    ['AWS', 'amazonwebservices/amazonwebservices-original'], ['Azure', 'azure/azure-original'],
    ['Google Cloud', 'googlecloud/googlecloud-original'], ['Firebase', 'firebase/firebase-original'],
    ['Docker', 'docker/docker-original'], ['Kubernetes', 'kubernetes/kubernetes-original'],
    ['MongoDB', 'mongodb/mongodb-original'], ['MySQL', 'mysql/mysql-original'],
    ['PostgreSQL', 'postgresql/postgresql-original'], ['SQLite', 'sqlite/sqlite-original'],
    ['Oracle', 'oracle/oracle-original']
  ]],
  ['Science & hardware', [
    ['NumPy', 'numpy/numpy-original'], ['Jupyter', 'jupyter/jupyter-original'],
    ['MATLAB', 'matlab/matlab-original'], ['LaTeX', 'si:latex#FFFFFF'],
    ['Arduino', 'arduino/arduino-original'], ['Raspberry Pi', 'raspberrypi/raspberrypi-original'],
    ['Apple', 'si:apple#F8F8F2']
  ]],
  ['Development tools', [
    ['Bash', 'si:gnubash#FFFFFF'], ['Git', 'git/git-original'], ['GitHub', 'si:github#FFFFFF'],
    ['GitLab', 'gitlab/gitlab-original'], ['VS Code', 'vscode/vscode-original'],
    ['Xcode', 'xcode/xcode-original'], ['JetBrains', 'jetbrains/jetbrains-original'],
    ['npm', 'npm/npm-original'], ['ESLint', 'eslint/eslint-original'],
    ['pytest', 'pytest/pytest-original'], ['Markdown', 'si:markdown#FFFFFF']
  ]],
  ['Design & collaboration', [
    ['Figma', 'figma/figma-original'], ['Canva', 'canva/canva-original'],
    ['Behance', 'behance/behance-original'], ['Confluence', 'confluence/confluence-original'],
    ['Jira', 'jira/jira-original'], ['Notion', 'notion/notion-original'],
    ['Slack', 'slack/slack-original'], ['Google', 'google/google-original'],
    ['LinkedIn', 'linkedin/linkedin-original']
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

async function icon(source) {
  let body;
  if (source.startsWith('si:')) {
    const [name, colour] = source.slice(3).split('#');
    body = (await readFile(`${modules}/simple-icons/icons/${name}.svg`, 'utf8')).replace('<svg ', `<svg fill="#${colour}" `);
  } else {
    // AWS draws its lettering in a navy that disappears on the dark card.
    body = (await readFile(`${modules}/devicon/icons/${source}.svg`, 'utf8')).replaceAll('#252f3e', '#FFFFFF');
  }
  return `data:image/svg+xml;base64,${Buffer.from(body).toString('base64')}`;
}

const image = (x, y, size, href) => `<image x="${x}" y="${y}" width="${size}" height="${size}" href="${href}"/>`;

// A contribution-graph pattern that gets denser towards the right edge.
function pixels(w, h, columns) {
  let seed = 11;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const rows = Math.floor((h - 40) / 20);
  const top = (h - rows * 20 + 4) / 2;
  const cells = [];
  for (let c = 0; c < columns; c++) {
    for (let r = 0; r < rows; r++) {
      const strength = (c + 1) / columns;
      if (random() > 0.25 + strength * 0.75) continue;
      const lit = random() < strength * 0.5;
      const fill = lit ? (random() < 0.2 ? C.orange : C.green) : '#2A2A2A';
      const opacity = (lit ? 0.3 + random() * 0.7 : 0.4 + strength * 0.6).toFixed(2);
      const twinkle = lit && random() < 0.5 ? ` class="twinkle" style="animation-delay:${(-random() * 6).toFixed(1)}s"` : '';
      cells.push(`<g opacity="${opacity}"><rect${twinkle} x="${w - 28 - (columns - c) * 20}" y="${(top + r * 20).toFixed(1)}" width="16" height="16" rx="3" fill="${fill}"/></g>`);
    }
  }
  return cells;
}

const twinkleStyle = `<style>
.twinkle { animation: twinkle 6s ease-in-out infinite }
@keyframes twinkle { 50% { opacity: .25 } }
@media (prefers-reduced-motion: reduce) { .twinkle { animation: none } }
</style>`;

function header(mobile) {
  const label = 'Benjamin Belloeil. Full-stack software and mobile apps. Monterrey, Mexico.';
  if (mobile) {
    return svg(420, 220, label, [
      twinkleStyle, frame(0, 0, 420, 220), pixels(420, 220, 5),
      text(24, 74, 'Benjamin', { size: 46, weight: 700 }), text(24, 122, 'Belloeil', { size: 46, weight: 700 }),
      text(24, 162, 'Full-stack software & mobile apps', { size: 15, fill: C.soft }),
      text(24, 186, 'Monterrey, Mexico', { size: 13, fill: C.muted })
    ]);
  }
  return svg(900, 200, label, [
    twinkleStyle, frame(0, 0, 900, 200), pixels(900, 200, 11),
    text(32, 98, 'Benjamin Belloeil', { size: 64, weight: 700 }),
    text(35, 136, 'Full-stack software & mobile apps', { size: 19, fill: C.soft }),
    text(35, 164, 'Monterrey, Mexico', { size: 15, fill: C.muted })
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

function stack(icons, mobile) {
  const w = mobile ? 420 : 900;
  const pad = mobile ? 18 : 24;
  const columns = mobile ? 6 : 12;
  const size = mobile ? 32 : 36;
  const row = mobile ? 68 : 78;
  const pitch = (w - pad * 2) / columns;
  const body = [];
  let y = 0;
  STACK.forEach(([title, items], i) => {
    if (i) body.push(`<path d="M${pad + 8} ${y + 0.5}H${w - pad - 8}" stroke="${C.grid}"/>`);
    body.push(text(pad + 8, y + 34, title, { size: 15, weight: 600 }));
    items.forEach(([name], n) => {
      const cx = pad + ((n % columns) + 0.5) * pitch;
      const top = y + 52 + Math.floor(n / columns) * row;
      body.push(image((cx - size / 2).toFixed(1), top, size, icons.get(name)));
      body.push(text(cx.toFixed(1), top + size + 17, name, { size: mobile ? 10 : 11, fill: C.muted, anchor: 'middle' }));
    });
    y += 52 + Math.ceil(items.length / columns) * row + 4;
  });
  return svg(w, y, STACK.map(([title, items]) => `${title}: ${items.map(([n]) => n).join(', ')}`).join('. '), [frame(0, 0, w, y), body]);
}

const icons = new Map();
for (const [, items] of STACK) for (const [name, source] of items) icons.set(name, await icon(source));

const files = [
  ['header.svg', header(false)], ['header-mobile.svg', header(true)],
  ['stack.svg', stack(icons, false)], ['stack-mobile.svg', stack(icons, true)]
];
for (const [i, [id, name, source]] of LINKS.entries()) {
  const href = await icon(source);
  files.push([`link-${id}.svg`, link(name, href, i, false)], [`link-${id}-mobile.svg`, link(name, href, i, true)]);
}
for (const [name, content] of files) await writeFile(resolve(output, name), content);
console.log(`Wrote ${files.map(([name]) => name).join(', ')}`);
