// Check the SVGs as browser documents, including the variants chosen on narrow screens.
import { execFileSync } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const readme = await readFile('README.md', 'utf8');
const assetPaths = [...new Set([...readme.matchAll(/(?:src|srcset)="[^"]*?(assets\/[\w/-]+\.svg)"/g)].map(match => match[1]))];
if (!assetPaths.length) throw new Error('No profile artwork found');
const pictures = readme.match(/<picture>[\s\S]*?<\/picture>/g) || [];
const directory = await mkdtemp(join(tmpdir(), 'profile-motion-'));
const rootURL = pathToFileURL(resolve('.') + '/').href;
const localPictures = pictures.join('\n').replace(/https:\/\/raw\.githubusercontent\.com\/rishabhraj2511\/rishabhraj2511\/main\//g, './');
const frames = assetPaths.map(path => `<iframe title="${path}" src="${path}"></iframe>`).join('\n');

// The test page reads each SVG's actual CSS animation targets in Chromium.
const page = `<!doctype html><meta charset="utf-8"><base href="${rootURL}">
<style>iframe{width:128px;height:64px}img{max-width:200px}</style>
${localPictures}
${frames}
<output id="result">pending</output>
<script>
window.addEventListener('load', () => {
  const errors = [];
  const reduced = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const mobile = matchMedia('(max-width:600px)').matches;
  for (const picture of document.querySelectorAll('picture')) {
    const img = picture.querySelector('img');
    const source = picture.querySelector('source');
    const expected = mobile && source ? source.getAttribute('srcset') : img.getAttribute('src');
    if (!img.complete || !img.naturalWidth || img.currentSrc !== new URL(expected,document.baseURI).href) errors.push('picture: ' + expected);
  }
  for (const frame of document.querySelectorAll('iframe')) {
    const doc = frame.contentDocument;
    if (doc?.documentElement.localName !== 'svg') { errors.push('Missing ' + frame.title); continue; }
    const loops = doc.getAnimations().filter(a => a.effect.getTiming().iterations === Infinity);
    if (reduced) {
      if (doc.getAnimations().length) errors.push('Reduced motion: ' + frame.title);
      continue;
    }
    const values = [.03,.15,.31,.51,.71,.89].map(fraction => {
      for (const a of loops) {
        const timing = a.effect.getTiming();
        a.pause();
        a.currentTime = timing.delay + timing.duration * (1 + fraction);
      }
      return loops.map(a => {
        const s = frame.contentWindow.getComputedStyle(a.effect.target);
        return [s.transform,s.opacity,s.fill,s.stroke,s.strokeWidth,s.strokeOpacity,s.strokeDashoffset].join(' ');
      }).join('|');
    });
    if (!loops.length || new Set(values).size < 2) errors.push('No visible motion: ' + frame.title);
  }
  document.getElementById('result').textContent = errors.length ? JSON.stringify(errors) : 'PASS ' + (reduced?'reduced':'motion') + ' ' + (mobile?'mobile':'desktop');
});
</script>`;
try {
  const file = join(directory, 'check.html');
  await writeFile(file, page);
  for (const [width, size] of [[390,'mobile'],[1100,'desktop']]) {
    for (const reduced of [false,true]) {
      const args = ['--headless','--disable-gpu','--no-sandbox','--disable-dev-shm-usage','--allow-file-access-from-files',
        '--disable-backgrounding-occluded-windows','--run-all-compositor-stages-before-draw','--virtual-time-budget=4000',
        '--user-data-dir=' + join(directory, 'chrome-' + size + '-' + reduced),'--window-size=' + width + ',850','--dump-dom'];
      if (reduced) args.push('--force-prefers-reduced-motion');
      const dom = execFileSync(process.env.CHROME_BIN || 'google-chrome',[...args,pathToFileURL(file).href],
        {encoding:'utf8',stdio:['ignore','pipe','pipe'],timeout:45000,maxBuffer:4*1024*1024});
      const result = dom.match(/<output id="result">([^<]*)<\/output>/)?.[1];
      if (result !== 'PASS ' + (reduced?'reduced':'motion') + ' ' + size) throw new Error('Chrome ' + width + 'px: ' + result);
      console.log(result + ' · ' + assetPaths.length + ' SVGs');
    }
  }
} finally {
  await rm(directory, {recursive:true,force:true});
}
