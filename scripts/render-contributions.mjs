// Draw the public profile calendar from GitHub's contribution totals.
import { mkdir, writeFile } from 'node:fs/promises';

const login = 'rishabhraj2511';
const query = `query($login: String!) {
  user(login: $login) {
    contributionsCollection {
      contributionCalendar {
        weeks { contributionDays { date weekday contributionCount } }
      }
    }
  }
}`;
const response = await fetch('https://api.github.com/graphql', {
  method: 'POST',
  headers: {
    Authorization: 'Bearer ' + process.env.GH_TOKEN,
    'Content-Type': 'application/json',
  },
  body: JSON.stringify({ query, variables: { login } }),
});
if (!response.ok) throw new Error('GitHub calendar returned HTTP ' + response.status);
const result = await response.json();
if (result.errors?.length) throw new Error(result.errors.map(e => e.message).join(', '));
const weeks = result.data?.user?.contributionsCollection?.contributionCalendar?.weeks;
if (!weeks?.length) throw new Error('GitHub returned an empty calendar');
const today = new Date().toISOString().slice(0, 10);
const days = weeks.flatMap((week, column) =>
  week.contributionDays.filter(day => day.date <= today).map(day => ({ ...day, column }))
);
const active = days.filter(d => d.contributionCount > 0);
const total = days.reduce((sum, d) => sum + d.contributionCount, 0);
const peak = Math.max(0, ...days.map(d => d.contributionCount));
let longest = 0, run = 0;
for (const d of days) {
  run = d.contributionCount ? run + 1 : 0;
  longest = Math.max(longest, run);
}
const fmt = new Intl.DateTimeFormat('en', {month: 'short', day: 'numeric', year:'numeric', timeZone:'UTC'});
const period = fmt.format(new Date(days[0].date)) + ' – ' + fmt.format(new Date(days.at(-1).date));
const title = (x,y,s,size,color='#ecf5ff',weight=500,extra='') =>
  `<text x="${x}" y="${y}" font-family="Inter,Arial,sans-serif" font-size="${size}" font-weight="${weight}" fill="${color}" ${extra}>${s}</text>`;
const palette = ['#232e46','#316c85','#32aaae','#6cdbbf','#ffc68e'];
function color(n) { return !n ? palette[0] : n<=2 ? palette[1] : n<=5 ? palette[2] : n<=9 ? palette[3] : palette[4]; }
const frame = (height, heading, desc, body, css='', width=900) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-labelledby="title desc"><title id="title">${heading}</title><desc id="desc">${desc}</desc><style>${css}@media(prefers-reduced-motion:reduce){*{animation:none!important}}</style><rect width="${width}" height="${height}" rx="16" fill="#121c30"/>${body}</svg>\n`;
const cell = 13, left=26, top=86;
const tile = d => `<rect x="${left+d.column*cell}" y="${top+d.weekday*cell}" width="10" height="10" rx="2" fill="${color(d.contributionCount)}"><title>${d.date}: ${d.contributionCount} contributions</title></rect>`;
const sorted = [...days].sort((a,b)=>a.column-b.column || ((a.column % 2) ? b.weekday-a.weekday : a.weekday-b.weekday));
const route = sorted.map(d=>`${left+5+d.column*cell},${top+5+d.weekday*cell}`).join(' ');
const metrics = [
  title(748,82,String(active.length),27,'#96e9cf',700),title(748,102,'active days',14),
  title(748,139,String(longest),27,'#ffca99',700),title(748,159,'day longest streak',14),
].join('');
const tracerCSS = '.snake{animation:travel 50s linear infinite}@keyframes travel{from{stroke-dashoffset:7}to{stroke-dashoffset:-1000}}';
function tracer(points, extra = '') {
  return `<polyline points="${points}" fill="none" stroke="#f8cf87" stroke-opacity=".9" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" pathLength="1000" stroke-dasharray="7 1000" class="snake" ${extra}/>`;
}
const calendar = frame(204,'Contribution calendar',period + '. ' + total + ' contributions. Animated snake traces the weeks.',
  title(25,37,'Contribution calendar',23,'#f1f7ff',700)+title(26,61,total+' contributions  ·  '+period,15,'#b6c6d8')+
  days.map(tile).join('')+
  tracer(route) + metrics, tracerCSS);
