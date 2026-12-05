# Flint User Manual

For version 0.1.8. An editable copy of this manual is kept as a Claude doc; this file is the copy that ships with the source.

**Contents:** [1. Welcome](#1-welcome) · [2. Getting started](#2-getting-started) · [3. Making beats](#3-making-beats) · [4. Sounds](#4-sounds) · [5. Beat tools](#5-beat-tools) · [6. Playing live](#6-playing-live) · [7. Saving, exporting, sharing and updates](#7-saving-exporting-sharing-and-updates) · [8. The VST3 and CLAP plugin](#8-the-vst3-and-clap-plugin) · [9. How-tos](#9-how-tos) · [10. Keyboard shortcuts and troubleshooting](#10-keyboard-shortcuts-and-troubleshooting) · [11. Glossary](#11-glossary) · [12. Index](#12-index)

## 1. Welcome

Flint is a drum machine for Windows: pick a beat, press Space to play it, then make it yours. This manual covers version 0.1.8. Flint was called Ba-da-boom before 0.1.8; projects, beats, settings and sounds from then open as before.

What it can do:

- Play and edit beats on a step grid with 16 tracks and up to 64 steps per track, and tune or filter any single step.
- Load nearly 100 named classic beats (Amen, Funky Drummer and more), each with several variants.
- Write beats for you in 16 kinds of music, finish a beat you started, add fills and make it feel human.
- Build the drums for a whole track, with intro, verses, choruses, builds, breaks, fills and an outro.
- Play live on pads with the mouse, the computer keyboard or a MIDI controller.
- Start a project from a template, export a WAV mix, one WAV per track (stems) or a MIDI file, and share beats as a short code, link or file.
- Run inside your music software (DAW) as a VST3 or CLAP plugin.

How to use this manual: sections 2 to 8 explain each part of the app. Section 9 has short step-by-step how-tos, such as switching between dark and light mode. Section 10 lists keyboard shortcuts and fixes for common problems. The glossary explains the words used, and the index at the end points you to the right section.

Tip: rest the mouse on almost any button or slider in the app and a short note pops up saying what it does.

## 2. Getting started

### Installing

Download `Flint-Setup-0.1.8-x64-unsigned.exe` from the [releases page](https://github.com/theappreview1277-blip/ba-da-boom/releases/latest) and double-click it. It installs for your Windows user only and needs no administrator rights. The app goes in `%LOCALAPPDATA%\Programs\Flint` (a copy updated from Ba-da-boom stays in `%LOCALAPPDATA%\Programs\Ba-da-boom`), and the VST3 and CLAP plugins go where your music software looks for them. Start Flint from the Start menu. The installer also lets Windows open .badaboom projects, .bdbeat beat files and badaboom:// beat links in the app.

The installer is not code-signed yet, so Windows may show "Windows protected your PC". Click **More info**, then **Run anyway**. This only happens the first time.

Once installed, the app keeps itself up to date (see section 7).

To uninstall, open Windows **Settings → Apps → Installed apps → Flint**. This removes the app, both plugins and the beat link handler. Your settings and projects are kept.

### Where your things are kept

| What | Where |
| --- | --- |
| Projects | Folders you choose with Save. Each holds the project and its sounds, so it can be copied or sent |
| Settings, layout and look | `%APPDATA%\Ba-da-boom` (the folder keeps the app's first name) |
| Imported sounds (shared with the plugin) | `%APPDATA%\Ba-da-boom\sample-pool` |
| Error log | `%APPDATA%\Ba-da-boom` (open it with **About → Show error log**) |

### First launch

A short splash screen shows while the app loads. Then the Welcome screen gives four ways in:

- **Browse the Beat library** opens the library of named beats under the grid.
- **Start with this beat** closes the Welcome screen and keeps the beat on screen.
- **Open a project…** opens a beat you saved before.
- **Start from a template…** opens the template picker (see section 7).

You can bring the Welcome screen back any time from **About → Welcome screen**.

### The main screen

| Area | Where | What it is for |
| --- | --- | --- |
| Top bar | Across the top | New (from a template), Open, Save, Save as, Export, Share; Undo and Redo; Play, tempo (BPM), Tap, Swing, Click (metronome) and Master level; Settings (gear) and About |
| Pattern bar | Above the grid | Your patterns, each with a small picture of its beat. Copy, Paste, Duplicate, Rename, Clear and Remove sit here |
| Song bar | Next to the patterns | The order the patterns play in when Song mode is on |
| Grid | Middle | One row per track (drum sound), one square per step. Lit squares play |
| Step lane | Under the grid | Draw each step's Loudness, Chance, Timing, Pitch or Filter |
| Tools | Under the step lane | Tabs: Beat library, Beat intelligence, Whole track, Generate, Pads, Mixer, Code. **Hide** folds them away |
| Sounds (sample list) | Left side | Kits and sound files to put on tracks. **Hide** folds it to a narrow Sounds strip |
| Sound panel | Right side | Shapes the selected track's sound: pitch, envelope, filter, effects |
| Status bar | Along the bottom | Where the project is saved, warnings, and **? Keyboard shortcuts** |

Drag the edges of the side panels to make them wider or narrower. Double-click an edge to put it back.

The CLIP light in the top bar turns on if the mix gets too loud; click it to reset. LIM shows when the built-in safety limiter is turning the sound down.

## 3. Making beats

### The step grid

Each row of the grid is a track, usually one drum sound. Each square is a step; a bar has 16 steps. Lit steps play.

- **Click** a square to turn it on or off. **Click and drag** to paint several; start on a lit square to erase instead.
- **Shift+click** selects a step without changing it.
- The arrow keys move around the grid and **Enter** turns the selected step on or off.
- Each track can have its own length, from 1 to 64 steps (the number at the end of its row). Different lengths make the tracks drift against each other, which is called a polymeter. **set all…** in the pattern bar gives every track the same length.
- Long patterns are shown a page of bars at a time. The page turns with the playhead while **Follow** is on.
- **M** and **S**, or the buttons on each row, mute or solo the selected track.

### Shaping each step

The step lane under the grid draws one value per step. Pick what it shows:

- **Loudness**: how hard each step hits (velocity).
- **Chance**: how likely each step is to play. The dice are seeded, so the same project always plays the same way.
- **Timing**: push a step a little early (down) or late (up).
- **Pitch**: tune a step up (above the middle line) or down (below it), in whole semitones, up to two octaves each way. It adds to the track's own **Pitch**, so a tom can play a little tune, or one snare in a bar can sit higher.
- **Filter**: make a step darker. Lower bars close the step's low-pass filter more; a full-height bar leaves the sound as it is. A step's filter never opens a track that is already filtered.

Only steps that are on have a bar. Drag across the lane to draw many steps at once; one drag is one undo. Rest the mouse on a bar to see its value, such as "+5 semitones" or "low-pass 890 Hz". The lane you used last is shown again next time.

In the sound panel's **Step** area, **Ratchet** plays the selected step several times in quick succession, **Step pitch** and **Step filter** set the same values as the lanes for the selected step, and **Locked (or L)** protects the step from the generators.

Pitch and filter play the same in the app, in WAV and stem exports, and in the plugin. A MIDI export has the drum notes only, so it leaves them out.

### Patterns

A pattern is one loop of the beat. A project can hold many.

- Click **+** (Add pattern) in the pattern bar to make a new one. Each pattern shows a small picture of its beat.
- Number keys **1 to 8** jump to a pattern. While playing, the change waits for the next bar so it stays in time.
- **Copy**, **Paste**, **Duplicate (Ctrl+D)**, **Rename (F2 or double-click)**, **Clear (Shift+Delete)** and **Remove (Ctrl+Delete)** work on the current pattern.
- Drag pattern tabs, or press **Alt+Left/Right**, to reorder them.

### Song mode

The song bar strings patterns together into an arrangement.

1. Choose a pattern, then click **the + button on the song bar (it shows the pattern's name)** to add it to the end of the song. Set how many bars each entry plays.
2. Drag entries to reorder them, or click the cross to remove one.
3. Turn on **Song** (or press **G**) and press **Space**. The song plays from the start; **Pattern** mode loops just the current pattern. Tick Loop to play the song round again when it ends.

### Whole track (track beat intelligence)

The **Whole track** tab writes the drums for a complete track for you and puts it in the song, ready to play and export. It has three steps:

1. **Groove**: choose what to start from: **A style** (pick the Music and Style, and how busy with Complexity), **A named beat** from the library, or **This pattern** (your current pattern becomes the verse). Tick **Use its tempo** to take the groove's speed.
2. **Sections**: choose a **Form**, or leave it on **Auto** to pick one that suits the music. Choose a **Length** (Short, Normal or Long) and how many **Fills** (every 8 bars and at changes, only where sections change, or none). You can change, add, reorder or remove sections; **Reset** goes back to the form's plan. The total bars and running time show underneath.
3. **Track**: click **Build whole track**, then **▶ Play track**.

| Form | Shape |
| --- | --- |
| Song (verse / chorus) | Intro, two verses and choruses, a break, a long last chorus, outro |
| Club (build and drop) | Long intro, groove, build, drop, breakdown, build, drop, long outro |
| Drum & bass (two drops) | Intro, build, long first drop, breakdown, second build and drop, outro |
| Hip-hop (verse / hook) | 16-bar verses and 8-bar hooks, with a bridge before the last hook |
| Short track | About a minute: intro, verse, chorus, break, chorus, outro |

After building, a coloured timeline shows each section; click one to see its pattern. **New take of** gives fresh beats for every section of one kind (for example every chorus), keeping the rest and your own edits. Building again replaces the earlier built track but keeps your own patterns. **Ctrl+Z** undoes a build. The same **Seed** and settings always give the same track.

## 4. Sounds

### Kits

The **Kit** menu at the top of the Sounds list puts a whole kit on the tracks at once:

- **Factory kit**: drum sounds made for Flint.
- **Recorded drums**: the Acoustic Kit, recorded from real drums.
- **Strudel drum machines**: 71 classic machine kits such as the TR-808, TR-909, LinnDrum and MPC60. They come with the installer.

### The Sounds list (samples)

- **Click** a sound to hear it. **Double-click** it, or drag it onto a track, to use it on that track.
- Type in **Filter samples** to find a sound by name.
- Click **☆** to add a sound to **Favourites**.
- **Add folder…** adds a folder of your own sounds. It is remembered next time. **Refresh** looks for new or removed files.
- Drop sound files on the list, or on a track, to bring them in. WAV, AIFF, MP3, FLAC and OGG all work.
- **Hide** folds the list into a narrow Sounds strip; click **Sounds** to open it again.

If a project uses a sound file that has moved, its track shows as missing. Drop the file on that track, or pick another sample, to fix it.

### The sound panel

The panel on the right shapes the selected track. Click **▶** (or press **A**) to hear the track with its current settings.

| Group | Controls | What they do |
| --- | --- | --- |
| Sound source | Sample or Synth | Play a sound file, or one of the built-in synths: sine, triangle, square, sawtooth, supersaw, pulse, white, pink or brown noise, crackle and a synth kick. Synths have a **Note** |
| Sample | Pitch, Start, End, Reverse | Tune the sound, trim where it starts and ends, or play it backwards. A picture of the sound wave shows here |
| Envelope | Attack, Decay, Sustain, Release | How the sound fades in and out |
| Choke | Choke group | Tracks in the same group cut each other off, like an open and closed hi-hat |
| Filter | Low-pass (12 dB, 24 dB or Ladder), Resonance, Filter env, Env decay, High-pass, HP resonance, Band-pass, Band Q | Darken, thin out or sweep the tone |
| Character | Vowel, Drive, Shape, Bit crush, Downsample | Make it talk, add grit or go lo-fi |
| Movement | Tremolo, Trem depth, Phaser, Phaser depth | Make the sound wobble or swirl |

### The Mixer

The **Mixer** tab shows every track side by side, with its level, **Pan** (left or right), **Rev** (reverb send), **Dly** (delay send), mute, solo and a level meter. The overall volume is **Master** in the top bar.

At the right end of the Mixer is the **Master** strip: three effects on the whole mix, in this order.

- **Pump**: pick a **Key** track (usually the kick). Each time it plays, the rest of the mix is pushed down and then comes back up, for a pumping, breathing groove (often called sidechain). **Depth** is how far the rest goes down, **Release** how long it takes to come back. The key track itself is not pushed down. **Off** turns the pump off.
- **EQ**: the tone of the whole mix. **Low** is the bass (below 120 Hz), **Mid** the middle (around 1 kHz) and **High** the treble (above 8 kHz). Each goes from -12 to +12 dB; 0 dB leaves it as it is.
- **Compressor**: evens out the loudness. Anything louder than **Thresh** (threshold) is turned down, by the **Ratio**: at 4:1, 4 dB over becomes 1 dB over. **Attack** is how fast it turns down, **Release** how fast it lets go, and **Makeup** turns the whole mix back up afterwards. **Thresh** at 0 dB shows **Off**. The **Reduction** meter shows how much it is turning the mix down as the beat plays.

All three are saved with the project, play in exports and in the plugin, and can be undone. A new project starts with them all off, so it sounds exactly as before. Double-click a knob to put it back to its starting value.

## 5. Beat tools

The tabs under the grid write and change beats for you. Everything they do can be undone with **Ctrl+Z**, and locked steps are always left alone.

### Beat library

Nearly 100 named beats, such as the Amen break, Funky Drummer, Soul Pride, house, trap, jazz and the Pocket Operations collection. Each has several variants. They are rhythms written for the grid and played with your own kit; no recordings are included.

1. Type in **Find** (for example "amen" or "trap"), or pick a **Kind** and a **Beat**.
2. Pick a **Variant**. The picture shows the beat before you load it.
3. Click **Load beat**. Tracks the beat does not use are cleared.

The **◀** and **▶** buttons step through the variants, writing each into the pattern as you go. Tick **Use its tempo and swing** to take the beat's own speed and feel. **Add all … as patterns** adds every variant as its own pattern, ready to arrange in the song.

### Beat intelligence

This tab knows drum patterns for 16 kinds of music, from drum & bass (two-step, double kick, halftime) to house, techno, hip-hop, trap and drill, R&B, pop and disco, funk, rock and metal, reggae and dancehall, African, Latin, jazz and blues, UK garage and dubstep, and breakbeat.

- **Style generator**: pick the **Music** and **Pattern**, set **Complexity** (how many extra hits, ghost notes and rolls), then click **New beat**. **Complete my beat** fills only the tracks you have left empty, so your own parts stay.
- **Sounds like**: write a kick, snare or hi-hat and the app says which style your beat resembles. Click **Use** to pick that style.
- **Fill**: choose **Auto**, **Snare roll**, **Tom run**, **Kick & snare build** or **Drop out**, how long it is (1 beat, 2 beats or 1 bar) and its **Intensity**. **Fill this pattern** writes the fill into the end of the current pattern. **Add fill pattern** adds a copy with the fill right after it; while playing, it is queued for the next bar.
- **Humanise**: gives the beat a human feel. Choose **All tracks** or one track, a **Feel** (**Natural**, **Laid back**, **Pushed** or **Tight**), and how much **Timing** and **Velocity** drift. Then click **Humanise**.

### Generate

- **Euclidean**: spreads a number of **Hits** as evenly as possible over a number of **Steps**, with **Rotate** to shift them. **Apply to track** writes it into the selected track.
- **Randomise**: re-rolls steps on **This track** or **All tracks**. **Strength** sets how many steps change and **Density** how many end up on. **Apply** uses the current seed; the next button tries the next seed.
- **Variation**: **Make variation** adds a new pattern that is a variation of the current one. You can keep its accents, its beat skeleton (hits on the beat) or its density.

The **Seed** number on these tools means the same settings always give the same result, so you can go back to one you liked.

### Code (Strudel)

The **Code** tab shows your beat as code in Strudel, the live-coding language Flint's sound engine comes from, and plays code you write.

- **From the beat** writes the current pattern as code, one line per track, such as `$: s("kick ~ ~ ~ kick ~ ~ ~")`. Muted tracks are written as comments.
- **Play code** (or **Ctrl+Enter** in the code box) plays the code instead of the grid. If something is already playing, the code takes over at the next bar, so it stays in time. Press **Play code** again after a change to hear it. **Stop** (or Space outside the code box) stops it, and the next Play plays the grid again.
- **Copy to grid** writes what the code plays onto the current pattern: each hit goes to the track with that sound, on the step it falls in. Tracks the code doesn't play are emptied (muted tracks keep their steps). **Ctrl+Z** undoes it.
- If the code has a mistake, a red line under the box says which line and what is wrong, and nothing plays.

Sound names are your tracks' names in lower case with `_` for spaces (`kick`, `closed_hat` …), the usual short names (`bd`, `sd`, `hh`, `oh`, `cp` …) and `track1` to `track16`. The list under the box shows them. Synths are `sine`, `square`, `sawtooth`, `triangle` and `supersaw`, with `note(...)`. Double quotes hold mini-notation, such as `"bd*2 [~ sd]"`; single quotes hold plain text. The tempo is the project's BPM.

The code is saved with the project. For safety it is read by Flint's own Strudel reader and never run as a program, so a shared project can't do anything to your computer. That means Strudel's pattern functions and methods work, but not general JavaScript. The Code tab is in the app only, not in the plugin, and exports play the grid, not the code.

## 6. Playing live

### Pads

The **Pads** tab has one pad per track. Click a pad to play it.

- Tick **Keys play pads** to play them from the computer keyboard: **Z X C V B N M ,** for the first row and **A S D F G H J K** for the second. While this is on, those keys play drums instead of their usual shortcuts.
- **Set keys and notes** lets you choose your own: click a pad, then press a key or hit a pad on your MIDI controller. **Backspace** gives a pad no key, **Esc** finishes. **Back to the usual layout** undoes your choices.
- **Record** (or **R**) records what you play into the pattern while it plays. With **Snap to steps** ticked, hits land exactly on the nearest step; untick it to keep how early or late you played.

### MIDI controllers

Plug in a MIDI keyboard or pad controller and it plays the pads. In **Settings**, under **MIDI controller**, choose **Every connected input**, one input, or **Off** (which frees the controller for other programs). Choose how notes map to pads: the General MIDI drum layout (36 kick, 38 snare, 42 hi-hat and so on), or pads in order from C1.

### MIDI clock (sync)

MIDI clock keeps Flint in time with a DAW, a drum machine or a sequencer. In **Settings**, under **MIDI clock**:

- **Follow clock from**: pick the MIDI input the clock comes in on. Flint then plays at that clock's tempo (shown as **Clock 128.0** next to the BPM), starts when it gets Start and stops when it gets Stop, and keeps its bar lines on the clock's, easing its speed by a few percent to catch up. The project's own BPM isn't changed, and it comes back when the clock goes quiet for two seconds.
- **Send clock to**: pick a MIDI output. While Flint plays, it sends Start, 24 clock pulses a beat (timed to when you hear the sound) and Stop, so other gear can follow it.

To connect to a DAW on the same computer, you need a virtual MIDI cable such as the free loopMIDI: the DAW sends its clock into the cable, and Flint follows it from the other end. Continue starts from the top of the pattern. In the plugin there is no MIDI clock setting, because the plugin always follows its DAW.

### Performance view

Press **P** (or the performance button in the top bar) for a big, simple screen made for playing live: large pattern pads that switch at the next bar, a mute and solo for each track, Play and Stop, and Pattern or Song mode. Press **P** again to go back.

### Tempo on the fly

Click **Tap** (or press **T**) in time with the music and the tempo follows. You can also type a tempo from 20 to 300 BPM, or use the arrow keys or mouse wheel on it (hold Shift for steps of 10).

## 7. Saving, exporting, sharing and updates

### Saving and opening

- **Save (Ctrl+S)** saves the project as a `.badaboom` file. **Save as (Ctrl+Shift+S)** saves a copy under a new name. Each project is a folder with the same name: it holds the .badaboom file and a samples folder with copies of the sounds you imported. Copy the whole folder and the project opens on another computer too.
- **Open (Ctrl+O)** opens a project. You can also double-click a `.badaboom` file in File Explorer, even while the app is open.
- The status bar shows where the project is saved and says "unsaved changes" when there is something to save. If you close or open something else first, the app asks whether to save.
- The app autosaves in the background. If it ever closes unexpectedly, it offers to **Recover** your latest work next time it starts.

### Exporting

Click **Export WAV** in the top bar (or press **Ctrl+E**) and choose a format:

| Format | What you get |
| --- | --- |
| WAV mix | One stereo audio file of the whole beat, 24-bit, 44.1 kHz |
| Stems (one WAV per track) | One file per audible track, all the same length so they line up in a DAW. Mute and solo are respected. Stems are taken before the Master strip (pump, EQ and compressor), so you can mix them yourself |
| MIDI | A MIDI file with the drum notes on channel 10, using General MIDI drum notes (without step pitch and filter) |

If the project has a song, choose whether to export the current **Pattern** (and how many bars) or the whole **Song**, played once. Effect tails such as reverb ring out at the end. The metronome is never included. The same project always exports exactly the same sound.

### Updates

Shortly after it starts, the app checks for a newer version. If there is one, a note appears in the corner of the window: click **Download**, then **Restart now** to install it (or **Later**, and it installs when the app next closes). To check yourself, open **About** and click **Check for updates**.

### Templates

**New** in the top bar opens the template picker, so every new project starts from something:

- **Starter beat**: the simple beat a new project always started with.
- **Empty**: nothing switched on, with the factory kit on all 16 tracks.
- **17 beat templates**: each puts four variations of a beat on patterns A to D, at its own tempo, with the factory kit. A small picture shows each beat.

**My templates** holds your own. To make one, set up a project you like, type a name under **Save this project as a template** and click **Save template**. It keeps the project's sounds, patterns, song and mixer settings. **Remove** deletes a template you no longer want.

### Sharing a beat

Click **Share** in the top bar. You can send a beat three ways:

- **Copy code**: a short piece of text starting with BDB1-. Paste it into any message.
- **Copy link**: a badaboom:// link. Clicking it opens the beat in Flint straight away.
- **Save as beat file…**: a small .bdbeat file to attach or send.

To open a beat someone sent you, paste the code or link into **Open a beat someone sent you** in the Share window and click **Open beat**. You can also click the link, or double-click the .bdbeat file (or open it with **Ctrl+O**).

Kit and factory sounds travel by name, and a missing drum machine kit downloads by itself. Sounds you imported can't go in a code: the Share window names those tracks, and they play the factory sound instead. To send your own samples too, save the project and send its whole folder.

## 8. The VST3 and CLAP plugin

Flint also runs inside music software (a DAW) such as REAPER, FL Studio, Ableton Live, Cubase or Bitwig, as a VST3 or CLAP instrument. The plugin shows the same screen as the app and plays your beat in time with the DAW. It has been tested in REAPER.

### Setting it up

The app's installer copies the plugins for you, into your own plugin folders (`%LOCALAPPDATA%\Programs\Common\VST3` and `%LOCALAPPDATA%\Programs\Common\CLAP`). In your DAW:

1. Close and reopen the DAW, or rescan plugins. Most DAWs already look in those two folders. In REAPER, if it is missing: Options → Preferences → Plug-ins → VST, add the folders, then Re-scan.
2. Add **Flint** to an instrument track. In REAPER it shows as VST3i: Flint or CLAPi: Flint. With nothing loaded it plays the starter beat.
3. Open the plugin's window to see the Flint screen, then make or load a beat as usual.

### How it behaves

- **Timing**: the plugin follows the DAW's tempo and play position. Patterns line up with bar 1, and a pattern you pick while playing takes over at the next bar. When the DAW is stopped, Play on the plugin's screen previews the beat at the project's tempo.
- **Saving**: your beat is saved inside the DAW project, so there is nothing extra to save.
- **Outputs**: a stereo mix plus 16 separate stereo outputs (34 channels in all), one per track, for mixing each drum on its own channel in the DAW. The Master strip (pump, EQ and compressor) works on the stereo mix; the separate outputs are taken before it.
- **MIDI**: notes sent into the plugin play the pads. The plugin also sends the beat out as MIDI notes (one note per pad, channel 10) so you can drive other instruments.
- **DAW controls**: master volume, play the song, pattern, send MIDI, and a mute and volume for each track can be automated in the DAW.
- **Sounds**: kits, synths, effects, delay and reverb play as in the app. Sounds you imported in the app play in the plugin too. The plugin keeps its own list of sample folders. New and Share work in the plugin too: a template becomes the DAW project's beat, and Share makes a code or a .bdbeat file. There is no Copy link in the plugin, because a badaboom:// link opens the app, not the plugin.

## 9. How-tos

Short recipes for everyday jobs. Anything you do can be undone with **Ctrl+Z**.

### 9.1 Switch between dark and light mode

1. Click the **gear** button (Settings) at the right of the top bar.
2. Under **Look**, open the **Theme** menu and pick **Dark**, **Light** or **Same as Windows**.
3. Click **Close**.

The look changes straight away and is remembered next time, including on the start-up screen. **Same as Windows** follows your Windows setting (Settings → Personalisation → Colours → Choose your mode) and switches by itself when Windows does.

### 9.2 Load a classic beat and play it

1. Click the **Beat library** tab under the grid.
2. Type a name in **Find**, such as "amen", and pick a **Beat** and **Variant**.
3. Click **Load beat**, then press **Space** to play. Press **Space** again to stop.

### 9.3 Make a beat from scratch

1. Click **+** in the pattern bar for an empty pattern.
2. Click squares on the kick, snare and hi-hat rows, or click and drag to paint.
3. Press **Space** to hear it. Use the **Loudness** lane under the grid to make some hits softer.

### 9.4 Build a whole track with intro, breaks and outro

1. Click the **Whole track** tab.
2. Under **Groove**, choose **A style** and pick the Music and Style (or start from a named beat or your own pattern).
3. Under **Sections**, leave **Form** on **Auto**, or pick one such as **Drum & bass (two drops)**.
4. Click **Build whole track**, then **▶ Play track**.
5. Don't like the choruses? Click the chorus button under **New take of** for fresh ones.

### 9.5 Add a drum fill

1. Click the **Beat intelligence** tab.
2. Under **Fill**, pick a fill type (or **Auto**) and a length.
3. Click **Fill this pattern**, or **Add fill pattern** to keep the original and add a version with the fill after it.

### 9.6 Change the drum kit

1. Open the **Kit** menu at the top of the Sounds list on the left. If the list is hidden, click **Sounds** first.
2. Pick a kit, such as a TR-808 from **Strudel drum machines**. Every track gets the matching sound.

### 9.7 Use your own sounds

1. Drag sound files (WAV, AIFF, MP3, FLAC or OGG) from File Explorer onto a track to use them there, or onto the Sounds list to keep them handy.
2. For a whole folder, click **Add folder…** in the Sounds list. It stays in the list next time.

### 9.8 Make a beat feel more human

1. Click the **Beat intelligence** tab.
2. Under **Humanise**, pick a **Feel**, such as **Laid back**.
3. Click **Humanise**. Try a little more **Timing** for a looser feel.

### 9.9 Change the speed and swing

In the top bar, click the **BPM** number and type a new tempo, then press **Enter**. Or click **Tap** in time with the music. Drag **Swing** to the right for a shuffled, bouncy feel: 50% is straight, 75% is the most swing.

### 9.10 Put patterns in order as a song

1. Choose a pattern and click the **+** button on the song bar to add it. Repeat for each part.
2. Click **Song** (or press **G**), then press **Space**.

### 9.11 Export your beat as an audio file

1. Press **Ctrl+E** (or click **Export WAV**).
2. Choose **WAV mix**, and **Song** if you want the whole arrangement.
3. Click **Export** and choose where to save it.

### 9.12 Export each drum separately for a DAW

As 9.11, but choose **Stems (one WAV per track)**. For the notes only, choose **MIDI**.

### 9.13 Use Flint in your DAW

1. Install the app (the plugins come with it).
2. In your DAW, add **Flint** (VST3 or CLAP) to an instrument track, then open its window.
3. Load or make a beat and press play in the DAW. See section 8 for more.

### 9.14 Record a beat by playing it live

1. Click the **Pads** tab and tick **Keys play pads** (or plug in a MIDI controller).
2. Press **Space** to play, then click **Record** (or press **R**).
3. Play along on the keys or pads. Click **Record** again to stop recording.

### 9.15 Choose which speakers or headphones to use

1. Click the **gear** (Settings) button.
2. Under **Sound output**, pick your sound card, or **System default**.

### 9.16 Get more room for the grid

Click **Hide** on the tools under the grid, or on the Sounds list. Drag the edges of the side panels to resize them; double-click an edge to put it back.

### 9.17 Get work back after a crash

Start the app again. When it asks **Recover unsaved work?**, click **Recover**.

### 9.18 Update the app

When the update note appears in the corner, click **Download**, then **Restart now**. Or open **About** and click **Check for updates**.

### 9.19 Start a new project from a template

1. Click **New** in the top bar.
2. Pick **Starter beat**, **Empty**, one of the beat templates, or one of **My templates**.
3. Press **Space** to hear it. Patterns A to D hold four variations of a beat template.

### 9.20 Save your own template

1. Set up a project the way you like to start: kit, sounds, mixer, patterns.
2. Click **New**, type a name under **Save this project as a template** and click **Save template**.
3. Next time, it is under **My templates** in the **New** window.

### 9.21 Share a beat with someone

1. Click **Share** in the top bar.
2. Click **Copy code** or **Copy link** and paste it into a message, or click **Save as beat file…** and send the file.

### 9.22 Open a beat someone sent you

Click the badaboom:// link, or double-click the .bdbeat file. For a code, click **Share**, paste it into **Open a beat someone sent you**, then click **Open beat**.

### 9.23 Tune or darken single steps

1. Click a track's name, on the left of its row, to select it. Its lit steps show as bars in the step lane under the grid.
2. Click **Pitch** above the lane, then drag up or down over the steps: above the middle line is higher, below is lower. Try a tom on four steps going up for a little melody.
3. Click **Filter** above the lane, then drag some steps lower to make them darker, such as every other hi-hat.
4. To put a step back, drag its Pitch bar to the middle line or its Filter bar to the top, or press **Ctrl+Z**.

### 9.24 Make the beat pump

1. Open the **Mixer** tab and scroll to the **Master** strip at the right.
2. Under **Pump**, set **Key** to the kick track, such as **1 Kick**.
3. Press **Space** to play. Turn **Depth** up for a stronger pump, and **Release** up for a slower, longer swell, or down for a tighter one. Pads, hats and synths pump the most.
4. To stop it, set **Key** back to **Off**.

### 9.25 Make the mix louder and punchier

1. Open the **Mixer** tab and find the **Compressor** on the **Master** strip.
2. Turn **Thresh** down to about -18 dB while the beat plays. The **Reduction** meter shows how much the loud parts are being turned down.
3. Turn **Makeup** up a few dB to bring the whole mix back up. If the **CLIP** light comes on, turn **Makeup** or **Master** down a little.
4. For more weight or sparkle, nudge **Low** or **High** under **EQ** up by 2 to 4 dB.

### 9.26 Play your beat as code

1. Open the **Code** tab and click **From the beat**. Each track becomes one line of code.
2. Press **Play code** (or **Ctrl+Enter**) to hear it.
3. Change something, such as `s("kick ~ ~ ~ kick ~ ~ ~")` to `s("kick*4").fast(2)`, or add `.rev()` to play a line backwards, then press **Ctrl+Enter** again. The change comes in at the next bar.
4. To keep what you hear as steps, click **Copy to grid**. **Ctrl+Z** undoes it.

### 9.27 Sync Flint with your DAW

1. Install a virtual MIDI cable such as loopMIDI and add a port.
2. In your DAW, turn on sending MIDI clock to that port.
3. In Flint, open **Settings** and, under **MIDI clock**, set **Follow clock from** to the port. Settings says when the clock is coming in, and the top bar shows its tempo.
4. Press Play in the DAW: Flint starts with it, keeps its tempo and stops with it.

To have other gear follow Flint instead, set **Send clock to** to its MIDI output and press Play here.

## 10. Keyboard shortcuts and troubleshooting

### Keyboard shortcuts

Click **? Keyboard shortcuts** in the bottom-right corner, or press **?** or **F1**, to see this list in the app.

| Key | What it does |
| --- | --- |
| Space | Play / stop |
| T | Tap tempo |
| K | Metronome on / off |
| G | Song mode on / off |
| P | Performance view on / off |
| R | Record what you play on the pads |
| 1 to 8 | Go to pattern 1 to 8 (while playing, at the next bar) |
| Arrow keys | Move around the grid (with Ctrl: 4 steps at a time) |
| Enter | Turn the selected step on or off |
| Shift+click | Select a step without changing it |
| L | Lock the selected step |
| M / S | Mute / solo the selected track |
| A | Hear the selected track |
| Ctrl+Z / Ctrl+Y | Undo / redo |
| Ctrl+C / Ctrl+V | Copy / paste the selected track's steps |
| Ctrl+Shift+C / Ctrl+Shift+V | Copy / paste the whole pattern |
| Delete | Clear the selected track in this pattern |
| Shift+Delete | Clear the whole pattern |
| Ctrl+D | Duplicate the pattern |
| F2 | Rename the pattern (or double-click it) |
| Ctrl+Delete | Remove the pattern |
| Alt+Left / Alt+Right | Move the pattern earlier / later |
| Ctrl+S / Ctrl+Shift+S | Save / save as |
| Ctrl+O | Open a project or a .bdbeat file |
| Ctrl+E | Export WAV, stems or MIDI |
| Ctrl+Enter (in the code box) | Play the code |

While **Keys play pads** is on, the pad letters play drums instead of their shortcuts.

### Troubleshooting

| Problem | What to do |
| --- | --- |
| Windows says "Windows protected your PC" when installing | Click **More info**, then **Run anyway**. The installer is safe but not code-signed yet |
| No sound | Check **Master** in the top bar, and that no track is muted or soloed. In **Settings**, set **Sound output** to your speakers or **System default** |
| Flint doesn't follow the DAW's clock | In the DAW, turn on sending MIDI clock to the virtual cable's port, and in **Settings** pick that port under **Follow clock from**. Settings says when a clock is coming in |
| The code doesn't play | Read the red line under the code box: it names the line with the mistake. A sound name the tracks don't know plays nothing; the list under the box shows the names you can use |
| The sound card was unplugged | The app waits for it. Click the button to stop waiting and use the system default |
| A track shows as missing | The sound file moved. Drop the file on the track, or pick another sound from the list |
| The CLIP light is on | The mix is too loud. Lower **Master** or some track levels in the Mixer, then click CLIP to reset it |
| My MIDI controller does nothing | In **Settings**, set **MIDI controller** to **Every connected input**. If another program is using it, close that program |
| Another program can't use my MIDI controller | In **Settings**, set **MIDI controller** to **Off** |
| Letter keys play drums instead of shortcuts | Untick **Keys play pads** on the Pads tab |
| The grid is too small | Click **Hide** on the tools or Sounds list, or press **P** for the performance view |
| The app closed unexpectedly | Start it again and click **Recover** |
| The plugin is not in my DAW | Check the plugin files are in `%LOCALAPPDATA%\Programs\Common\VST3` and `\CLAP`, and that those folders are in the DAW's plugin paths, then rescan. Close the DAW before reinstalling the app |
| A shared beat plays different sounds | Sounds the sender imported can't travel in a code, so those tracks play the factory sound. Ask them to send the saved project folder instead |
| A badaboom:// link doesn't open the app | Install the app (0.1.4 or later), which registers the link with Windows |
| A project or beat says it is from a newer version | It was made with a newer Flint, for example one that uses step pitch or filter (0.1.5), the Master strip (0.1.6) or code (0.1.7). Update the app, then open it again |
| Something else went wrong | Open **About → Show error log** and send the log to the developer |

## 11. Glossary

| Word | Meaning |
| --- | --- |
| Attack | How quickly a sound fades in at the start |
| Audition | Hear a sound on its own before using it |
| Band-pass | A filter that keeps only a middle band of the tone |
| Bar | One count of four beats; 16 steps in Flint |
| Beat code | A short piece of text starting with BDB1- that holds a whole beat, for sharing |
| Beat file (.bdbeat) | A small file holding a beat code. Double-click it to open the beat |
| Beat link | A badaboom:// link holding a beat code. Clicking it opens the beat in the app |
| Bit crush | An effect that makes the sound rougher and more digital |
| BPM | Beats per minute: the speed (tempo) of the beat |
| Break | A section where the beat thins out or drops away, before it comes back. Also a famous drum loop, such as the Amen break |
| Build | A section that gets busier and louder, leading into a drop or chorus |
| Choke group | Tracks that cut each other off, like an open hi-hat silenced by a closed one |
| CLAP | A modern plugin format for music software, alongside VST3 |
| Clip | When the sound is too loud and distorts. The CLIP light warns you |
| Compressor | An effect that evens out loudness by turning down whatever goes over the threshold. On the Master strip in the Mixer |
| DAW | Digital audio workstation: music software such as REAPER, FL Studio or Ableton Live |
| dBFS | Decibels relative to full scale. 0 dBFS is the loudest a digital sound can be |
| Decay | How quickly a sound falls from its peak |
| Delay | An echo effect. Dly in the Mixer is how much of a track goes to it |
| Downsample | An effect that lowers the sample rate for a gritty, lo-fi sound |
| Drop | The big, full section of a dance or drum & bass track |
| EQ (equaliser) | Turns parts of the tone up or down: bass, middle or treble. On the Master strip in the Mixer |
| Euclidean rhythm | Hits spread as evenly as possible over a number of steps; many world rhythms work this way |
| Feel | The style of human timing: natural, laid back (late), pushed (early) or tight |
| Fill | A short burst of extra drums, often at the end of a phrase, leading into the next part |
| Follow | Turns the grid's pages with the playhead while playing |
| Form | The plan of sections in a whole track, such as Song or Club |
| Gain reduction | How much the compressor is turning the sound down at a moment, in dB. The Reduction meter on the Master strip |
| General MIDI drums | The standard note numbers for drums on MIDI channel 10, such as 36 kick, 38 snare, 42 closed hi-hat |
| Ghost note | A very soft hit that adds groove without standing out |
| High-pass | A filter that removes the low, bassy part of a sound |
| Humanise | Small changes to timing and loudness so a beat sounds played by a person |
| Key track | The track that drives the pump. Usually the kick |
| Kit | A set of drum sounds that go together, such as a TR-808 |
| Lane | One track's row of steps in a pattern |
| Limiter (LIM) | A safety stage that turns the sound down before it can clip |
| Live coding | Making music by writing and changing code while it plays. The Code tab does this with Strudel |
| Locked step | A step the generators won't change |
| Low-pass | A filter that removes the high, bright part of a sound |
| Makeup gain | Gain added after the compressor, to bring the quieter, compressed mix back up |
| Master | The overall volume of everything |
| Metronome (Click) | A ticking click that keeps time. It is never exported |
| Microtiming | Moving a step slightly early or late (the Timing lane) |
| MIDI | A way for music gear and software to send notes to each other |
| MIDI clock | 24 pulses a beat sent over MIDI, with Start and Stop, so music programs and gear keep the same tempo and start together |
| Mini-notation | Strudel's short way to write rhythms in quotes: "bd sd" plays two sounds in a bar, ~ is a rest, * repeats, [ ] squeezes into one step |
| Mute / Solo | Silence a track / hear only that track |
| Pan | Where a sound sits between the left and right speakers |
| Pattern | One loop of a beat, named A, B, C and so on. A project can have many |
| Performance view | A screen with big pattern pads and track mutes for playing live |
| Plugin | A version of the app that runs inside a DAW |
| Polymeter | Tracks of different lengths looping against each other |
| Probability (Chance) | How likely a step is to play each time round |
| Pump (sidechain) | The rest of the mix dips each time the key track plays, then swells back. Popular in house and EDM |
| Ratchet | A step played several times in quick succession, like a roll |
| Ratio | How hard a compressor turns down: at 4:1, a sound 4 dB over the threshold comes out 1 dB over |
| Release | How long a sound rings on after the step ends |
| Resonance | A boost at the filter's edge that gives a whistling, squelchy tone |
| Reverb | An effect that adds the sound of a room or hall. Rev in the Mixer |
| Sample | A recorded sound file, such as a single snare hit |
| Section | One part of a whole track: intro, verse, chorus, build, break or outro |
| Seed | A number that makes the generators repeatable: same seed, same result |
| Semitone | The smallest step between notes; 12 semitones make an octave |
| Song | Patterns placed in order to play through, like an arrangement |
| Stem | An audio file of just one track, for mixing in a DAW |
| Step | One square of the grid; a sixteenth of a bar |
| Step filter | A low-pass filter on one step only, to make that hit darker (the Filter lane) |
| Step pitch | Tuning one step up or down in semitones, on top of the track's pitch (the Pitch lane) |
| Strudel | The open-source pattern engine Flint uses for timing and sounds |
| Sustain | The level a sound holds after its decay |
| Swing | Delaying every other step slightly for a bouncy, shuffled feel. 50% is straight |
| Synth | A sound made electronically rather than recorded |
| Take | One version of a section. New take gives fresh beats for it |
| Template | A starting point for a new project, built in or saved by you |
| Tempo | The speed of the music, in BPM |
| Theme | The app's colours: dark, light or the same as Windows |
| Threshold | The level a compressor starts working at. Below it, the sound is left alone |
| Track | One row of the grid, playing one sound |
| Variant | Another version of a named beat in the Beat library |
| Velocity (Loudness) | How hard a step hits |
| Virtual MIDI cable | A program, such as loopMIDI, that passes MIDI from one program to another on the same computer |
| VST3 | The most common plugin format for music software |
| WAV | A standard, high-quality audio file |

## 12. Index

Topics from A to Z. Click a number to jump to that section; numbers such as 9.1 are how-tos.

**A**

- About window: [2](#2-getting-started), [7](#7-saving-exporting-sharing-and-updates)
- Acoustic Kit: [4](#4-sounds)
- Amen break: [5](#5-beat-tools), [9.2](#92-load-a-classic-beat-and-play-it)
- Arrow keys: [3](#3-making-beats), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Auditioning sounds: [4](#4-sounds)
- Autosave: [7](#7-saving-exporting-sharing-and-updates), [9.17](#917-get-work-back-after-a-crash)

**B**

- Beat codes, links and .bdbeat files: [7](#7-saving-exporting-sharing-and-updates), [9.21](#921-share-a-beat-with-someone), [9.22](#922-open-a-beat-someone-sent-you)
- Beat intelligence: [5](#5-beat-tools), [9.5](#95-add-a-drum-fill), [9.8](#98-make-a-beat-feel-more-human)
- Beat library: [5](#5-beat-tools), [9.2](#92-load-a-classic-beat-and-play-it)
- BPM (tempo): [6](#6-playing-live), [9.9](#99-change-the-speed-and-swing)
- Build whole track: [3](#3-making-beats), [9.4](#94-build-a-whole-track-with-intro-breaks-and-outro)

**C**

- Chance (probability): [3](#3-making-beats)
- Check for updates: [7](#7-saving-exporting-sharing-and-updates), [9.18](#918-update-the-app)
- Choke groups: [4](#4-sounds)
- CLAP plugin: [8](#8-the-vst3-and-clap-plugin), [9.13](#913-use-ba-da-boom-in-your-daw)
- CLIP light: [2](#2-getting-started), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Code tab (Strudel): [5](#5-beat-tools), [9.26](#926-play-your-beat-as-code)
- Complete my beat: [5](#5-beat-tools)
- Compressor: [4](#4-sounds), [9.25](#925-make-the-mix-louder-and-punchier)
- Copy and paste: [3](#3-making-beats), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Copy to grid (code): [5](#5-beat-tools), [9.26](#926-play-your-beat-as-code)
- Crash recovery: [7](#7-saving-exporting-sharing-and-updates), [9.17](#917-get-work-back-after-a-crash)

**D**

- Dark mode: [9.1](#91-switch-between-dark-and-light-mode)
- DAW, using the app in: [8](#8-the-vst3-and-clap-plugin), [9.13](#913-use-ba-da-boom-in-your-daw)
- Delay: [4](#4-sounds)

**E**

- Effects: [4](#4-sounds)
- EQ (equaliser): [4](#4-sounds), [9.25](#925-make-the-mix-louder-and-punchier)
- Error log: [10](#10-keyboard-shortcuts-and-troubleshooting)
- Euclidean rhythms: [5](#5-beat-tools)
- Exporting: [7](#7-saving-exporting-sharing-and-updates), [9.11](#911-export-your-beat-as-an-audio-file), [9.12](#912-export-each-drum-separately-for-a-daw)

**F**

- Favourites: [4](#4-sounds)
- Fills: [5](#5-beat-tools), [9.5](#95-add-a-drum-fill)
- Filters: [4](#4-sounds)
- Filter, per step: [3](#3-making-beats), [9.23](#923-tune-or-darken-single-steps)
- Follow (page turning): [3](#3-making-beats)
- Forms (song shapes): [3](#3-making-beats)

**G**

- Gain reduction (Reduction meter): [4](#4-sounds)
- Generate tab: [5](#5-beat-tools)
- Glossary: [11](#11-glossary)
- Grid: [2](#2-getting-started), [3](#3-making-beats), [9.3](#93-make-a-beat-from-scratch)

**H**

- Hide (panels): [2](#2-getting-started), [9.16](#916-get-more-room-for-the-grid)
- Humanise: [5](#5-beat-tools), [9.8](#98-make-a-beat-feel-more-human)

**I**

- Installing: [2](#2-getting-started)

**K**

- Keyboard shortcuts: [10](#10-keyboard-shortcuts-and-troubleshooting)
- Keys play pads: [6](#6-playing-live), [9.14](#914-record-a-beat-by-playing-it-live)
- Kits: [4](#4-sounds), [9.6](#96-change-the-drum-kit)

**L**

- Light mode: [9.1](#91-switch-between-dark-and-light-mode)
- Live coding: [5](#5-beat-tools), [9.26](#926-play-your-beat-as-code)
- Locked steps: [3](#3-making-beats), [5](#5-beat-tools)
- Look (Settings): [9.1](#91-switch-between-dark-and-light-mode)
- loopMIDI: [6](#6-playing-live), [9.27](#927-sync-ba-da-boom-with-your-daw)
- Louder mix: [9.25](#925-make-the-mix-louder-and-punchier)
- Loudness (velocity): [3](#3-making-beats)

**M**

- Makeup gain: [4](#4-sounds), [9.25](#925-make-the-mix-louder-and-punchier)
- Master strip (pump, EQ, compressor): [4](#4-sounds), [9.24](#924-make-the-beat-pump), [9.25](#925-make-the-mix-louder-and-punchier)
- Master volume: [2](#2-getting-started), [4](#4-sounds)
- Metronome: [2](#2-getting-started), [10](#10-keyboard-shortcuts-and-troubleshooting)
- MIDI clock (sync): [6](#6-playing-live), [9.27](#927-sync-ba-da-boom-with-your-daw)
- MIDI controllers: [6](#6-playing-live), [10](#10-keyboard-shortcuts-and-troubleshooting)
- MIDI export: [7](#7-saving-exporting-sharing-and-updates), [9.12](#912-export-each-drum-separately-for-a-daw)
- Mini-notation: [5](#5-beat-tools)
- Missing sounds: [4](#4-sounds), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Mixer: [4](#4-sounds)
- Mute and solo: [3](#3-making-beats), [4](#4-sounds)

**N**

- New project: [7](#7-saving-exporting-sharing-and-updates), [9.19](#919-start-a-new-project-from-a-template)
- New take: [3](#3-making-beats), [9.4](#94-build-a-whole-track-with-intro-breaks-and-outro)

**O**

- Opening projects: [7](#7-saving-exporting-sharing-and-updates)

**P**

- Pads: [6](#6-playing-live), [9.14](#914-record-a-beat-by-playing-it-live)
- Pan: [4](#4-sounds)
- Pattern pictures: [2](#2-getting-started), [3](#3-making-beats)
- Patterns: [3](#3-making-beats)
- Performance view: [6](#6-playing-live)
- Pitch, per step: [3](#3-making-beats), [9.23](#923-tune-or-darken-single-steps)
- Plugin (VST3 and CLAP): [8](#8-the-vst3-and-clap-plugin), [9.13](#913-use-ba-da-boom-in-your-daw)
- Pocket Operations beats: [5](#5-beat-tools)
- Pump (sidechain): [4](#4-sounds), [9.24](#924-make-the-beat-pump)

**R**

- Randomise: [5](#5-beat-tools)
- Ratchet: [3](#3-making-beats)
- Recording live: [6](#6-playing-live), [9.14](#914-record-a-beat-by-playing-it-live)
- Renaming patterns: [3](#3-making-beats)
- Resizing panels: [2](#2-getting-started), [9.16](#916-get-more-room-for-the-grid)
- Reverb: [4](#4-sounds)

**S**

- Samples (your own sounds): [4](#4-sounds), [9.7](#97-use-your-own-sounds)
- Saving: [7](#7-saving-exporting-sharing-and-updates)
- Sections: [3](#3-making-beats), [9.4](#94-build-a-whole-track-with-intro-breaks-and-outro)
- Seed: [3](#3-making-beats), [5](#5-beat-tools)
- Semitones: [3](#3-making-beats), [11](#11-glossary)
- Settings: [6](#6-playing-live), [9.1](#91-switch-between-dark-and-light-mode), [9.15](#915-choose-which-speakers-or-headphones-to-use)
- Sharing beats: [7](#7-saving-exporting-sharing-and-updates), [9.21](#921-share-a-beat-with-someone), [9.22](#922-open-a-beat-someone-sent-you)
- Sidechain: see Pump
- SmartScreen warning: [2](#2-getting-started), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Song mode: [3](#3-making-beats), [9.10](#910-put-patterns-in-order-as-a-song)
- Sound output (sound card): [9.15](#915-choose-which-speakers-or-headphones-to-use), [10](#10-keyboard-shortcuts-and-troubleshooting)
- Sound panel: [4](#4-sounds)
- Sounds like: [5](#5-beat-tools)
- Stems: [7](#7-saving-exporting-sharing-and-updates), [9.12](#912-export-each-drum-separately-for-a-daw)
- Step lane: [3](#3-making-beats), [9.23](#923-tune-or-darken-single-steps)
- Strudel code: [5](#5-beat-tools), [9.26](#926-play-your-beat-as-code)
- Strudel drum machines: [4](#4-sounds), [9.6](#96-change-the-drum-kit)
- Swing: [9.9](#99-change-the-speed-and-swing)
- Sync with a DAW (MIDI clock): [6](#6-playing-live), [9.27](#927-sync-ba-da-boom-with-your-daw)
- Synths: [4](#4-sounds)

**T**

- Tap tempo: [6](#6-playing-live), [9.9](#99-change-the-speed-and-swing)
- Templates: [7](#7-saving-exporting-sharing-and-updates), [9.19](#919-start-a-new-project-from-a-template), [9.20](#920-save-your-own-template)
- Theme (dark, light, Windows): [9.1](#91-switch-between-dark-and-light-mode)
- Timing: [3](#3-making-beats), [5](#5-beat-tools)
- Troubleshooting: [10](#10-keyboard-shortcuts-and-troubleshooting)

**U**

- Undo and redo: [10](#10-keyboard-shortcuts-and-troubleshooting)
- Uninstalling: [2](#2-getting-started)
- Updates: [7](#7-saving-exporting-sharing-and-updates), [9.18](#918-update-the-app)

**V**

- Variants: [5](#5-beat-tools)
- Variation: [5](#5-beat-tools)
- Virtual MIDI cable: [6](#6-playing-live), [9.27](#927-sync-ba-da-boom-with-your-daw)
- VST3 plugin: [8](#8-the-vst3-and-clap-plugin), [9.13](#913-use-ba-da-boom-in-your-daw)

**W**

- Where your things are kept: [2](#where-your-things-are-kept)
- WAV export: [7](#7-saving-exporting-sharing-and-updates), [9.11](#911-export-your-beat-as-an-audio-file)
- Welcome screen: [2](#2-getting-started)
- Whole track: [3](#3-making-beats), [9.4](#94-build-a-whole-track-with-intro-breaks-and-outro)
