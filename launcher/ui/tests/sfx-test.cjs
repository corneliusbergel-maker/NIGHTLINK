const { chromium } = require('playwright');
const file = process.argv[2];
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  const p = await b.newPage();
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  await p.goto('file://' + file + '?sfxtest&scenario=ready');
  await p.waitForFunction(() => !!window.__sfx);
  const res = await p.evaluate(async () => {
    const out = [];
    for (const vol of [0.35, 1.0]) for (const n of window.__sfx.ALL_SFX) out.push({ vol, ...(await window.__sfx.measureSfx(n, vol)) });
    return out;
  });
  for (const vol of [0.35, 1.0]) {
    console.log(`\n== Lautstärke ${vol * 100}%   (Name | Peak dBFS | RMS dBFS | hörbar ms)`);
    for (const r of res.filter(r => r.vol === vol)) console.log(`${r.name.padEnd(10)} ${String(r.peakDb).padStart(7)} ${String(r.rmsDb).padStart(7)} ${String(r.audibleMs).padStart(6)}`);
  }
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
