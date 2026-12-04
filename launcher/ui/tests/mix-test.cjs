const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const boot = async (sc) => {
    await p.goto('file://' + file + '?scenario=' + sc);
    await p.waitForSelector('.boot-verdict', { timeout: 20000 });
    const btn = p.locator('#boot .btn.primary'); if (await btn.isVisible()) await btn.click();
    await p.waitForTimeout(1500);
  };
  // 1) Ältere Version: Profil 2.31
  await boot('old');
  await p.click('.nav-item[data-screen=game]'); await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/v1-game-old.png' });
  console.log('badges:', (await p.locator('.install-card').first().locator('.badge').allInnerTexts()).join(' | '));
  await p.click('.nav-item[data-screen=mods]'); await p.waitForTimeout(900);
  console.log('targets:', (await p.locator('.table tbody tr td:nth-child(4)').allInnerTexts()).join(', '));
  console.log('summary:', (await p.locator('.mods-summary .progress-meta').innerText()).replace(/\n/g, ' '));
  await p.screenshot({ path: out + '/v2-mods-old.png' });
  // 2) Lobby (Host 2.31) mit Mix: Kowalski (2.31) gleich, Glitchfox 2.5 → Mix, nyx 2.2 → abgelehnt
  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(800);
  await p.click('button:has-text("Lobby erstellen") >> nth=-1'); await p.waitForTimeout(1300);
  for (const n of ['Glitchfox', 'nyx']) { await p.locator('.friend', { hasText: n }).locator('button').click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(4800);
  console.log('versions:', (await p.locator('.lh-item', { hasText: 'SPIELVERSIONEN' }).innerText()).replace(/\n/g, ' '));
  console.log('toasts:', (await p.locator('.toast .tt').allInnerTexts()).join(' | '));
  await p.screenshot({ path: out + '/v3-lobby-mix.png' });
  // 3) Standard (Host 2.5), Mix AUS → Kowalski (2.31) abgelehnt
  await boot('ready');
  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(800);
  await p.click('button.toggle:has-text("Gemischte Spielversionen")');
  await p.click('button:has-text("Lobby erstellen") >> nth=-1'); await p.waitForTimeout(1300);
  console.log('mix rule:', (await p.locator('.lh-item', { hasText: 'VERSIONS-MIX' }).innerText()).replace(/\n/g, ' '));
  await p.locator('.friend', { hasText: 'Kowalski_77' }).locator('button').click();
  await p.waitForTimeout(3600);
  console.log('reject:', (await p.locator('.toast.err .tm').allInnerTexts()).join(' | '));
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
