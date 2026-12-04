// The Code tab (step F): the beat as Strudel code, code that plays, mistakes shown with their
// line, code copied onto the grid with one undo, kept in the saved project, and code that
// tries to reach JavaScript refused.
import { closeApp, launchApp, newProfile, openTool, runStandalone } from './lib.mjs';

export async function run(t) {
  const profile = newProfile();
  const { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  const project = () => win.evaluate(() => window.__engine['project']);
  const box = win.locator('textarea[aria-label="Strudel code"]');
  const ons = (track) =>
    win.evaluate((track) => {
      const p = window.__engine['project'];
      const lane = p.patterns.find((x) => x.id === p.currentPatternId).lanes[p.tracks[track].id];
      return lane.steps.slice(0, lane.length).map((s, i) => (s.on ? i : -1)).filter((i) => i >= 0);
    }, track);
  const level = async (ms = 1500) => {
    let peak = 0;
    for (let i = 0; i < ms / 50; i++) {
      await sleep(50);
      peak = Math.max(peak, await win.evaluate(() => window.__engine.readMeters(16).left));
    }
    return peak;
  };

  try {
    // 1. The tab and the beat as code.
    await openTool(win, 'Code');
    t.check('the Code tab is there', await box.isVisible());
    t.check('a new project has no code saved', (await project()).code === undefined);
    const kickBefore = await ons(0);
    await win.click('.code-tool button:has-text("From the beat")');
    await sleep(150);
    const text = await box.inputValue();
    t.check('From the beat writes one line per playing track', /\$: s\("kick/.test(text) && /\$: s\("(snare|closed_hat)/.test(text), text.split('\n').slice(0, 3).join(' | '));
    t.check('…and the code is saved with the project', (await project()).code === text);

    // 2. It plays.
    await win.click('.code-tool button:has-text("Play code")');
    await sleep(300);
    t.check('Play code plays the code', await win.evaluate(() => window.__engine.playingCode));
    t.check('…and it makes sound', (await level()) > 0.01);
    t.check('…and says so', /Playing your code/.test(await win.textContent('.code-status')));
    await win.click('.code-tool button:has-text("Stop")');
    await sleep(300);
    t.check('Stop stops it', !(await win.evaluate(() => window.__engine.isPlaying)));

    // 3. A mistake shows its line, and nothing plays.
    await box.fill('s("bd*4")\n  .gain(0.5\n');
    await win.click('.code-tool button:has-text("Play code")');
    await sleep(200);
    const err = await win.textContent('.code-error').catch(() => '');
    t.check('a mistake is shown with its line', /^Line 3/.test(err ?? ''), err);
    t.check('…and nothing plays', !(await win.evaluate(() => window.__engine.isPlaying)));
    await box.fill('s("a").constructor("return process")');
    await win.click('.code-tool button:has-text("Play code")');
    await sleep(200);
    t.check('code that reaches for JavaScript is refused', /isn't a pattern method/.test((await win.textContent('.code-error').catch(() => '')) ?? ''));

    // 4. Ctrl+Enter plays; new code takes over while playing.
    await box.fill('s("bd*4")');
    await box.press('Control+Enter');
    await sleep(400);
    t.check('Ctrl+Enter plays the code', await win.evaluate(() => window.__engine.playingCode));
    t.check('…and Space in the code box types a space, not stop', await (async () => {
      await box.press('End');
      await box.press('Space');
      return (await box.inputValue()).endsWith(' ') && (await win.evaluate(() => window.__engine.isPlaying));
    })());
    await win.evaluate(() => document.activeElement?.blur());
    await win.keyboard.press('Space');
    await sleep(300);

    // 5. Copy to grid, and one undo.
    await box.fill('s("bd ~ bd ~ ~ ~ bd ~, ~ ~ ~ ~ sd ~ ~ ~")');
    await win.click('.code-tool button:has-text("Copy to grid")');
    await sleep(200);
    t.check('Copy to grid writes the kick', JSON.stringify(await ons(0)) === '[0,4,12]', JSON.stringify(await ons(0)));
    t.check('…and the snare', JSON.stringify(await ons(2)) === '[8]', JSON.stringify(await ons(2)));
    t.check('…and empties the tracks the code does not play', (await ons(5)).length === 0);
    t.check('…and says how many hits', /4 hits copied/.test(await win.textContent('.toast, .notice, [role=status]').catch(() => '')), await win.textContent('.toast, .notice, [role=status]').catch(() => ''));
    await win.evaluate(() => document.activeElement?.blur());
    await win.keyboard.press('Control+z');
    await sleep(200);
    t.check('one undo puts the grid back', JSON.stringify(await ons(0)) === JSON.stringify(kickBefore), JSON.stringify(await ons(0)));
    t.check('…and keeps the code', (await project()).code?.startsWith('s("bd ~ bd'));

    // 6. Kept in the file.
    const saved = await win.evaluate(() => {
      const { parseProject, serializeProject } = window.__bdb;
      return parseProject(serializeProject(window.__engine.project)).code;
    });
    t.check('the code is kept when the project is saved and opened', saved?.startsWith('s("bd ~ bd'));
    t.check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win);
  }
}

await runStandalone(import.meta.url, 'Code tab (Strudel)', run);
