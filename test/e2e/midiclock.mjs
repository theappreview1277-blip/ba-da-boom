// MIDI clock (step F), with stand-in MIDI ports since test machines have none: following a
// clock (its tempo, Start, staying in step, Stop, and handing the tempo back when it goes
// quiet), and sending ours (Start, evenly spaced pulses at the project's tempo, Stop).
import { closeApp, launchApp, newProfile, runStandalone } from './lib.mjs';

const fakes = `(() => {
  const inputs = new Map();
  const outputs = new Map();
  const access = { inputs, outputs, sysexEnabled: false, onstatechange: null };
  const input = (name) => {
    let handler = null;
    const it = { id: name, name, type: 'input', state: 'connected', connection: 'closed',
      get onmidimessage() { return handler; },
      set onmidimessage(f) { handler = f; it.connection = f ? 'open' : 'closed'; },
      async close() { handler = null; it.connection = 'closed'; return it; } };
    return it;
  };
  inputs.set('Test Clock', input('Test Clock'));
  window.__sent = [];
  outputs.set('Test Out', { id: 'Test Out', name: 'Test Out', type: 'output', state: 'connected', connection: 'open',
    send(data, ts) { window.__sent.push([data[0], ts ?? performance.now(), performance.now()]); } });
  // A clock generator: pulses at a tempo, each stamped with the time it is due.
  let timer = 0;
  window.__clock = {
    start(bpm) {
      const ms = 60000 / bpm / 24;
      let next = performance.now();
      clearInterval(timer);
      timer = setInterval(() => {
        const h = inputs.get('Test Clock').onmidimessage;
        while (next <= performance.now()) {
          h?.({ data: new Uint8Array([0xf8]), timeStamp: next });
          // The first pulse after Start is the downbeat (bar 0).
          if (window.__clockStarted === null) window.__clockStarted = next;
          next += ms;
        }
      }, 4);
      window.__clockMs = ms;
    },
    send(byte) {
      const t = performance.now();
      if (byte === 0xfa) window.__clockStarted = null;
      inputs.get('Test Clock').onmidimessage?.({ data: new Uint8Array([byte]), timeStamp: t });
      return t;
    },
    stop() { clearInterval(timer); },
  };
  navigator.requestMIDIAccess = async () => access;
})();`;

