// Refresh the public activity card with Node.js 20 or newer.
import { mkdir, writeFile } from 'node:fs/promises';

const repositories = [
  "rishabhraj2511/Password-Manager",
  "mansiverma897993/Roof",
  "rishabhraj2511/Taskify",
  "rishabhraj2511/Rishabh-Portfolio",
  "rishabhraj2511/FSD_CA_2",
  "rishabhraj2511/MSE-FULLSTACK",
  "rishabhraj2511/Balance-Bot"
];
const author = 'rishabhraj2511';
const now = new Date();
const day = now.toISOString().slice(0, 10);
const start = new Date(day + 'T00:00:00Z');
start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) - 77);

function renderActivity(rows, day) {
  const end = new Date(`${day}T00:00:00Z`);
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7) - 77);
  const weeks = Array(12).fill(0);
  let active = 0;
  for (const dates of Object.values(rows)) {
    let count = 0;
    for (const date of dates) {
      const at = new Date(date);
      const week = Math.floor((at - start) / (7 * 86400000));
      if (week >= 0 && week < 12 && at.toISOString().slice(0, 10) <= day) {
        weeks[week] += 1;
        count += 1;
      }
    }
    if (count) active += 1;
  }
  const maximum = Math.max(1, ...weeks);
  const bars = weeks.map((count, i) => {
    const bar = Math.round(39 * count / maximum);
    const x = 19 + i * 32;
    return `<g><title>Week ${i + 1}: ${count} commits</title><rect class="week" style="animation-delay:${i * .28 - 3.2}s" x="${x}" y="${113 - Math.max(2,bar)}" width="21" height="${Math.max(2,bar)}" rx="2" fill="${count ? (i % 2 ? '#a9a4fc' : '#81c3ff') : '#3b435c'}"/></g>`;
  }).join("\n");
  const total = weeks.reduce((sum, n) => sum + n, 0);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="420" height="163" viewBox="0 0 420 163" role="img" aria-labelledby="t d">
<title id="t">Public commit activity</title>
<desc id="d">Authored commits on default branches in seven selected public projects. Weekly totals from ${start.toISOString().slice(0,10)} through ${day}: ${weeks.join(", ")}.</desc>
<style>
  .week{animation:highlight 5.4s ease-in-out infinite}
  .scan{stroke-dasharray:14 86;animation:scan 5.4s linear infinite}
  @keyframes highlight{0%,14%,100%{stroke-opacity:0}28%{stroke-opacity:.95}48%{stroke-opacity:0}}
  @keyframes scan{from{stroke-dashoffset:14}to{stroke-dashoffset:-100}}
  @media(prefers-reduced-motion:reduce){*{animation:none!important}.scan{display:none}}
</style>
<rect x="1" y="1" width="418" height="161" rx="12" fill="#202238" stroke="#5b5687"/>
<g font-family="Inter,Arial,sans-serif"><text x="19" y="34" fill="#dcd7ff" font-size="19" font-weight="650">Public commit activity</text><text x="19" y="60" fill="#ece9fa" font-size="15">${total} commits across ${active} active ${active === 1 ? "project" : "projects"}</text></g>
<g stroke="#f8dba8" stroke-width="1.4" stroke-opacity="0">${bars}</g>
<path d="M19 117H392" fill="none" stroke="#665d80" stroke-width="1"/>
<path class="scan" pathLength="100" d="M19 117H392" fill="none" stroke="#f8dba8" stroke-linecap="round" stroke-width="2"/>
<text x="19" y="138" font-family="Consolas,monospace" font-size="12" fill="#c1bed4">12 weeks through ${day} UTC</text>
</svg>\n`;
}

async function getCommitDates(repo) {
  const dates = [];
  for (let page = 1; ; page += 1) {
    const params = new URLSearchParams({
      author, since: start.toISOString(), until: now.toISOString(), per_page: '100', page: String(page),
    });
    const headers = { Accept: 'application/vnd.github+json' };
    if (process.env.GH_TOKEN) headers.Authorization = 'Bearer ' + process.env.GH_TOKEN;
    const response = await fetch('https://api.github.com/repos/' + repo + '/commits?' + params, { headers });
    if (!response.ok) throw new Error(repo + ': GitHub returned HTTP ' + response.status);
    const commits = await response.json();
    dates.push(...commits.map(c => c.commit.committer.date));
    if (commits.length < 100) return dates;
  }
}

const rows = {};
for (const repo of repositories) rows[repo] = await getCommitDates(repo);
await mkdir('assets/desk', { recursive: true });
await writeFile('assets/desk/activity.svg', renderActivity(rows, day));