const columnsPerRow = Math.ceil(weeks.length / 2);
const month = new Intl.DateTimeFormat('en', { month:'short', year:'2-digit', timeZone:'UTC' });
const strips = [0, 1].map(row => {
  const strip = days.filter(d => Math.floor(d.column / columnsPerRow) === row);
  if (!strip.length) return '';
  const y = 88 + row * 126;
  const range = month.format(new Date(strip[0].date)) + ' – ' + month.format(new Date(strip.at(-1).date));
  const squares = strip.map(d =>
    `<rect x="${18 + d.column % columnsPerRow * 14}" y="${y + 12 + d.weekday * 13}" width="11" height="10" rx="2" fill="${color(d.contributionCount)}"><title>${d.date}: ${d.contributionCount}</title></rect>`
  ).join('');
  const points = sorted.filter(d => Math.floor(d.column / columnsPerRow) === row).map(d =>
    `${23 + d.column % columnsPerRow * 14},${y + 17 + d.weekday * 13}`
  ).join(' ');
  return title(18,y,range,14,'#b6c6d8',600) + squares + tracer(points, `style="animation-duration:26s;animation-delay:-${row * 13}s"`);
});
const calendarCompact = frame(344,'Contribution calendar',period + '. ' + total + ' contributions.',
  title(18,35,'Contribution calendar',24,'#f1f7ff',700) +
  title(18,59,total + ' contributions · ' + active.length + ' active days',16,'#96e9cf') +
  strips.join('') + title(18,328,'Longest streak: ' + longest + ' days',16,'#ffd3a6',600), tracerCSS, 414);
const polygons = [];
for (const d of days) {
  const n=d.contributionCount, x=94+d.column*12.6-d.weekday*7.3, y=139+d.column*.65+d.weekday*4.8;
  const h=n ? 3+52*Math.log1p(n)/Math.log1p(peak) : 1;
  const pt=(x,y)=>x.toFixed(1)+','+y.toFixed(1);
  const polygon=(points,fill,attributes='')=>`<polygon ${attributes} points="${points.join(' ')}" fill="${fill}" stroke="#121c30" stroke-width=".55"/>`;
  const a=pt(x,y-h), b=pt(x+11,y+.8-h), c=pt(x+4.5,y+5.3-h), e=pt(x-6.5,y+4.5-h);
  polygons.push(`<g><title>${d.date}: ${n}</title>`+
    polygon([e,c,pt(x+4.5,y+5.3),pt(x-6.5,y+4.5)],n?'#248781':'#243449')+
    polygon([c,b,pt(x+11,y+.8),pt(x+4.5,y+5.3)],n?'#27576e':'#17273b')+
    polygon([a,b,c,e],color(n), n ? `class="rooftop" style="animation-delay:${(d.column * .16 - 8.5).toFixed(2)}s"` : '')+'</g>');
}
const skyline=frame(242,'Contribution skyline','Each column represents a day. Heights use a logarithmic scale. '+period,
  title(26,41,'A year in contributions',25,'#f5f7ff',700)+title(27,67,period+'  ·  one column per day',15,'#b6c6d8')+polygons.join('')+
  title(869,222,'Peak day: '+peak,14,'#ffd3a6',600,'text-anchor="end"'),
  '.rooftop{animation:sunlight 10s ease-in-out infinite}@keyframes sunlight{0%,23%,100%{stroke:#121c30;stroke-width:.55}11%{stroke:#ffdeaa;stroke-width:1.6}}');
await mkdir('assets/showcase', {recursive:true});
await Promise.all([
  writeFile('assets/showcase/calendar.svg',calendar),
  writeFile('assets/showcase/calendar-compact.svg',calendarCompact),
  writeFile('assets/showcase/skyline.svg',skyline),
]);
console.log(`Rendered ${days.length} days through ${days.at(-1).date}`);
