const { webkit, chromium } = require('playwright-core');
const url = process.argv[2], tag = process.argv[3];
const T = [['current','28'],['2022','25'],['2019','22'],['2016','19'],['2013','16'],['2010','13'],['2007','10'],['2004','07'],['2001','04'],['1998','01'],['1996','98'],['1993','96'],['1990','93'],['1987','90'],['1984','87'],['1983','84'],['1980','83'],['1977','80'],['1975','77'],['1974','75'],['1972','74'],['1969','72'],['1966','69'],['1963','66'],['1961','63'],['1958','61'],['1955','58'],['1954','55'],['1951','54'],['1949','51'],['1946','49'],['1943','46'],['1940','43'],['all','']];
const Y = T.map(t => t[1]).filter(Boolean);
const B = [['webkit', webkit, {}, 'dark'], ['chrome', chromium, { executablePath: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome' }, 'light']];
async function part(b, [n, e, o, d], T, bad) {
  const c = await b.newContext({ viewport: { width: +(process.argv[4]||1287), height: 800 }, colorScheme: d, deviceScaleFactor: 2 }), g = await c.newPage();
  g.on('pageerror', x => bad.push(x.message));
  g.on('response', r => { if (/election-\d+\.svg/.test(r.url()) && r.status() !== 200) bad.push(r.url()); });
  await g.goto(url, { waitUntil: 'domcontentloaded', timeout: 20000 });
  await g.waitForSelector('#cycle option', { state: 'attached', timeout: 15000 });
  await g.waitForTimeout(600);
  for (const [v, want] of T) {
    if (!await g.$('#cycle option[value="' + v + '"]')) { bad.push('no option ' + v); continue; }
    await g.selectOption('#cycle', v, { force: true });
    await g.waitForTimeout(450);
    const q = await g.evaluate(Y => {
      const s = x => getComputedStyle(document.querySelector(x)).display !== 'none', box = x => document.querySelector(x).getBoundingClientRect();
      const nm = [...document.querySelectorAll('.eg span')].filter(e => e.offsetParent).map(e => e.getBoundingClientRect()); const on = Y.filter(k => s('.e' + k)), cr = Y.filter(k => s('.e' + k + '-credit')), r = on[0] && box('.e' + on[0]);
      return { on: on.join(), cr: cr.join(), l: document.querySelector('#cycle').selectedOptions[0].textContent, clear: !r || (box('#tabs').right < r.left && box('#count').top >= r.bottom), names: nm.length, nameOK: !r || (nm.length === (on[0] === '28' ? 3 : 2) && nm.every((b, i) => b.left >= r.left - 1 && b.right <= r.right + 1 && b.top >= r.bottom && b.bottom <= box('#count').top + .5 && (!i || b.left - nm[i-1].right >= 4))), gap: r && box('#count').top - nm[0].bottom, w: r && r.width };
    }, Y);
    if (q.on !== want || q.cr !== want || !q.clear || !q.nameOK) bad.push(v + JSON.stringify(q));
    if (n === 'chrome') console.log(v, '|', q.l, '|', q.on || 'none');
    if (want) { const cl = await g.evaluate(k => { const r = document.querySelector('.e' + k).getBoundingClientRect(); return { x: r.left - 20, y: r.top - 10, width: 230, height: 235 }; }, want); await g.waitForLoadState('networkidle'); await g.screenshot({ path: tag + '-' + n + '-' + v + '.png', clip: cl }); if (want === '28' || want === '49') await g.screenshot({ path: tag + '-page-' + n + want + '.png' }); if (want === '28') console.log('size', n, q.w, 'gap', q.gap); }
  }
  await c.close();
  return T.length;
}
async function run(x) {
  const [n, e, o, d] = x, b = await e.launch(o), bad = [], S = [0, 1, 2].map(k => T.filter((_, i) => i % 3 === k));
  const done = (await Promise.all(S.map(s => part(b, x, s, bad)))).reduce((a, k) => a + k);
  console.log(n, d, done + ' of ' + T.length + ' views', bad.length ? 'PROBLEMS ' + bad.join(' | ') : 'ALL OK');
  await b.close();
}
Promise.all(B.map(run)).catch(e => { console.log('CRASH', e.message.slice(0, 300)); process.exit(1); });
