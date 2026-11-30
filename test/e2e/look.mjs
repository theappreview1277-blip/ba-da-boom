// The look: the start-up splash, the light and dark themes (chosen in Settings, or following
// Windows), and the small beat pictures on the pattern buttons.
import { closeApp, launchApp, newProfile, runStandalone } from './lib.mjs';

const luminance = (rgb) => {
  const [r, g, b] = rgb.match(/\d+/g).slice(0, 3).map((v) => {
    const c = Number(v) / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};

export async function run(t) {
  const profile = newProfile();
  let { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  const look = () => win.evaluate(() => ({ theme: document.documentElement.dataset.theme, bg: getComputedStyle(document.body).backgroundColor, text: getComputedStyle(document.body).color, muted: getComputedStyle(document.documentElement).getPropertyValue('--muted').trim() }));
  const colours = () =>
    win.evaluate(() => {
      const probe = document.createElement('span');
      document.body.append(probe);
      const get = (v) => {
        probe.style.color = `var(${v})`;
        return getComputedStyle(probe).color;
      };
      const out = { bg: get('--bg'), panel: get('--panel'), text: get('--text'), muted: get('--muted'), stepOff: get('--step-off'), accent: get('--accent') };
      probe.remove();
      return out;
    });
  try {
    // 1. The splash.
    const html = await win.evaluate(() => fetch(location.href).then((r) => r.text()));
    t.check('the app starts with a splash (logo, name, "Loading sounds…")', /id="splash"/.test(html) && /Loading sounds/.test(html) && /<svg/.test(html.slice(html.indexOf('id="splash"'))));
    await win.waitForFunction(() => !document.getElementById('splash'), null, { timeout: 5000 }).catch(() => {});
    t.check('the splash goes once the app can play', !(await win.evaluate(() => !!document.getElementById('splash'))) && !(await win.isDisabled('.topbar button.play')));
    t.check('the splash never blocks a click', html.includes('pointer-events: none'));

    // 2. Following Windows: dark, then light.
    await win.emulateMedia({ colorScheme: 'dark' });
    await sleep(200);
    t.check('by default it follows Windows: dark', (await look()).theme === 'dark', JSON.stringify(await look()));
    await win.emulateMedia({ colorScheme: 'light' });
    await sleep(200);
    t.check('…and light when Windows is light', (await look()).theme === 'light' && luminance((await look()).bg) > 0.7, JSON.stringify(await look()));
    await win.emulateMedia({ colorScheme: 'dark' });
    await sleep(200);

    // 3. Chosen in Settings.
    await win.click('button.settings-btn');
    const theme = win.locator('.modal select[aria-label="Theme"]');
    t.check('Settings has a Theme choice (Same as Windows, Dark, Light)', (await theme.locator('option').allTextContents()).join('|') === 'Same as Windows|Dark|Light' && (await theme.inputValue()) === 'system');
    await theme.selectOption('light');
    await sleep(300);
    const light = await look();
    t.check('Light turns the whole screen light, even with Windows dark', light.theme === 'light' && luminance(light.bg) > 0.7, JSON.stringify(light));
    const lc = await colours();
    t.check('light: text and quieter text are easy to read', contrast(lc.text, lc.bg) >= 7 && contrast(lc.muted, lc.bg) >= 4.5 && contrast(lc.muted, lc.panel) >= 4.5, `text ${contrast(lc.text, lc.bg).toFixed(1)}, muted ${contrast(lc.muted, lc.bg).toFixed(1)} / ${contrast(lc.muted, lc.panel).toFixed(1)}`);
    t.check('light: empty steps stand out from the background', contrast(lc.stepOff, lc.bg) >= 1.1 && luminance(lc.stepOff) < luminance(lc.bg), `${contrast(lc.stepOff, lc.bg).toFixed(2)}`);
    await win.click('.modal button.primary:has-text("Close")');
    await win.screenshot({ path: 'test-results/look-light.png' }).catch(() => {});
    const settings = await win.evaluate(() => window.bdb.settingsGet());
    t.check('the choice is saved', settings.layout?.theme === 'light', JSON.stringify(settings.layout));

    // Kept after a restart, from the first frame (the splash and the window).
    await closeApp(app, win);
    ({ app, win, pageErrors } = await launchApp(profile));
    win.setDefaultTimeout(15000);
    await win.emulateMedia({ colorScheme: 'dark' });
    await sleep(200);
    t.check('after a restart it is still light', (await look()).theme === 'light');
    const bg = await app.evaluate(({ BrowserWindow }) => BrowserWindow.getAllWindows()[0].getBackgroundColor());
    t.check('the window itself starts light, so it never flashes dark', /^#EEF0F3$/i.test(bg), bg);
    await win.click('button.settings-btn');
    await win.locator('.modal select[aria-label="Theme"]').selectOption('dark');
    await sleep(300);
    const dark = await look();
    t.check('Dark turns it back', dark.theme === 'dark' && luminance(dark.bg) < 0.05, JSON.stringify(dark));
    const dc = await colours();
    t.check('dark: text and quieter text are easy to read', contrast(dc.text, dc.bg) >= 7 && contrast(dc.muted, dc.bg) >= 4.5, `text ${contrast(dc.text, dc.bg).toFixed(1)}, muted ${contrast(dc.muted, dc.bg).toFixed(1)}`);
    await win.click('.modal button.primary:has-text("Close")');
    await win.screenshot({ path: 'test-results/look-dark.png' }).catch(() => {});

    // 4. Pattern pictures.
    const project = () => win.evaluate(() => window.__engine['project']);
    const hitsIn = (p, pt) => p.tracks.reduce((n, tr) => {
      const lane = pt.lanes[tr.id];
      if (!lane) return n;
      return n + lane.steps.slice(0, Math.min(lane.length, 16)).filter((s) => s.on).length;
    }, 0);
    let p = await project();
    const pics = await win.$$eval('.patternbar .pattern-btn', (bs) => bs.map((b) => ({ name: b.textContent, hits: Number(b.querySelector('svg.pattern-preview')?.dataset.hits ?? -1) })));
    t.check('every pattern button shows a picture of its beat', pics.length === p.patterns.length && pics.every((x, i) => x.name === p.patterns[i].name && x.hits === hitsIn(p, p.patterns[i])), JSON.stringify(pics));
    t.check('…lit in the tracks\' colours', await win.$eval('.pattern-btn.current svg.pattern-preview rect', (r) => r.getAttribute('fill')).then((f) => /^#[0-9a-f]{6}$/i.test(f)).catch(() => false));
    const cell = win.locator('[data-cell="t1:1"]');
    const wasOn = await cell.evaluate((c) => c.classList.contains('on'));
    await cell.click();
    await sleep(200);
    p = await project();
    const cur = p.patterns.find((x) => x.id === p.currentPatternId);
    const now = Number(await win.$eval('.pattern-btn.current svg.pattern-preview', (s) => s.dataset.hits));
    t.check('changing a step changes the picture at once', now === hitsIn(p, cur) && (await cell.evaluate((c) => c.classList.contains('on'))) !== wasOn, `${now} vs ${hitsIn(p, cur)}`);
    t.check('pattern buttons still read as their names', (await win.$$eval('.patternbar .pattern-btn', (bs) => bs.map((b) => b.textContent))).join('|') === p.patterns.map((x) => x.name).join('|'));
    t.check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win);
  }
}

await runStandalone(import.meta.url, 'Look: splash, light and dark, pattern pictures', run);
