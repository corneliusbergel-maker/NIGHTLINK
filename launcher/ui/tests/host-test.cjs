// Simuliert den C#-Host (window.chrome.webview) mit den Nachrichtenformaten aus HostBridge.cs
const { chromium } = require('playwright');
const out = process.argv[2], file = process.argv[3];
const fakeHost = () => {
  const listeners = [];
  const send = (data) => setTimeout(() => listeners.forEach((cb) => cb({ data })), 5);
  const inst = { id: 'inst-1', store: 'STEAM', path: 'D:\\SteamLibrary\\steamapps\\common\\Cyberpunk 2077', exeVersion: '3.0.88.46235', patch: '2.5', phantomLiberty: true,
    checks: [{ label: 'bin\\x64\\Cyberpunk2077.exe', ok: true }, { label: 'archive\\pc\\content', ok: true }, { label: 'r6', ok: true }, { label: 'engine', ok: true }], supported: true, reason: null, detectedBy: 'Steam · libraryfolders.vdf (AppID 1091500)' };
  const calls = [];
  window.__calls = calls;
  window.chrome = { webview: {
    addEventListener: (t, cb) => listeners.push(cb),
    postMessageWithAdditionalObjects: (m, objs) => window.chrome.webview.postMessage(m),
    postMessage: (m) => {
      calls.push(m.method);
      const ok = (result) => send({ type: 'result', id: m.id, ok: true, result });
      switch (m.method) {
        case 'app.info': return ok({ version: '0.1.0-preview', steamOnline: true, nativeDrag: true, logs: [{ ts: '10:00:00', level: 'INFO', src: 'LAUNCHER', msg: 'gestartet' }] });
        case 'sys.checks': return ok([{ id: 'steam', label: 'Steam-Client', value: 'LÄUFT', status: 'ok' }, { id: 'game', label: 'Spielinstallation', value: 'GEFUNDEN', status: 'ok' }]);
        case 'game.detect': return ok({ sources: [{ id: 'steam', label: 'Steam', detail: 'vdf', status: 'found', count: 1 }], installs: [inst] });
        case 'mods.get': return ok({ deps: [
          { id: 'red4ext', name: 'RED4ext', repo: 'wopss/RED4ext', license: 'MIT', installed: '1.31.1', target: '1.31.1', status: 'ok', own: false, note: null },
          { id: 'cet', name: 'Cyber Engine Tweaks', repo: 'maximegmd/CyberEngineTweaks', license: 'GPL-3.0', installed: null, target: '1.38.1', status: 'unknown', own: false, note: 'Installiert, Version nicht lesbar' },
          { id: 'codeware', name: 'Codeware', repo: 'psiberx/cp2077-codeware', license: 'MIT', installed: null, target: '1.21.6', status: 'missing', own: false, note: null },
          { id: 'nightlink', name: 'NIGHTLINK Core + Menu', repo: 'x/y', license: 'MIT', installed: null, target: 'Phase 3', status: 'missing', own: true, note: 'Noch in Entwicklung' }],
          backups: [], cetOverlayKey: 'Home' });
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
  await p.click('.nav-item[data-screen=mods]'); await p.waitForTimeout(1200);
  await p.screenshot({ path: out + '/h-mods.png' });
  console.log('primary btn:', await p.locator('.mods-summary .btn.primary').innerText(), 'disabled=', await p.locator('.mods-summary .btn.primary').isDisabled());
  await p.click('.nav-item[data-screen=lobby]'); await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/h-lobby.png' });
  await p.click('.nav-item[data-screen=start]'); await p.waitForTimeout(900);
  await p.screenshot({ path: out + '/h-start.png' });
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
