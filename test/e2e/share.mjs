// Templates and sharing: New project from a built-in template, saving and reusing your own
// template, and sharing a beat as a code, a badaboom:// link or a .bdbeat file, then opening it
// (pasted, from a file, from a link Windows hands over, with kit sounds coming along).
import { spawn } from 'node:child_process';
import { existsSync, readFileSync, rmSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { closeApp, launchApp, newProfile, runStandalone, stubDialogs } from './lib.mjs';

const require = createRequire(import.meta.url);

/** Start a second copy of the app with an argument, as Windows does for a clicked link. */
function secondLaunch(profile, ...extra) {
  const exe = process.env.ELECTRON_EXE || require('electron');
  const args = process.env.ELECTRON_EXE ? [] : ['.'];
  if (process.platform === 'linux') args.push('--no-sandbox');
  args.push(`--user-data-dir=${profile}`, ...extra);
  const child = spawn(exe, args, { stdio: 'ignore' });
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      child.kill();
      resolve(false);
    }, 15000);
    child.once('exit', () => {
      clearTimeout(timer);
      resolve(true);
    });
  });
}

const hitsOf = (p) => p.patterns.map((pt) => Object.values(pt.lanes).reduce((n, l) => n + l.steps.slice(0, l.length).filter((s) => s.on).length, 0));

