// Simuliert den C#-Host (window.chrome.webview) mit den Nachrichtenformaten aus HostBridge.cs
// v0.2: zusätzlich Installieren (install.progress), Backups, Deinstallieren (install.log), Solo-Start (launch.step, game.exited), Manifest-Update.
const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
const fakeHost = () => {
  const listeners = [];
  const send = (data) => setTimeout(() => listeners.forEach((cb) => cb({ data })), 5);
  const ev = (event, data, ms) => setTimeout(() => listeners.forEach((cb) => cb({ data: { type: 'event', event, data } })), ms);
  const inst = { id: 'inst-1', store: 'STEAM', path: 'D:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077', exeVersion: '3.0.88.46235', patch: '2.5', phantomLiberty: true,
    checks: [{ label: 'bin\\x64\\Cyberpunk2077.exe', ok: true }, { label: 'archive\\pc\\content', ok: true }, { label: 'r6', ok: true }, { label: 'engine', ok: true }], supported: true, reason: null, detectedBy: 'Steam · libraryfolders.vdf (AppID 1091500)', profile: '2.5', profileStatus: 'stable', contentLevel: 250 };
  // Zustand des simulierten Spielordners
  let installed = false;
  const backups = [];
  const dep = (id, name, ver, st) => ({ id, name, repo: 'x/' + id, license: 'MIT', installed: st === 'ok' ? ver : null, target: ver, status: st, own: false, note: null });
  const mods = () => ({ deps: [
      dep('red4ext', 'RED4ext', '1.31.1', 'ok'),
      dep('cet', 'Cyber Engine Tweaks', '1.38.1', installed ? 'ok' : 'unknown'),
      dep('codeware', 'Codeware', '1.21.6', installed ? 'ok' : 'missing'),
      { id: 'nightlink', name: 'NIGHTLINK Core + Menu', repo: 'x/y', license: 'MIT', installed: null, target: 'Phase 3', status: 'planned', own: true, note: 'Noch in Entwicklung' }],
    backups: [...backups], cetOverlayKey: installed ? 'Home' : 'nicht gesetzt', manifestInfo: 'MANIFEST v2 · REV 3 · STAND 2026-12-05 · EINGEBETTET' });
  const calls = [];
  window.__calls = calls;
  window.chrome = { webview: {
    addEventListener: (t, cb) => listeners.push(cb),
    postMessageWithAdditionalObjects: (m, objs) => window.chrome.webview.postMessage(m),
    postMessage: (m) => {
      calls.push(m.method);
      const ok = (result, ms = 5) => setTimeout(() => send({ type: 'result', id: m.id, ok: true, result }), ms);
      switch (m.method) {
        case 'app.info': return ok({ version: '0.2.0-preview', steamOnline: true, nativeDrag: true, logs: [{ ts: '10:00:00', level: 'INFO', src: 'LAUNCHER', msg: 'gestartet' }] });
        case 'manifest.refresh': return ok({ changed: false, info: 'MANIFEST v2 · REV 3' });
        case 'sys.checks': return ok([{ id: 'steam', label: 'Steam-Client', value: 'LÄUFT', status: 'ok' }, { id: 'game', label: 'Spielinstallation', value: 'GEFUNDEN', status: 'ok' }]);
        case 'game.detect': return ok({ sources: [{ id: 'steam', label: 'Steam', detail: 'vdf', status: 'found', count: 1 }], installs: [inst] });
        case 'mods.get': return ok(mods());
        case 'mods.install': {
          const ids = m.params.ids;
          ids.forEach((id, i) => {
            ev('install.progress', { id, phase: 'download', pct: 50, log: `${id}: Download …` }, 20 + i * 40);
            ev('install.progress', { id, phase: 'done', pct: 100, log: `✓ ${id} installiert` }, 40 + i * 40);
          });
          installed = true;
          backups.unshift({ id: '20261205-120000', created: '05.12.2026 12:00', label: 'Vor Installation: ' + ids.join(', '), files: 1, size: 1024 });
          return ok(null, 80 + ids.length * 40);
        }
        case 'mods.uninstall':
          ev('install.log', { log: '72 von NIGHTLINK installierte Dateien entfernt' }, 20);
          ev('install.log', { log: '✓ Originalzustand wiederhergestellt' }, 40);
          installed = false;
          return ok(null, 80);
        case 'backup.restore': ev('install.log', { log: '1 Dateien zurückgelegt' }, 20); return ok(null, 60);
        case 'game.launch': {
          if (!m.params.path || m.params.withLobby) return send({ type: 'result', id: m.id, ok: false, error: 'falsche Parameter' });
          const steps = [['check', 'Prüfen', 'Patch 2.5 · 3/3 Frameworks aktuell'], ['start', 'Spiel starten', 'steam://rungameid/1091500'], ['wait', 'Auf Spiel warten', 'läuft · PID 4242']];
          steps.forEach(([id, label, detail], i) => {
            ev('launch.step', { i, step: { id, label, detail }, state: 'run' }, 20 + i * 60);
            ev('launch.step', { i, step: { id, label, detail }, state: 'ok' }, 50 + i * 60);
          });
          window.__exitGame = () => ev('game.exited', {}, 5);
          return ok(null, 250);
        }
        case 'game.scan.start': {
          const drives = [{ letter: 'C:', label: 'System', type: 'fixed', state: 'scanning' }];
          let i = 0;
          const t = setInterval(() => {
            i++;
            send({ type: 'event', event: 'scan.progress', data: { drive: 'C:', currentPath: 'C:\\Games\\' + i, scannedDirs: i * 100, found: 0, percent: i * 20, drives } });
            send({ type: 'event', event: 'log', data: { ts: '10:00:0' + i, level: 'DEBUG', src: 'LAUNCHER', msg: 'scan ' + i } });
            if (i === 5) { clearInterval(t); ok([]); }
          }, 100);
          return;
        }
        case 'logs.export': return ok('nightlink-logs-test.zip');
        default: return ok(null);
      }
    } } };
};
const expect = (cond, what, errs) => { console.log((cond ? 'ok   ' : 'FAIL ') + what); if (!cond) errs.push('EXPECT ' + what); };
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1440, height: 860 }, deviceScaleFactor: 1 });
  const errs = [];
  p.on('pageerror', e => errs.push('PAGEERROR ' + e.message));
  p.on('console', m => { if (m.type() === 'error') errs.push(m.text()); });
  await p.addInitScript(fakeHost);
  await p.goto('file://' + file);
  await p.waitForSelector('.boot-verdict', { timeout: 20000 });
  await p.waitForTimeout(2500);
  console.log('titlebar:', (await p.locator('.titlebar .sys-label').first().innerText()).replace(/\s+/g, ' '));
  console.log('devpanel:', await p.locator('.dev-toggle').innerText());

  // Mods: geplante eigene Komponente zählt nicht, Installieren mit Fortschritt, danach alles aktuell + Backup
  await p.click('.nav-item[data-screen=mods]'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/h-mods.png' });
  const prim = p.locator('.mods-summary .btn.primary');
  console.log('primary btn:', await prim.innerText(), 'disabled=', await prim.isDisabled());
  expect(/\(2\)/.test(await prim.innerText()), 'nur 2 Aktionen (geplante Komponente zählt nicht)', errs);
  expect((await p.locator('#view').innerText()).includes('REV 3'), 'Manifest-Info angezeigt', errs);
  await prim.click(); await p.waitForTimeout(800);
  const con = await p.locator('#view .console').first().innerText();
  expect(con.includes('✓ cet installiert') && con.includes('✓ codeware installiert'), 'Fortschritt im Installationsprotokoll', errs);
  expect(/ALLES AKTUELL/i.test(await prim.innerText()), 'danach „Alles aktuell“', errs);
  expect((await p.locator('#view').innerText()).includes('Vor Installation'), 'Backup in der Liste', errs);
  await p.screenshot({ path: out + '/h-mods-installed.png' });

  // Backup wiederherstellen
  await p.click('button:has-text("Wiederherstellen")'); await p.waitForTimeout(400);
  expect((await p.locator('#view .console').first().innerText()).includes('1 Dateien zurückgelegt'), 'Wiederherstellen protokolliert', errs);

  // Deinstallieren (1 s halten)
  const hold = p.locator('button.hold');
  await hold.scrollIntoViewIfNeeded();
  const box = await hold.boundingBox();
  await p.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await p.mouse.down(); await p.waitForTimeout(1200); await p.mouse.up();
  await p.waitForTimeout(600);
  expect((await p.locator('#view .console').first().innerText()).includes('Originalzustand wiederhergestellt'), 'Deinstallieren protokolliert', errs);
  // wieder installieren für den Start-Test
  await prim.click(); await p.waitForTimeout(800);

  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/h-lobby.png' });

  // Start: Solo-Start mit 3 Schritten, JACK IN gesperrt (Multiplayer Phase 4), Spielende setzt zurück
  await p.click('.nav-item[data-screen=start]'); await p.waitForTimeout(900);
  const solo = p.locator('button:has-text("Solo starten")');
  expect(!(await solo.isDisabled()), 'Solo-Start freigegeben', errs);
  expect(await p.locator('button.jack').isDisabled(), 'JACK IN gesperrt (Phase 4)', errs);
  await solo.click(); await p.waitForTimeout(900);
  const steps = await p.locator('.launch-steps').innerText();
  expect(/auf spiel warten/i.test(steps) && steps.includes('PID 4242'), 'Startschritte angezeigt', errs);
  expect((await p.locator('#view').innerText()).includes('IM SPIEL'), 'Status „Im Spiel“', errs);
  await p.screenshot({ path: out + '/h-start.png' });
  await p.evaluate(() => window.__exitGame()); await p.waitForTimeout(600);
  expect(!(await p.locator('#view').innerText()).includes('IM SPIEL') && !(await solo.isDisabled()), 'Spielende setzt den Start zurück', errs);

  await p.click('.nav-item[data-screen=settings]'); await p.waitForTimeout(700);
  await p.click('button:has-text("Logs als ZIP exportieren")'); await p.waitForTimeout(500);
  console.log('scan status:', await p.locator('#sb-scan').innerText());
  // Demo-Modus über Lobby → Demo ansehen
  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(800);
  await p.click('button:has-text("Demo ansehen")');
  await p.waitForSelector('.boot-verdict', { timeout: 20000 });
  await p.waitForTimeout(400);
  console.log('after demo devpanel:', await p.locator('.dev-toggle').innerText());
  const calls = await p.evaluate(() => [...new Set(window.__calls)]);
  console.log('host calls:', calls.join(', '));
  console.log(errs.length ? errs.join('\n') : 'NO ERRORS');
  await b.close();
})().catch(e => { console.error('FAIL', e); process.exit(1); });
