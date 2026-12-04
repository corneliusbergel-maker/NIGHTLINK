const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
const log = (...a) => console.log(...a);
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  const skipBoot = async () => {
    await p.waitForSelector('.boot-verdict', { timeout: 20000 });
    const btn = p.locator('#boot .btn.primary');
    if (await btn.isVisible()) await btn.click();
    await p.waitForTimeout(700);
  };

  // 1) Spiel nur außerhalb der Launcher → PC-Suche findet & übernimmt automatisch
  await p.goto('file://' + file + '?scenario=nogame');
  await skipBoot();
  await p.screenshot({ path: out + '/n1-scanning.png' });
  log('nogame sb-scan during:', await p.locator('#sb-scan').innerText());
  await p.waitForFunction(() => document.querySelector('#sb-game')?.textContent?.includes('SONSTIGE') || document.querySelector('#sb-game')?.textContent?.includes('OTHER'), null, { timeout: 20000 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + '/n2-found.png' });
  log('nogame sb-game after:', await p.locator('#sb-game').innerText());
  log('nogame cards:', await p.locator('.install-card .ic-path').allInnerTexts());
  await p.waitForFunction(() => document.querySelector('#sb-scan')?.textContent?.includes('FERTIG'), null, { timeout: 20000 });
  log('nogame modal visible (expect false):', await p.locator('#modal .dialog').isVisible().catch(() => false));

  // 2) Nirgends gefunden → Dialog → falscher Pfad → richtiger Pfad
  await p.goto('file://' + file + '?scenario=notfound');
  await skipBoot();
  await p.waitForSelector('#modal .dialog', { timeout: 25000 });
  await p.waitForTimeout(400);
  await p.screenshot({ path: out + '/x1-dialog.png' });
  await p.fill('#modal .path-input', 'C:\\Users\\Du\\Documents');
  await p.click('#modal .btn.primary');
  await p.waitForTimeout(800);
  await p.screenshot({ path: out + '/x2-wrong.png' });
  log('wrong path error:', await p.locator('#modal .note.err').innerText());
  await p.fill('#modal .path-input', '"F:\\Spiele\\Cyberpunk 2077\\bin\\x64\\Cyberpunk2077.exe"');
  await p.click('#modal .btn.primary');
  await p.waitForTimeout(900);
  log('dialog closed (expect false):', await p.locator('#modal .dialog').isVisible().catch(() => false));
  log('notfound sb-game:', await p.locator('#sb-game').innerText());
  log('notfound cards:', await p.locator('.install-card .ic-path').allInnerTexts());
  await p.screenshot({ path: out + '/x3-adopted.png' });

  // 3) Standard: PC-Suche findet zusätzlich eine alte Kopie (nicht nutzbar) → bleibt bei Steam
  await p.goto('file://' + file + '?scenario=standard');
  await skipBoot();
  await p.click('.nav-item[data-screen=game]');
  await p.waitForFunction(() => document.querySelector('#sb-scan')?.textContent?.includes('FERTIG'), null, { timeout: 25000 });
  await p.waitForTimeout(500);
  log('standard sb-game:', await p.locator('#sb-game').innerText());
  log('standard cards:', await p.locator('.install-card .ic-path').allInnerTexts());
  await p.screenshot({ path: out + '/s1-game-after-scan.png', fullPage: false });
  await p.locator('.screen').evaluate(el => el.scrollTop = 600);
  await p.waitForTimeout(300);
  await p.screenshot({ path: out + '/s2-game-scrolled.png' });

  // 4) Manuelle Eingabe auf dem Spiel-Screen
  await p.fill('.screen .input', 'C:\\XboxGames\\Cyberpunk 2077\\Content');
  await p.click('.screen button:has-text("Übernehmen")');
  await p.waitForTimeout(800);
  log('xbox manual error:', await p.locator('.screen .note.err').first().innerText().catch(() => '-'));

  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
