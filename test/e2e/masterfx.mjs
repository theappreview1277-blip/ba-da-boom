// The master bus (step E): pump, EQ and compressor in the Mixer. Checks the controls, that a
// project without them sounds exactly as before, and what each part does to an export, then
// plays live with all three on.
import { closeApp, launchApp, newProfile, openTool, runStandalone } from './lib.mjs';

export async function run(t) {
  const profile = newProfile();
  const { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  const project = () => win.evaluate(() => window.__engine['project']);

  try {
    // 1. The controls.
    await openTool(win, 'Mixer');
    t.check('the Mixer ends with the master bus', await win.isVisible('.mixer .master-strip'));
    const sections = await win.$$eval('.master-strip section', (s) => s.map((x) => x.getAttribute('aria-label')).join('|'));
    t.check('…with Pump, EQ and Compressor', sections === 'Pump|EQ|Compressor', sections);
    t.check('a new project has no master settings saved', (await project()).master === undefined);
    await win.selectOption('select[aria-label="Pump key track"]', 't1');
    await sleep(150);
    let p = await project();
    t.check('picking a key track turns the pump on', p.master?.pumpTrack === 't1' && p.master.pumpDepth === 0.6, JSON.stringify(p.master));
    const thresh = win.locator('.master-strip .slider:has(label:text-is("Thresh")) input');
    await thresh.focus();
    for (let i = 0; i < 20; i++) await win.keyboard.press('ArrowLeft');
    await sleep(150);
    p = await project();
    t.check('the compressor threshold knob moves down from Off', p.master.compThreshold < 0, p.master.compThreshold);
    await win.evaluate(() => document.activeElement?.blur());
    await win.keyboard.press('Control+z');
    await sleep(150);
    // Each key press is its own edit, so one undo takes back the last press (-10 -> -9.5).
    t.check('undo takes back the last knob step', (await project()).master.compThreshold === p.master.compThreshold + 0.5, (await project()).master.compThreshold);

    // 2. Sound, from exports of the starter beat.
    const sound = await win.evaluate(async () => {
      const { renderPattern, parseProject, serializeProject } = window.__bdb;
      const base = parseProject(serializeProject(JSON.parse(JSON.stringify(window.__engine.project))));
      delete base.master;
      const render = async (master, more = {}) => {
        const p = structuredClone(base);
        p.metronome = false;
        if (master) p.master = { eqLow: 0, eqMid: 0, eqHigh: 0, compThreshold: 0, compRatio: 4, compAttack: 10, compRelease: 150, compMakeup: 0, pumpTrack: null, pumpDepth: 0.6, pumpRelease: 200, ...master };
        Object.assign(p, more);
        return (await renderPattern(p, { patternId: p.currentPatternId, bars: 2 })).buffer;
      };
      const ch = (b) => [b.getChannelData(0), b.getChannelData(1)];
      // Two plain renders of the same project differ by about one float step (~1e-7), so
      // "the same" means no sample apart by more than 1e-6 (-120 dB).
      const same = (a, b) => a.length === b.length && ch(a).every((x, c) => x.every((v, i) => Math.abs(v - ch(b)[c][i]) < 1e-6));
      const energy = (b, from = 0, to = b.length) => {
        let e = 0;
        for (const x of ch(b)) for (let i = from; i < to; i++) e += x[i] * x[i];
        return e;
      };
      // Energy of the sample-to-sample differences: mostly the highs.
      const bright = (b) => {
        let e = 0;
        for (const x of ch(b)) for (let i = 1; i < x.length; i++) e += (x[i] - x[i - 1]) ** 2;
        return e;
      };
      // A crude low band: a 50-sample moving average.
      const low = (b) => {
        let e = 0;
        for (const x of ch(b)) {
          let acc = 0;
          for (let i = 0; i < x.length; i++) {
            acc += x[i] - (i >= 50 ? x[i - 50] : 0);
            e += (acc / 50) ** 2;
          }
        }
        return e;
      };
      const peak = (b) => Math.max(...ch(b).map((x) => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0)));
      const plain = await render(null);
      const neutral = await render({});
      const diff = (a, b) => { let m = 0; for (let c = 0; c < 2; c++) { const x = ch(a)[c], y = ch(b)[c]; for (let i = 0; i < Math.min(x.length, y.length); i++) m = Math.max(m, Math.abs(x[i] - y[i])); } return m; };
      const lowUp = await render({ eqLow: 12 });
      const highDown = await render({ eqHigh: -12 });
      const comp = await render({ compThreshold: -30, compRatio: 10, compAttack: 1 });
      const compMakeup = await render({ compThreshold: -30, compRatio: 10, compAttack: 1, compMakeup: 12 });
      // Pump: the hats on beat 1 come right after the kick, so they get quieter.
      const hats = (b) => energy(b, 0, Math.round(0.1 * b.sampleRate));
      const pumped = await render({ pumpTrack: 't1', pumpDepth: 1, pumpRelease: 400 });
      const again = await render({ pumpTrack: 't1', pumpDepth: 1, pumpRelease: 400 });
      return {
        same: same(plain, neutral),
        low: low(lowUp) / low(plain),
        high: bright(highDown) / bright(plain),
        peakPlain: peak(plain),
        peakComp: peak(comp),
        peakMakeup: peak(compMakeup),
        pumpEarly: hats(pumped) / hats(plain),
        total: energy(pumped) / energy(plain),
        repeat: same(pumped, again),
        dbg: [diff(plain, neutral), diff(pumped, again)],
      };
    });
    t.check('master settings that change nothing leave the export exactly as before', sound.same, JSON.stringify(sound.dbg));
    t.check('EQ Low +12 dB brings up the bass', sound.low > 2, sound.low.toFixed(2));
    t.check('EQ High -12 dB takes away the highs', sound.high < 0.5, sound.high.toFixed(2));
    t.check('the compressor brings the peaks down', sound.peakComp < sound.peakPlain * 0.6, `${sound.peakComp.toFixed(3)} vs ${sound.peakPlain.toFixed(3)}`);
    t.check('makeup gain brings them back up', sound.peakMakeup > sound.peakComp * 2, `${sound.peakMakeup.toFixed(3)}`);
    t.check('the pump ducks the rest right after each kick', sound.total < 0.98, `total ${sound.total.toFixed(3)}, first 100 ms ${sound.pumpEarly.toFixed(3)}`);
    t.check('an export with the pump is the same every time', sound.repeat, String(sound.dbg[1]));

    // 3. Stems are the tracks before the master bus: the same with or without master settings.
    const stems = await win.evaluate(async () => {
      const { renderStems, parseProject, serializeProject } = window.__bdb;
      const base = parseProject(serializeProject(JSON.parse(JSON.stringify(window.__engine.project))));
      base.metronome = false;
      delete base.master;
      const withMaster = { ...structuredClone(base), master: { eqLow: 12, eqMid: 0, eqHigh: -12, compThreshold: -30, compRatio: 10, compAttack: 1, compRelease: 150, compMakeup: 6, pumpTrack: 't1', pumpDepth: 1, pumpRelease: 400 } };
      const a = await renderStems(base, { patternId: base.currentPatternId, bars: 1 });
      const b = await renderStems(withMaster, { patternId: base.currentPatternId, bars: 1 });
      let m = 0;
      for (let s = 0; s < a.length; s++) for (let c = 0; c < 2; c++) {
        const x = a[s].buffer.getChannelData(c), y = b[s].buffer.getChannelData(c);
        for (let i = 0; i < x.length; i++) m = Math.max(m, Math.abs(x[i] - y[i]));
      }
      return { n: a.length, same: a.length === b.length && a.length > 0, m };
    });
    t.check('stems ignore the master bus (tracks before it)', stems.same && stems.m < 1e-6, `${stems.n} stems, max diff ${stems.m}`);

    // 4. Live: play with all three on; the reduction meter moves.
    await win.evaluate(() => {
      const p = window.__engine['project'];
      window.__engine.update({ ...p, master: { ...p.master, eqLow: 3, compThreshold: -30, compRatio: 8, pumpTrack: 't1' } });
    });
    await win.keyboard.press('Space');
    await sleep(2500);
    const gr = await win.evaluate(() => window.__engine.readMeters(16).comp);
    const level = await win.evaluate(() => window.__engine.readMeters(16).left);
    await win.keyboard.press('Space');
    await sleep(300);
    t.check('live playback goes through the compressor (reduction shows)', gr > 1, `${gr.toFixed(1)} dB`);
    t.check('…and still makes sound', level > 0.01, level.toFixed(3));
    t.check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win);
  }
}

await runStandalone(import.meta.url, 'Master bus: pump, EQ and compressor', run);