export async function run(t) {
  const profile = newProfile();
  const work = newProfile();
  let { app, win, pageErrors } = await launchApp(profile);
  win.setDefaultTimeout(15000);
  const sleep = (ms) => win.waitForTimeout(ms);
  const project = () => win.evaluate(() => window.__engine['project']);
  const serial = () => win.evaluate(() => window.__bdb.serializeProject(window.__engine['project']));
  const status = () => win.textContent('.statusbar');
  const toast = () => win.textContent('.toast').catch(() => '');
  const clipboard = () => app.evaluate(({ clipboard }) => clipboard.readText());
  const allErrors = [];
  try {
    // --- 1. New project from a template ---
    await win.click('button[aria-label="New"]');
    // A function: the window is a new one after the restart below.
    const cards = () => win.locator('.modal[aria-label="New project"] .template');
    const names = await cards().locator('.template-name').allTextContents();
    t.check('New opens a choice of templates (starter, empty and 17 beats)', names.length === 19 && names[0] === 'Starter beat' && names[1] === 'Empty' && names.includes('House') && names.includes('Drum and bass'), names.join(', '));
    const pics = await cards().locator('svg.pattern-preview').evaluateAll((s) => s.map((x) => Number(x.dataset.hits)));
    t.check('each template shows a picture of its beat (Empty is blank)', pics.length === 19 && pics[1] === 0 && pics.filter((h, i) => i !== 1).every((h) => h > 0), pics.join(','));
    await cards().filter({ hasText: 'House' }).first().click();
    await win.waitForFunction(() => window.__engine['project'].bpm === 124, null, { timeout: 5000 }).catch(() => {});
    let p = await project();
    t.check('picking House starts a house project at 124 BPM, beats on A to D', p.bpm === 124 && hitsOf(p).every((h) => h > 0) && p.name === 'Untitled', `${p.bpm} ${hitsOf(p)} ${p.name}`);
    t.check('…as a new project with no file and nothing unsaved', (await status()).startsWith('Not saved yet') && !(await status()).includes('unsaved'), await status());
    t.check('the dialog closes', (await win.locator('.modal').count()) === 0);

    // With unsaved changes it asks first; Cancel keeps the work.
    await win.click('[data-cell="t2:3"]');
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Empty' }).first().click();
    const ask = await win.waitForSelector('.modal[aria-label="Save changes?"]', { timeout: 5000 }).catch(() => null);
    t.check('with unsaved changes, a template asks "Save changes?" first', !!ask);
    if (ask) await win.click('.modal button:has-text("Cancel")');
    p = await project();
    t.check('Cancel keeps the project as it was', p.bpm === 124 && hitsOf(p)[0] > 0);
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Empty' }).first().click();
    await win.click('.modal button:has-text("Don\'t save")');
    await sleep(300);
    p = await project();
    t.check('"Don\'t save" then starts the Empty template', hitsOf(p).every((h) => h === 0) && p.bpm === 120, `${hitsOf(p)} ${p.bpm}`);

    // --- 2. My templates ---
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Hip-hop: boom bap' }).first().click();
    await sleep(300);
    await win.click('[data-cell="t15:1"]'); // a ride on step 2: makes it our own
    const mineSerial = await serial();
    const mineProject = await project();
    await win.click('button[aria-label="New"]');
    t.check('My templates starts empty', (await win.textContent('.modal[aria-label="New project"]')).includes('None yet'));
    await win.fill('.modal input[aria-label="Template name"]', '  My   groove ');
    await win.click('.modal button:has-text("Save template")');
    await win.waitForSelector('.my-templates li', { timeout: 5000 }).catch(() => {});
    t.check('Save template adds it to My templates (name tidied)', (await win.locator('.my-templates .template-open').allTextContents()).join('|') === 'My groove');
    t.check('…and says so', (await toast()).includes('Saved the template "My groove"'), await toast());
    const settings = JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8'));
    t.check('it is kept in the app settings', settings.templates?.length === 1 && settings.templates[0].name === 'My groove' && JSON.parse(settings.templates[0].text).bpm === mineProject.bpm);
    await win.click('.modal button:has-text("Save template")');
    await sleep(300);
    t.check('saving again under the same name updates it, no duplicate', (await win.locator('.my-templates li').count()) === 1 && (await toast()).includes('Updated'));
    await win.click('.modal button:has-text("Cancel")');

    // After a restart the template is still there and gives back the project.
    await closeApp(app, win);
    ({ app, win, pageErrors } = await launchApp(profile));
    allErrors.push(...pageErrors);
    win.setDefaultTimeout(15000);
    await win.click('button[aria-label="New"]');
    await win.waitForSelector('.my-templates li', { timeout: 5000 }).catch(() => {});
    t.check('after a restart My templates still lists it', (await win.locator('.my-templates .template-open').allTextContents()).join('|') === 'My groove');
    await win.click('.my-templates .template-open');
    await sleep(400);
    p = await project();
    const same = (a, b) => JSON.stringify({ ...JSON.parse(a), name: 0, currentPatternId: 0 }) === JSON.stringify({ ...JSON.parse(b), name: 0, currentPatternId: 0 });
    t.check('picking it starts a project exactly like the one saved', same(await serial(), mineSerial) && p.name === 'Untitled');
    await win.click('button[aria-label="New"]');
    await win.click('.modal button[aria-label="Remove template My groove"]');
    await sleep(300);
    t.check('Remove takes it off the list and out of the settings', (await win.locator('.my-templates li').count()) === 0 && !JSON.parse(readFileSync(join(profile, 'settings.json'), 'utf8')).templates);
    await win.click('.modal button:has-text("Cancel")');

    // --- 3. Share a beat: code and link ---
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Trap' }).first().click();
    await sleep(300);
    await win.click('[data-cell="t9:5"]');
    const sent = await serial();
    await win.click('button[aria-label="Share"]');
    await win.waitForFunction(() => window.__lastShare?.code, null, { timeout: 5000 }).catch(() => {});
    const code = await win.inputValue('.modal textarea[aria-label="Beat code"]');
    t.check('Share shows a beat code (BDB1-…), short enough for a message', /^BDB1-[A-Za-z0-9_-]+$/.test(code) && code.length < 3000, `${code.length} characters`);
    t.check('with only factory sounds there is no warning', (await win.locator('.modal .warn').count()) === 0);
    await win.click('.modal button:has-text("Copy code")');
    await sleep(300);
    t.check('Copy code puts the code on the clipboard', (await clipboard()) === code, (await clipboard()).slice(0, 40));
    await win.click('.modal button:has-text("Copy link")');
    await sleep(300);
    t.check('Copy link puts a badaboom:// link on the clipboard', (await clipboard()) === `badaboom://beat/${code}`);
    await win.click('.modal button:has-text("Close")');

    // Opening it: pasted into Share a beat, here wrapped in a message as mail programs do.
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Empty' }).first().click();
    await win.click('.modal button:has-text("Don\'t save")').catch(() => {});
    await sleep(300);
    await win.click('button[aria-label="Share"]');
    t.check('Open beat waits for a code', await win.isDisabled('.modal button:has-text("Open beat")'));
    await win.fill('.modal textarea[aria-label="Paste a beat code"]', `Hi, try this:\n\n${code.match(/.{1,72}/g).join('\n')}\n\nCheers`);
    await win.click('.modal button:has-text("Open beat")');
    await win.waitForFunction((bpm) => window.__engine['project'].bpm === bpm, JSON.parse(sent).bpm, { timeout: 5000 }).catch(() => {});
    t.check('a pasted code (even wrapped over lines in a message) opens the same beat', same(await serial(), sent), await toast());
    t.check('…and says what was opened', (await toast()).includes('Opened the shared beat'), await toast());

    // A damaged code is refused and changes nothing.
    await win.click('button[aria-label="Share"]');
    await win.fill('.modal textarea[aria-label="Paste a beat code"]', code.slice(0, 60));
    await win.click('.modal button:has-text("Open beat")');
    await sleep(500);
    t.check('a cut-off code is refused with a clear message, project unchanged', (await toast()).includes('incomplete or damaged') && same(await serial(), sent), await toast());

    // --- 4. Beat file: save, then open with Open ---
    const beatFile = join(work, 'Trap beat.bdbeat');
    await stubDialogs(app, { savePath: beatFile, openPath: beatFile });
    await win.click('button[aria-label="Share"]');
    await win.waitForFunction(() => document.querySelector('.modal textarea[aria-label="Beat code"]')?.value.startsWith('BDB1-'));
    await win.click('.modal button:has-text("Save as beat file")');
    await sleep(500);
    const fileText = existsSync(beatFile) ? readFileSync(beatFile, 'utf8') : '';
    t.check('Save as beat file writes a small .bdbeat file holding the code', fileText.trim() === code, `${fileText.length} bytes`);
    await win.click('.modal button:has-text("Close")');
    await win.click('[data-cell="t1:2"]');
    await win.click('button[aria-label="Open"]');
    await win.click('.modal button:has-text("Don\'t save")').catch(() => {});
    await sleep(800);
    t.check('Open takes a .bdbeat file and opens the beat', same(await serial(), sent), await toast());

    // --- 5. Kit sounds come along, and are fetched when missing ---
    await win.selectOption('select[aria-label=Kit]', 'AcousticKit');
    await win.waitForFunction(() => window.__lastKit?.kit === 'AcousticKit', null, { timeout: 60000 }).catch(() => {});
    // __lastKit is set as the kit is put on the tracks; the engine gets the project a moment later.
    await win.waitForFunction(() => window.__engine['project'].tracks.some((tr) => tr.sound.sampleId.startsWith('user:')), null, { timeout: 5000 }).catch(() => {});
    const kitSerial = await serial();
    await win.click('button[aria-label="Share"]');
    await win.waitForFunction(() => window.__lastShare?.code && document.querySelector('.modal textarea[aria-label="Beat code"]')?.value.startsWith('BDB1-'));
    const kitCode = await win.inputValue('.modal textarea[aria-label="Beat code"]');
    await win.click('.modal button:has-text("Close")');
    const used = [...new Set(JSON.parse(kitSerial).tracks.map((tr) => tr.sound.sampleId).filter((s) => s.startsWith('user:')))].map((s) => s.slice(5));
    const pool = join(profile, 'sample-pool');
    for (const f of used) rmSync(join(pool, f), { force: true });
    t.check('(set-up) the kit\'s files are gone from the sample pool', used.length > 0 && used.every((f) => !existsSync(join(pool, f))), `${used.length} files`);
    await win.click('button[aria-label="Share"]');
    await win.fill('.modal textarea[aria-label="Paste a beat code"]', kitCode);
    await win.click('.modal button:has-text("Open beat")');
    await win.click('.modal button:has-text("Don\'t save")').catch(() => {});
    await win.waitForFunction(() => window.__lastOpenedBeat?.kits?.length, null, { timeout: 30000 }).catch(() => {});
    const opened = await win.evaluate(() => window.__lastOpenedBeat);
    t.check('a shared beat on a kit names the kit, and the kit is put back in the pool', opened?.kits?.join() === 'AcousticKit' && !opened.failedKits.length && used.every((f) => existsSync(join(pool, f))), JSON.stringify(opened));
    await win.waitForFunction(() => [...window.__engine['status'].values()].every((s) => s !== 'loading'), null, { timeout: 15000 }).catch(() => {});
    p = await project();
    const kitStatus = await win.evaluate((ids) => ids.map((id) => window.__engine['status'].get(id)), p.tracks.map((tr) => tr.sound.sampleId));
    t.check('…so every track plays its kit sound (none missing)', kitStatus.every((s) => s === 'ok') && p.tracks.filter((tr) => tr.sound.sampleId.startsWith('user:')).length === used.length, kitStatus.join(','));
    t.check('…and only the kit sounds the tracks use travel in the code', Object.keys(p.samples).filter((k) => k.startsWith('user:')).length <= used.length);

    // Own samples can't go in a code: the dialog says which tracks play the factory sound instead.
    await win.click('.row >> nth=2 >> .track-name');
    await win.setInputFiles('.browser input[type=file]', { name: 'My clap.wav', mimeType: 'audio/wav', buffer: readFileSync('resources/samples/clap.wav') });
    await win.waitForSelector('.sample:has-text("My clap")');
    await win.dblclick('.sample:has-text("My clap")');
    await sleep(300);
    await win.click('button[aria-label="Share"]');
    await win.waitForSelector('.modal .warn', { timeout: 5000 }).catch(() => {});
    const warn = await win.textContent('.modal .warn').catch(() => '');
    const third = (await project()).tracks[2];
    t.check('a track on an imported sample is named in a warning (factory sound sent instead)', third.sound.sampleId.startsWith('user:') && warn.includes(`Track ${third.name} uses a sample you imported`) && warn.includes('factory sound'), warn);
    await win.click('.modal button:has-text("Close")');

    // --- 6. A badaboom:// link Windows hands to the app ---
    await win.click('button[aria-label="New"]');
    await cards().filter({ hasText: 'Empty' }).first().click();
    await win.click('.modal button:has-text("Don\'t save")').catch(() => {});
    await sleep(300);
    // Windows starts the app as: Ba-da-boom.exe -- "<link>" (build/installer.nsh).
    const handed = await secondLaunch(profile, '--', `badaboom://beat/${code}`);
    await win.waitForFunction((bpm) => window.__engine['project'].bpm === bpm, JSON.parse(sent).bpm, { timeout: 10000 }).catch(() => {});
    t.check('a clicked badaboom:// link opens the beat in the open window (the second copy closes)', handed && same(await serial(), sent));
    await win.click('[data-cell="t1:2"]');
    await secondLaunch(profile, `badaboom://beat/${code}`);
    const asked = await win.waitForSelector('.modal[aria-label="Save changes?"]', { timeout: 5000 }).catch(() => null);
    t.check('with unsaved changes a link asks first', !!asked);
    if (asked) await win.click('.modal button:has-text("Cancel")');
    await closeApp(app, win);
    allErrors.push(...pageErrors);

    // Started by a link, as Windows does when the app is closed.
    ({ app, win, pageErrors } = await launchApp(profile, ['--', `badaboom://beat/${code}`]));
    await win.waitForFunction((bpm) => window.__engine['project'].bpm === bpm, JSON.parse(sent).bpm, { timeout: 10000 }).catch(() => {});
    t.check('the app started by a link opens that beat', same(await serial(), sent));
    allErrors.push(...pageErrors);
    t.check('no page errors', allErrors.length === 0, allErrors.join(' | ') || 'none');
  } finally {
    await closeApp(app, win).catch(() => {});
    rmSync(work, { recursive: true, force: true });
  }
}

await runStandalone(import.meta.url, 'Templates and sharing beats', run);
