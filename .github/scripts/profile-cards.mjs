// Regenerates the README activity cards from the GitHub GraphQL API.
// Every card is written four times: a 900px layout and a 420px "-mobile" layout, each in dark and "-light".
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const THEMES = {
  dark: {
    surface: '#111111', border: '#383838', grid: '#262626', cell: '#2A2A2A', ring: '#3D2A18',
    text: '#F1F1F1', soft: '#CACACA', muted: '#A0A0A0', green: '#3FB950', orange: '#FF9A3C'
  },
  light: {
    surface: '#FFFFFF', border: '#D1D9E0', grid: '#E6EAEF', cell: '#E1E5EA', ring: '#FBE3CF',
    text: '#1F2328', soft: '#424A53', muted: '#59636E', green: '#2DA44E', orange: '#E8751A'
  }
};
// The palette being drawn with. variants() switches it between renders.
export const C = { ...THEMES.dark };

// Draws a card in every layout and theme, as [file name, content] pairs.
export const variants = (name, draw) => Object.keys(THEMES).flatMap((theme) => {
  Object.assign(C, THEMES[theme]);
  return [false, true].map((mobile) =>
    [`${name}${mobile ? '-mobile' : ''}${theme === 'light' ? '-light' : ''}.svg`, draw(mobile, theme)]);
});
const DAY = 86_400_000;
const MAX_LANGUAGES = 5;

/* ---------- data ---------- */

