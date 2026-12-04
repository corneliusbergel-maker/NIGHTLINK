const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') errs.push(m.type() + ' ' + m.text()); });
  await p.goto('file://' + file + '?scenario=standard');
  await p.waitForTimeout(1500);
  await p.screenshot({ path: out + '/00-boot-mid.png' });
  await p.waitForSelector('.boot-verdict', { timeout: 15000 });
  await p.waitForTimeout(600);
  await p.screenshot({ path: out + '/01-boot-done.png' });
  await p.click('#boot .btn.primary');
  await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/02-current.png' });
  for (const id of ['game', 'mods', 'lobby', 'start', 'settings']) {
    await p.click(`.nav-item[data-screen=${id}]`);
    await p.waitForTimeout(1300);
    await p.screenshot({ path: `${out}/s-${id}.png` });
  }
  await p.click('.nav-item[data-screen=mods]'); await p.waitForTimeout(800);
  await p.click('.mods-summary .btn.primary'); await p.waitForTimeout(1500);
  await p.screenshot({ path: out + '/m-installing.png' });
  await p.waitForTimeout(6000);
  await p.screenshot({ path: out + '/m-done.png' });
  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(900);
  await p.click('button:has-text("Lobby erstellen")'); await p.waitForTimeout(1500);
  for (const n of ['Glitchfox', 'Kowalski_77', 'Mira.exe']) { await p.locator('.friend', { hasText: n }).locator('button').click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + '/l-inviting.png' });
  await p.waitForTimeout(4500);
  await p.screenshot({ path: out + '/l-joined.png' });
  await p.click('.nav-item[data-screen=start]'); await p.waitForTimeout(1000);
  await p.screenshot({ path: out + '/st-ready.png' });
  await p.click('.jack'); await p.waitForTimeout(2500);
  await p.screenshot({ path: out + '/st-running.png' });
  await p.waitForTimeout(5000);
  await p.screenshot({ path: out + '/st-online.png' });
  await p.setViewportSize({ width: 900, height: 560 }); await p.waitForTimeout(400);
  await p.screenshot({ path: out + '/small.png' });
  for (const sc of ['nosteam', 'xbox', 'nogame', 'patch', 'ready']) {
    await p.setViewportSize({ width: 1440, height: 860 });
    await p.goto('file://' + file + '?scenario=' + sc);
    await p.waitForSelector('.boot-verdict', { timeout: 15000 });
    await p.waitForTimeout(300);
    await p.screenshot({ path: `${out}/sc-${sc}-boot.png` });
    const btn = await p.$('#boot .btn.primary'); if (btn && await btn.isVisible()) await btn.click();
    await p.waitForTimeout(2500);
    await p.screenshot({ path: `${out}/sc-${sc}.png` });
  }
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