export async function run(t) {
  const profile = newProfile();
  let { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  try {
    await win.addInitScript(fakes);
    await win.reload();
    await win.waitForFunction(() => window.__engine?.['status']?.size >= 18 && [...window.__engine['status'].values()].every((s) => s !== 'loading'), null, { timeout: 30000 });
    await win.waitForFunction(() => window.__engine.ac.currentTime > 0, null, { timeout: 10000 });
    const recover = win.locator('.modal button:has-text("Recover")');
    if (await recover.waitFor({ timeout: 2000 }).then(() => true, () => false)) await recover.click();
    await sleep(300);

    // 1. Settings.
    await win.click('button.settings-btn');
    const ins = await win.$$eval('select[aria-label="Follow MIDI clock from"] option', (o) => o.map((x) => x.textContent));
    const outs = await win.$$eval('select[aria-label="Send MIDI clock to"] option', (o) => o.map((x) => x.textContent));
    t.check('Settings offers the MIDI inputs to follow a clock from', ins.join('|') === 'Off (use the BPM here)|Test Clock', ins.join('|'));
    t.check('…and the outputs to send ours to', outs.join('|') === 'Off|Test Out', outs.join('|'));
    await win.selectOption('select[aria-label="Follow MIDI clock from"]', 'Test Clock');
    await sleep(200);
    t.check('it waits for a clock', /Waiting for a clock from Test Clock/.test(await win.textContent('.clock-state')), await win.textContent('.clock-state'));

    // 2. Following: tempo first.
    await win.evaluate(() => window.__clock.start(140));
    await sleep(1200);
    const bpm = await win.evaluate(() => window.__engine.clockBpm);
    t.check('the clock\'s tempo is measured', Math.abs(bpm - 140) < 0.5, String(bpm));
    t.check('Settings says it is following', /Following the clock from Test Clock at 14\d\.\d BPM/.test(await win.textContent('.clock-state')), await win.textContent('.clock-state'));
    await win.click('.modal button:has-text("Close")');
    t.check('the top bar shows the clock\'s tempo', /Clock 1(39\.\d|40\.\d)/.test((await win.textContent('.clock-badge').catch(() => '')) ?? ''), await win.textContent('.clock-badge').catch(() => 'none'));
    t.check('…and the project\'s own BPM is left as it was', (await win.evaluate(() => window.__engine.project.bpm)) === 120);

    // Start: we play, and stay in step with the clock.
    await win.evaluate(() => window.__clock.send(0xfa));
    await sleep(400);
    t.check('Start plays', await win.evaluate(() => window.__engine.isPlaying));
    t.check('…and the Play button shows it', await win.isVisible('.transport button.play.on'));
    await sleep(4000);
    const gaps = [];
    for (let i = 0; i < 5; i++) {
      gaps.push(
        await win.evaluate(() => {
          const now = performance.now();
          const clockBar = (now - window.__clockStarted) / (window.__clockMs * 96);
          return ((window.__engine.barAt(now) - clockBar) / (140 / 240)) * 1000;
        }),
      );
      await sleep(150);
    }
    const worst = Math.max(...gaps.map(Math.abs));
    t.check('after a few seconds our bars line up with the clock\'s (within 10 ms)', worst < 10, gaps.map((g) => g.toFixed(1)).join(', ') + ' ms');
    await win.evaluate(() => window.__clock.send(0xfc));
    await sleep(300);
    t.check('Stop stops', !(await win.evaluate(() => window.__engine.isPlaying)));

    // The clock goes quiet: the project's tempo is back.
    await win.evaluate(() => window.__clock.stop());
    await sleep(2800);
    t.check('when the clock goes quiet, the project\'s tempo is back', (await win.evaluate(() => window.__engine.clockBpm)) === null && !(await win.isVisible('.clock-badge')));

    // 3. Sending ours.
    await win.click('button.settings-btn');
    await win.selectOption('select[aria-label="Follow MIDI clock from"]', '');
    await win.selectOption('select[aria-label="Send MIDI clock to"]', 'Test Out');
    await win.click('.modal button:has-text("Close")');
    await sleep(200);
    await win.evaluate(() => (window.__sent = []));
    await win.keyboard.press('Space');
    await sleep(2500);
    const check = await win.evaluate(() => {
      const e = window.__engine;
      const pulses = window.__sent.filter(([b]) => b === 0xf8);
      const expected = pulses.map((_, i) => e.timeOfBar(i / 96));
      return {
        first: window.__sent[0]?.[0],
        n: pulses.length,
        spacing: (pulses.at(-1)[1] - pulses[0][1]) / (pulses.length - 1),
        off: Math.max(...pulses.map((p, i) => Math.abs(p[1] - expected[i]))),
        early: Math.min(...pulses.map((p) => p[1] - p[2])),
      };
    });
    await win.keyboard.press('Space');
    await sleep(200);
    const last = await win.evaluate(() => window.__sent.at(-1)?.[0]);
    t.check('playing sends Start first', check.first === 0xfa, String(check.first));
    t.check('…then 24 pulses a beat at the project\'s 120 BPM', Math.abs(check.spacing - 60000 / 120 / 24) < 0.05, `${check.n} pulses, ${check.spacing.toFixed(3)} ms apart`);
    t.check('…each stamped with when its moment is heard', check.off < 2, `${check.off.toFixed(2)} ms`);
    t.check('…and sent ahead of time', check.early > 0, `${check.early.toFixed(1)} ms ahead at least`);
    t.check('stopping sends Stop', last === 0xfc, String(last));
    t.check('no page errors', pageErrors.length === 0, pageErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win);
  }
}

await runStandalone(import.meta.url, 'MIDI clock: follow and send', run);