async function graphql(query, variables, attempt = 1) {
  try {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: { Authorization: `bearer ${process.env.GITHUB_TOKEN}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ query, variables }),
      signal: AbortSignal.timeout(30_000)
    });
    const body = await res.json();
    if (!res.ok || body.errors) throw new Error(JSON.stringify(body.errors || body));
    return body.data;
  } catch (error) {
    if (attempt >= 4) throw error;
    await new Promise((done) => setTimeout(done, attempt * 3000));
    return graphql(query, variables, attempt + 1);
  }
}

export async function fetchProfile(login) {
  const { user } = await graphql(`query($login: String!) { user(login: $login) {
    pullRequests { totalCount }
    issues { totalCount }
    repositoriesContributedTo(contributionTypes: [COMMIT, PULL_REQUEST, ISSUE, PULL_REQUEST_REVIEW]) { totalCount }
    contributionsCollection { contributionYears }
  } }`, { login });

  const repos = [];
  for (let after = null, more = true; more;) {
    const page = (await graphql(`query($login: String!, $after: String) { user(login: $login) {
      repositories(first: 100, after: $after, ownerAffiliations: OWNER, privacy: PUBLIC) {
        pageInfo { hasNextPage endCursor }
        nodes { isFork stargazerCount primaryLanguage { name color } }
      }
    } }`, { login, after })).user.repositories;
    repos.push(...page.nodes);
    ({ hasNextPage: more, endCursor: after } = page.pageInfo);
  }

  // The calendar spans at most one year per request.
  const days = new Map();
  let commits = 0;
  for (const year of user.contributionsCollection.contributionYears) {
    const { contributionsCollection: c } = (await graphql(`query($login: String!, $from: DateTime!, $to: DateTime!) {
      user(login: $login) { contributionsCollection(from: $from, to: $to) {
        totalCommitContributions
        contributionCalendar { weeks { contributionDays { date contributionCount } } }
      } }
    }`, { login, from: `${year}-01-01T00:00:00Z`, to: `${year}-12-31T23:59:59Z` })).user;
    commits += c.totalCommitContributions;
    for (const week of c.contributionCalendar.weeks) {
      for (const day of week.contributionDays) days.set(day.date, day.contributionCount);
    }
  }

  return {
    days, repos, commits,
    pullRequests: user.pullRequests.totalCount,
    issues: user.issues.totalCount,
    contributedTo: user.repositoriesContributedTo.totalCount
  };
}

export function summarize(profile, today) {
  const { days, repos } = profile;
  const at = (offset) => new Date(Date.parse(today) - offset * DAY).toISOString().slice(0, 10);
  const count = (date) => days.get(date) || 0;

  // 53 Sunday-to-Saturday weeks, the last one in progress.
  const weekday = new Date(today).getUTCDay();
  const weeks = Array.from({ length: 53 }, (_, i) => {
    const start = weekday + (52 - i) * 7;
    let total = 0;
    for (let d = 0; d < 7; d++) if (start - d >= 0) total += count(at(start - d));
    return { start: at(start), total };
  });

  const window = (from) => Array.from({ length: 365 }, (_, i) => count(at(from + i)));
  const sum = (values) => values.reduce((a, b) => a + b, 0);
  const year = window(0);

  const dates = [...days.keys()].filter((d) => d <= today).sort();
  const none = { length: 0, start: null, end: null };
  let longest = none;
  let run = none;
  let previous = none;
  for (const date of dates) {
    previous = run;
    run = days.get(date) > 0 ? { length: run.length + 1, start: run.start || date, end: date } : none;
    if (run.length > longest.length) longest = run;
  }
  // An empty today doesn't break the streak until the day is over.
  const current = dates.at(-1) === today && count(today) === 0 ? previous : run;

  const languages = new Map();
  for (const { isFork, primaryLanguage: l } of repos) {
    if (isFork || !l) continue;
    languages.set(l.name, { ...l, repos: (languages.get(l.name)?.repos || 0) + 1 });
  }

  return {
    ...profile, today, weeks, current, longest,
    lastYear: sum(year), activeDays: year.filter(Boolean).length,
    yearBefore: sum(window(365)),
    total: sum(dates.map(count)),
    firstDate: dates.find((d) => days.get(d) > 0) || today,
    stars: repos.reduce((n, r) => n + r.stargazerCount, 0),
    languages: [...languages.values()].sort((a, b) => b.repos - a.repos || a.name.localeCompare(b.name))
  };
}

/* ---------- drawing ---------- */

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
const num = (n) => n.toLocaleString('en-US');
const date = (d, options = { month: 'short', day: 'numeric' }) =>
  new Date(d).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
const withYear = { month: 'short', day: 'numeric', year: 'numeric' };

export const text = (x, y, value, { size = 14, fill = C.text, weight = 400, anchor = 'start' } = {}) =>
  `<text x="${x}" y="${y}" font-size="${size}" fill="${fill}" font-weight="${weight}" text-anchor="${anchor}">${esc(value)}</text>`;
export const frame = (x, y, w, h) =>
  `<rect x="${x + 0.5}" y="${y + 0.5}" width="${w - 1}" height="${h - 1}" rx="12" fill="${C.surface}" stroke="${C.border}"/>`;

// Animations only describe the starting state, so a renderer without them still shows everything.
export const svg = (w, h, label, body) => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="${esc(label)}">
<style>
text { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Ubuntu, "Helvetica Neue", Arial, sans-serif }
.up { transform-box: fill-box; transform-origin: bottom; animation: up .7s cubic-bezier(.2,.8,.2,1) backwards }
.right { transform-box: fill-box; transform-origin: left; animation: right .8s cubic-bezier(.2,.8,.2,1) backwards }
.ring { animation: ring 1s cubic-bezier(.2,.8,.2,1) backwards }
@keyframes up { from { transform: scaleY(0) } }
@keyframes right { from { transform: scaleX(0) } }
@keyframes ring { from { stroke-dasharray: 0 1000 } }
@media (prefers-reduced-motion: reduce) { .up, .right, .ring { animation: none } }
</style>
${body.flat(Infinity).filter(Boolean).join('\n')}
</svg>
`;

export function niceScale(max) {
  const rough = Math.max(max, 4) / 4;
  const power = 10 ** Math.floor(Math.log10(rough));
  const step = [1, 2, 5, 10].map((m) => m * power).find((s) => s >= rough);
  const top = Math.ceil(Math.max(max, 4) / step) * step;
  return Array.from({ length: Math.round(top / step) + 1 }, (_, i) => i * step);
}

export function activityCard(s, mobile) {
  const [w, h] = mobile ? [420, 336] : [900, 270];
  const pad = mobile ? 24 : 32;
  const plot = mobile ? { x: 52, y: 172, w: 344, h: 124 } : { x: 324, y: 74, w: 544, h: 144 };
  const best = s.weeks.reduce((a, b) => (b.total > a.total ? b : a));
  const ticks = niceScale(best.total);
  const y = (v) => plot.y + plot.h - (v / ticks.at(-1)) * plot.h;
  const pitch = plot.w / s.weeks.length;
  const bar = pitch - 2;
  const change = s.yearBefore ? Math.round((s.lastYear / s.yearBefore - 1) * 100) : null;
  const delta = change === null ? '' : `${change < 0 ? '▼' : '▲'} ${num(Math.abs(change))}% vs previous year`;
  const facts = [
    [num(s.activeDays), 'active days'],
    [num(best.total), `best week, ${date(best.start)}`]
  ];

  const bars = s.weeks.map(({ total }, i) => {
    if (!total) return '';
    const x = plot.x + i * pitch + 1;
    const height = Math.max(plot.y + plot.h - y(total), 2);
    const r = Math.min(bar / 2, height, 3);
    const base = plot.y + plot.h;
    return `<path class="up" style="animation-delay:${i * 12}ms" fill="${C.green}" d="M${x.toFixed(2)} ${base}v${(r - height).toFixed(2)}q0 ${-r} ${r} ${-r}h${(bar - 2 * r).toFixed(2)}q${r} 0 ${r} ${r}V${base}z"/>`;
  });

  // Label a month at its first full week, skipping any that would crowd the previous label.
  const every = mobile ? 3 : 1;
  let lastX = -Infinity;
  const months = s.weeks.map(({ start }, i) => {
    const d = new Date(start);
    if (d.getUTCDate() > 7 || d.getUTCMonth() % every) return '';
    const x = plot.x + i * pitch + 1;
    if (x - lastX < 34 || x > plot.x + plot.w - 22) return '';
    lastX = x;
    return text(x.toFixed(1), plot.y + plot.h + 20, date(start, { month: 'short' }), { size: 12, fill: C.muted });
  });

  return svg(w, h, `${num(s.lastYear)} contributions in the last 12 months over ${s.activeDays} active days. Best week: ${best.total}, starting ${date(best.start)}.`, [
    frame(0, 0, w, h),
    text(pad, 42, 'Contributions', { size: 16, weight: 600 }),
    text(pad, 98, num(s.lastYear), { size: 50, weight: 700 }),
    text(pad, 122, 'in the last 12 months', { fill: C.muted }),
    mobile
      ? [text(w - pad, 42, `Updated ${date(s.today)}`, { size: 12, fill: C.muted, anchor: 'end' }),
        facts.map(([value, label], i) => [
          text(w - pad, 80 + i * 42, value, { size: 18, weight: 600, anchor: 'end' }),
          text(w - pad, 96 + i * 42, label, { size: 12, fill: C.muted, anchor: 'end' })
        ])]
      : [text(pad, 144, delta, { size: 13, fill: C.soft }),
        facts.map(([value, label], i) => [
          text(pad + i * 112, 206, value, { size: 22, weight: 600 }),
          text(pad + i * 112, 226, label, { size: 12, fill: C.muted })
        ]),
        text(plot.x, 42, 'Per week', { size: 13, fill: C.muted }),
        text(w - pad, 42, `Updated ${date(s.today)}`, { size: 12, fill: C.muted, anchor: 'end' })],
    ticks.map((t) => [
      `<path d="M${plot.x} ${y(t) + 0.5}h${plot.w}" stroke="${t ? C.grid : C.border}"/>`,
      text(plot.x - 10, y(t) + 4, num(t), { size: 12, fill: C.muted, anchor: 'end' })
    ]),
    bars, months
  ]);
}

export function overviewCard(s, logos, mobile) {
  const stats = [
    ['Contributions', s.total], ['Commits', s.commits], ['Pull requests', s.pullRequests],
    ['Issues', s.issues], ['Public repos', s.repos.length],
    s.stars ? ['Stars', s.stars] : ['Contributed to', s.contributedTo]
  ];
  const [w, h] = mobile ? [420, 642] : [900, 260];
  const pad = mobile ? 24 : 26;
  const [A, S, B] = mobile
    ? [{ x: 0, y: 0, w: 420, h: 222 }, { x: 0, y: 234, w: 420, h: 132 }, { x: 0, y: 378, w: 420, h: 264 }]
    : [{ x: 0, y: 0, w: 352, h: 260 }, { x: 364, y: 0, w: 188, h: 260 }, { x: 564, y: 0, w: 336, h: 260 }];

  const col = (A.w - pad * 2 + 8) / 3;
  const row = mobile ? 72 : 80;
  const tiles = stats.map(([label, value], i) => {
    const x = (A.x + pad + (i % 3) * col).toFixed(1);
    const y = A.y + (mobile ? 98 : 112) + Math.floor(i / 3) * row;
    return [text(x, y, num(value), { size: mobile ? 30 : 28, weight: 700 }), text(x, y + 22, label, { size: 13, fill: C.muted })];
  });

  const shown = s.languages.slice(0, MAX_LANGUAGES);
  const rest = s.languages.slice(MAX_LANGUAGES);
  const max = Math.max(1, ...shown.map((l) => l.repos));
  const labels = mobile ? 146 : 124;
  const barX = B.x + pad + labels;
  const barW = B.w - pad * 2 - labels - 26;
  const rows = shown.map((l, i) => {
    const y = B.y + 80 + i * 32;
    const color = readable(l.color);
    const width = Math.max((l.repos / max) * barW, 6);
    const icon = logos[l.name]
      ? `<image x="${B.x + pad}" y="${y - 10}" width="20" height="20" href="data:image/svg+xml;base64,${logos[l.name]}"/>`
      : `<circle cx="${B.x + pad + 10}" cy="${y}" r="6" fill="${color}"/>`;
    return [
      icon,
      text(B.x + pad + 32, y + 5, shortName(l.name)),
      `<path class="right" style="animation-delay:${i * 80}ms" fill="${color}" d="M${barX} ${y - 5}h${(width - 4).toFixed(1)}q4 0 4 4v2q0 4 -4 4h${(4 - width).toFixed(1)}z"/>`,
      text((barX + width + 10).toFixed(1), y + 5, l.repos, { weight: 600 })
    ];
  });
  const others = rest.length ? `+ ${rest.length} more: ${rest.map((l) => l.name).join(', ')}` : '';
  const limit = mobile ? 58 : 44;

  return svg(w, h, `${stats.map(([l, v]) => `${l}: ${num(v)}`).join(', ')}. Current streak ${s.current.length} days, longest ${s.longest.length} days. Main language by repository: ${shown.map((l) => `${l.name} ${l.repos}`).join(', ')}.`, [
    frame(A.x, A.y, A.w, A.h),
    text(A.x + pad, A.y + 42, 'All-time stats', { size: 16, weight: 600 }),
    text(A.x + A.w - pad, A.y + 42, `since ${date(s.firstDate, { month: 'short', year: 'numeric' })}`, { size: 12, fill: C.muted, anchor: 'end' }),
    tiles,
    streakPanel(s, S, mobile),
    frame(B.x, B.y, B.w, B.h),
    text(B.x + pad, B.y + 42, 'Top languages', { size: 16, weight: 600 }),
    text(B.x + B.w - pad, B.y + 42, 'by number of repos', { size: 12, fill: C.muted, anchor: 'end' }),
    rows,
    others && text(B.x + pad, B.y + 242, others.length > limit ? `${others.slice(0, limit - 1)}…` : others, { size: 12, fill: C.muted })
  ]);
}

const shortName = (name) => {
  const short = name.replace(' Notebook', '');
  return short.length > 14 ? `${short.slice(0, 13)}…` : short;
};

// Move a language colour towards the text colour until it stands out from the card. Light needs less,
// because yellows turn olive well before 3:1 and every bar is labelled anyway.
export function readable(hex) {
  let rgb = (/^#[0-9a-f]{6}$/i.test(hex || '') ? hex : '#8B8B8B').match(/\w\w/g).map((c) => parseInt(c, 16));
  const luminance = (c) => c.map((v) => v / 255).map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
  const surface = luminance(C.surface.match(/\w\w/g).map((c) => parseInt(c, 16)));
  const target = surface < 0.5 ? 255 : 0;
  const contrast = () => {
    const [low, high] = [luminance(rgb), surface].sort((a, b) => a - b);
    return (high + 0.05) / (low + 0.05);
  };
  const enough = surface < 0.5 ? 3 : 1.8;
  while (contrast() < enough) rgb = rgb.map((v) => Math.round(v + (target - v) * 0.12));
  return `#${rgb.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
}

const FLAME = 'M1.5.67s.74 2.65.74 4.8c0 2.06-1.35 3.73-3.41 3.73-2.07 0-3.63-1.67-3.63-3.73l.03-.36C-6.79 7.51-8 10.62-8 13.99-8 18.41-4.42 22 0 22s8-3.59 8-8.01C8 8.6 5.41 3.79 1.5.67zM-.29 19c-1.78 0-3.22-1.4-3.22-3.14 0-1.62 1.05-2.76 2.81-3.12 1.77-.36 3.6-1.21 4.62-2.58.39 1.29.59 2.65.59 4.04 0 2.65-2.15 4.8-4.8 4.8z';

function streakPanel(s, { x, y, w, h }, mobile) {
  const range = ({ start, end }) => {
    if (!start) return 'None yet';
    const [from, to, now] = [start, end, s.today].map((d) => d.slice(0, 4));
    const last = date(end, to === now && from === now ? undefined : withYear);
    return start === end ? last : `${date(start, from === to ? undefined : withYear)} – ${last}`;
  };
  const around = 2 * Math.PI * 42;
  const progress = s.longest.length ? s.current.length / s.longest.length : 0;
  const [cx, cy] = mobile ? [x + 76, y + h / 2] : [x + w / 2, y + 78];
  const small = { size: 12, fill: C.muted };
  const middle = { anchor: 'middle' };

  return [
    frame(x, y, w, h),
    `<circle cx="${cx}" cy="${cy}" r="42" fill="none" stroke="${C.ring}" stroke-width="6"/>`,
    // The ring fills up as the current streak approaches the longest one.
    progress > 0 && `<circle class="ring" cx="${cx}" cy="${cy}" r="42" fill="none" stroke="${C.orange}" stroke-width="6" stroke-linecap="round" stroke-dasharray="${(progress * around).toFixed(1)} 1000" transform="rotate(-90 ${cx} ${cy})"/>`,
    `<path transform="translate(${cx} ${cy - 33}) scale(.9)" fill="${C.orange}" d="${FLAME}"/>`,
    text(cx, cy + 20, num(s.current.length), { size: 30, weight: 700, ...middle }),
    mobile
      ? [text(x + 148, y + 44, 'Current streak', { weight: 600 }), text(x + 148, y + 63, range(s.current), small),
        text(x + 148, y + 93, `Longest: ${s.longest.length} days`), text(x + 148, y + 112, range(s.longest), small)]
      : [text(cx, y + 150, 'Current streak', { weight: 600, ...middle }), text(cx, y + 169, range(s.current), { ...small, ...middle }),
        `<path d="M${x + 26} ${y + 186}.5h${w - 52}" stroke="${C.grid}"/>`,
        text(cx, y + 212, `Longest: ${s.longest.length} days`, middle), text(cx, y + 231, range(s.longest), { ...small, ...middle })]
  ];
}

export async function writeCards(summary, output) {
  const logos = JSON.parse(await readFile(new URL('./language-logos.json', import.meta.url), 'utf8'));
  // Render everything before writing, so a failure never leaves a half-updated set.
  const files = [
    ...variants('activity', (mobile) => activityCard(summary, mobile)),
    ...variants('overview', (mobile) => overviewCard(summary, logos, mobile))
  ];
  await mkdir(output, { recursive: true });
  for (const [name, content] of files) await writeFile(resolve(output, name), content);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  if (!process.env.GITHUB_TOKEN) throw new Error('GITHUB_TOKEN must be set.');
  const profile = await fetchProfile(process.env.GITHUB_USER || 'benjaminbelloeil');
  const { days, repos, weeks, ...summary } = summarize(profile, new Date().toISOString().slice(0, 10));
  await writeCards({ ...summary, repos, weeks }, process.env.CARDS_OUTPUT_DIR || 'assets');
  console.log(JSON.stringify(summary, null, 2));
}
