// Screenshots der aktuellen Launcher-Version für den Nutzer (2x Auflösung)
const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 2 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  const go = async (sc) => {
    await p.goto('file://' + file + '?scenario=' + sc);
    await p.waitForSelector('.boot-verdict', { timeout: 20000 });
  };
  const leaveBoot = async () => { const btn = p.locator('#boot .btn.primary'); if (await btn.isVisible()) await btn.click(); await p.waitForTimeout(1300); };
  const nav = async (id) => { await p.click(`.nav-item[data-screen=${id}]`); await p.waitForTimeout(1400); };
  const clearToasts = async () => { await p.evaluate(() => document.querySelectorAll('.toast').forEach(t => t.remove())); };

  // 1 Boot
  await go('standard'); await p.waitForTimeout(700);
  await p.screenshot({ path: `${out}/01-boot.png` });
  await leaveBoot();
  // 2 Spiel (nach PC-Suche)
  await nav('game');
  await p.waitForFunction(() => document.querySelector('#sb-scan')?.textContent?.includes('FERTIG'), null, { timeout: 30000 });
  await p.waitForTimeout(500); await clearToasts();
  await p.screenshot({ path: `${out}/02-spiel.png` });
  // 3 Mods
  await nav('mods'); await clearToasts();
  await p.screenshot({ path: `${out}/03-mods.png` });
  // 4 Lobby mit Versions-Mix + Ultra-Gore (Ältere Version = Host 2.31)
  await go('old'); await leaveBoot();
  await nav('lobby');
  await p.click('button.toggle:has-text("Ultra-Gore")');
  await p.click('button:has-text("Lobby erstellen") >> nth=-1'); await p.waitForTimeout(1300);
  for (const n of ['Glitchfox', 'Mira.exe']) { await p.locator('.friend', { hasText: n }).locator('button').click(); await p.waitForTimeout(150); }
  await p.waitForTimeout(5200); await clearToasts();
  await p.screenshot({ path: `${out}/04-lobby.png` });
  // 5 Start / JACK IN
  await nav('start'); await clearToasts();
  await p.screenshot({ path: `${out}/05-jack-in.png` });
  // 6 System
  await nav('settings'); await clearToasts();
  await p.screenshot({ path: `${out}/06-system.png` });
  // 7 Pfad-Dialog
  await go('notfound'); await leaveBoot();
  await p.waitForSelector('#modal .dialog', { timeout: 30000 }); await p.waitForTimeout(600); await clearToasts();
  await p.screenshot({ path: `${out}/07-pfad-dialog.png` });
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
