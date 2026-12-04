// Per-step pitch and filter: the Pitch and Filter lanes under the grid, the step
// controls in the side panel, undo, a remembered lane, and what you hear: a tuned step
// plays higher or lower, a filtered step is darker, in the export as in playback.
import { closeApp, launchApp, newProfile, runStandalone } from './lib.mjs';

export async function run(t) {
  const profile = newProfile();
  let { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  const step = (track, i) =>
    win.evaluate(
      ([track, i]) => {
        const p = window.__engine['project'];
        return p.patterns.find((x) => x.id === p.currentPatternId).lanes[track].steps[i];
      },
      [track, i],
    );
  const box = async (sel) => (await win.locator(sel).boundingBox());
  // A click in the lane over step i, at height f (0 = bottom, 1 = top).
  const clickLane = async (i, f) => {
    const bars = await box('.step-lane-bars');
    const slot = await box(`.lane-slot[data-lane-step="${i}"]`);
    await win.mouse.move(slot.x + slot.width / 2, bars.y + bars.height * (1 - f));
    await win.mouse.down();
    await win.mouse.up();
    await sleep(120);
  };
  const output = (label) => win.locator(`.inspector .slider:has(label:text-is("${label}")) output`).textContent();

  try {
    // Select kick step 1 (it is on in the new project): click it off and on again.
    await win.click('[data-cell="t1:0"]');
    await win.click('[data-cell="t1:0"]');
    await sleep(150);
    t.check('step 1 of the kick is on and selected', (await step('t1', 0)).on === true);
    const kinds = await win.locator('.step-lane-kinds button').allTextContents();
    t.check('the step lane offers Pitch and Filter', kinds.join('|') === 'Loudness|Chance|Timing|Pitch|Filter', kinds.join('|'));
    t.check('a new step plays at the track pitch, filter open', (await output('Step pitch')) === 'track pitch' && (await output('Step filter')) === 'open', `${await output('Step pitch')} / ${await output('Step filter')}`);

    // Pitch lane: the top is +24 semitones, the bottom -24, the middle the track's pitch.
    await win.locator('.step-lane').scrollIntoViewIfNeeded();
    await win.click('.step-lane-kinds button:has-text("Pitch")');
    await clickLane(0, 0.995);
    let st = await step('t1', 0);
    t.check('clicking the top of the Pitch lane tunes the step up two octaves', st.pitch === 24, st.pitch);
    await clickLane(0, 0.25);
    st = await step('t1', 0);
    t.check('below the middle tunes it down, in whole semitones', st.pitch === -12, st.pitch);
    t.check('the bar is drawn from the middle', await win.$eval('.step-lane-bars.pitch .lane-slot[data-lane-step="0"] .lane-bar', (b) => b.style.bottom !== '0px' && b.style.bottom !== '50%'));
    t.check('the bar says the semitones', (await win.getAttribute('.lane-slot[data-lane-step="0"]', 'title')) === 'Step 1: -12 semitones');
    t.check('the side panel shows the step pitch', (await output('Step pitch')) === '-12 semitones', await output('Step pitch'));
    t.check('the grid cell says it is tuned', /pitch -12/.test(await win.getAttribute('[data-cell="t1:0"]', 'aria-label')));

    // Filter lane: the bottom closes the low-pass, the top leaves it open.
    await win.screenshot({ path: '/tmp/claude-0/st.png' });
    await win.click('.step-lane-kinds button:has-text("Filter")');
    await clickLane(0, 0.3);
    st = await step('t1', 0);
    t.check('the Filter lane closes the step low-pass', Math.abs(st.filter - 0.3) < 0.03, st.filter);
    t.check('the filter shows as a frequency', /^Step 1: low-pass \d+(\.\d)? (Hz|kHz)$/.test(await win.getAttribute('.lane-slot[data-lane-step="0"]', 'title')), await win.getAttribute('.lane-slot[data-lane-step="0"]', 'title'));
    t.check('the side panel shows it too', /low-pass/.test(await output('Step filter')), await output('Step filter'));
    await win.evaluate(() => document.activeElement?.blur());
    await win.keyboard.press('Control+z');
    await sleep(150);
    st = await step('t1', 0);
    t.check('undo takes the filter back', st.filter === 1 && st.pitch === -12, st);

    // The side panel slider changes the step too.
    const slider = win.locator('.inspector .slider:has(label:text-is("Step pitch")) input');
    await slider.focus();
    await win.keyboard.press('ArrowRight');
    await sleep(120);
    t.check('the Pitch slider moves the step one semitone', (await step('t1', 0)).pitch === -11, (await step('t1', 0)).pitch);

    // What you hear: renders of a single step.
    const sound = await win.evaluate(async () => {
      const { renderPattern, parseProject, serializeProject } = window.__bdb;
      const base = parseProject(serializeProject(JSON.parse(JSON.stringify(window.__engine.project))));
      const one = (patch, sound) => {
        const p = structuredClone(base);
        p.metronome = false;
        p.bpm = 120;
        for (const pat of p.patterns) for (const lane of Object.values(pat.lanes)) lane.steps.forEach((s) => (s.on = false));
        p.currentPatternId = p.patterns[0].id;
        p.tracks[0].sound = { ...p.tracks[0].sound, ...sound };
        Object.assign(p.patterns[0].lanes.t1.steps[0], { on: true, velocity: 1, probability: 1, micro: 0, ratchet: 1, pitch: 0, filter: 1, ...patch });
        return p;
      };
      const render = async (p) => (await renderPattern(p, { patternId: p.patterns[0].id, bars: 1 })).buffer;
      // Rising zero crossings per second over the first 0.1 s after the onset.
      const freq = (buf) => {
        const d = buf.getChannelData(0);
        const sr = buf.sampleRate;
        let start = d.findIndex((x) => Math.abs(x) > 0.01);
        start += Math.round(0.005 * sr);
        const end = start + Math.round(0.1 * sr);
        let n = 0;
        for (let i = start + 1; i < end; i++) if (d[i - 1] < 0 && d[i] >= 0) n++;
        return n / 0.1;
      };
      // A short click: rising zero crossings per second while it sounds.
      const burst = (buf) => {
        const d = buf.getChannelData(0);
        const sr = buf.sampleRate;
        let first = -1, last = -1, n = 0, a = -1, b = -1;
        for (let i = 1; i < d.length; i++) {
          if (Math.abs(d[i]) > 0.01) (first < 0 && (first = i)), (last = i);
        }
        for (let i = first + 1; i <= last; i++) if (d[i - 1] < 0 && d[i] >= 0) (a < 0 && (a = i)), (b = i), n++;
        return ((n - 1) * sr) / (b - a);
      };
      // Energy above roughly 2 kHz: the sum of squared differences between samples.
      const bright = (buf) => {
        const d = buf.getChannelData(0);
        let e = 0;
        for (let i = 1; i < d.length; i++) e += (d[i] - d[i - 1]) ** 2;
        return e;
      };
      const synth = { source: 'synth', wave: 'sine', note: 57, pitch: 0, decay: 0, release: 0.3, lowpass: 20000, filterEnv: 0 };
      const s0 = freq(await render(one({}, synth)));
      const sUp = freq(await render(one({ pitch: 12 }, synth)));
      const sDown = freq(await render(one({ pitch: -12 }, synth)));
      const sample = { source: 'sample', sampleId: 'factory:metro-hi', pitch: 0, reverse: false, release: 5, lowpass: 20000, filterEnv: 0 };
      const m0 = burst(await render(one({}, sample)));
      const mUp = burst(await render(one({ pitch: 7 }, sample)));
      const hat = { source: 'sample', sampleId: 'factory:hat-open', pitch: 0, reverse: false, lowpass: 20000, filterEnv: 0 };
      const open = bright(await render(one({}, hat)));
      const dark = bright(await render(one({ filter: 0.4 }, hat)));
      return { s0, sUp, sDown, m0, mUp, open, dark };
    });
    const near = (a, b, tol) => Math.abs(a / b - 1) < tol;
    t.check('a synth step tuned up an octave plays at twice the pitch', near(sound.sUp, 2 * sound.s0, 0.05), sound);
    t.check('…and down an octave at half', near(sound.sDown, sound.s0 / 2, 0.08), sound);
    t.check('a sample step tuned up a fifth plays 1.5 times higher', near(sound.mUp, sound.m0 * Math.pow(2, 7 / 12), 0.03), sound);
    t.check('a filtered step is much darker than an open one', sound.dark < sound.open / 20, `${sound.dark.toExponential(2)} vs ${sound.open.toExponential(2)}`);

    // The lane you last used is remembered after a restart.
    await sleep(600);
    await closeApp(app, win);
    ({ app, win, pageErrors } = await launchApp(profile));
    const shown = await win.locator('.step-lane-kinds button[aria-checked="true"]').textContent();
    t.check('the lane you used last (Filter) is still shown after a restart', shown === 'Filter', shown);
    t.check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win);
  }
}

await runStandalone(import.meta.url, 'Per-step pitch and filter', run);
