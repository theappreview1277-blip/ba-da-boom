// The Settings window: which sound card plays, and how MIDI controllers and the
// keyboard play the pads.
import type { MidiMap, SoundSettings as Sound } from '../main/ipc';
import { noteName } from '../model/live';
import type { MidiState, OutputDevice } from './devices';

interface Props {
  sound: Sound;
  outputs: OutputDevice[];
  /** The sound card in use now, or null for the system default. */
  activeOutput: OutputDevice | null;
  midi: MidiState;
  lastNote: { note: number; input: string; track: string | null } | null;
  /** The followed MIDI clock's tempo, or null. */
  clockBpm?: number | null;
  /** The plugin follows its DAW, so it has no MIDI clock settings. */
  inPlugin?: boolean;
  onChange: (patch: Partial<Sound>) => void;
  onOutput: (device: OutputDevice | null) => void;
  onTest: () => void;
}

/** The MIDI input menu's value for "off"; no device is called this. */
const OFF = '\u0000off';

export function SoundSettings({ sound, outputs, activeOutput, midi, lastNote, clockBpm, inPlugin, onChange, onOutput, onTest }: Props) {
  const outs = midi.outputs ?? [];
  const savedMissing = sound.output && !activeOutput;
  return (
    <div className="settings">
      <section>
        <h3>Sound output</h3>
        <div className="settings-row">
          <select
            aria-label="Sound output"
            value={activeOutput?.id ?? ''}
            onChange={(e) => onOutput(outputs.find((d) => d.id === e.target.value) ?? null)}
          >
            <option value="">System default</option>
            {outputs.map((d) => (
              <option key={d.id} value={d.id}>
                {d.label}
              </option>
            ))}
          </select>
          <button className="small" onClick={onTest} title="Play the selected track's sound">
            Test sound
          </button>
        </div>
        {savedMissing && (
          <p className="warn">
            {sound.output!.label} is not connected, so the system default is playing. It is used again when you plug it back in.{' '}
            <button className="small link forget-output" onClick={() => onOutput(null)} title="Stop waiting for this sound card and keep using the system default">
              Forget it
            </button>
          </p>
        )}
        <p className="hint">Exported WAV files are not affected.</p>
      </section>

      <section>
        <h3>MIDI controller</h3>
        {midi.status === 'unavailable' ? (
          <p className="hint">MIDI is not available on this computer.</p>
        ) : (
          <>
            <div className="settings-row">
              <label>
                Input{' '}
                <select
                  aria-label="MIDI input"
                  value={sound.midiOff ? OFF : sound.midiInput ?? ''}
                  onChange={(e) => onChange(e.target.value === OFF ? { midiOff: true } : { midiOff: false, midiInput: e.target.value })}
                >
                  <option value={OFF}>Off (no MIDI controller)</option>
                  <option value="">Every connected input</option>
                  {[...new Set([...midi.inputs, ...(sound.midiInput ? [sound.midiInput] : [])])].map((n) => (
                    <option key={n} value={n}>
                      {n}
                      {midi.inputs.includes(n) ? '' : ' (not connected)'}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Notes{' '}
                <select aria-label="MIDI notes" value={sound.midiMap ?? 'gm'} onChange={(e) => onChange({ midiMap: e.target.value as MidiMap })}>
                  <option value="gm">Drum kit (General MIDI: 36 kick, 38 snare, 42 hat …)</option>
                  <option value="pads36">Pads in order from C1 (36, 37, 38 …)</option>
                </select>
              </label>
            </div>
            <p className="hint midi-last" aria-live="polite">
              {sound.midiOff
                ? 'MIDI is off. Ba-da-boom has let go of your controllers, so other programs can use them.'
                : !midi.inputs.length
                ? 'No MIDI controller connected. Plug one in and it is found straight away.'
                : lastNote
                  ? `Last note: ${noteName(lastNote.note)} (${lastNote.note}) from ${lastNote.input}${lastNote.track ? ` played ${lastNote.track}` : ', which no pad uses'}`
                  : 'Hit a pad or key on your controller to check it.'}
            </p>
          </>
        )}
      </section>

      {!inPlugin && midi.status !== 'unavailable' && (
        <section>
          <h3>MIDI clock (sync with a DAW or drum machine)</h3>
          <div className="settings-row">
            <label title="Play, stop and keep tempo with the MIDI clock coming into this input">
              Follow clock from{' '}
              <select aria-label="Follow MIDI clock from" value={sound.clockIn ?? ''} onChange={(e) => onChange({ clockIn: e.target.value || undefined })}>
                <option value="">Off (use the BPM here)</option>
                {[...new Set([...midi.inputs, ...(sound.clockIn ? [sound.clockIn] : [])])].map((n) => (
                  <option key={n} value={n}>
                    {n}
                    {midi.inputs.includes(n) ? '' : ' (not connected)'}
                  </option>
                ))}
              </select>
            </label>
            <label title="Send Start, Stop and 24 clock pulses a beat to this output while playing">
              Send clock to{' '}
              <select aria-label="Send MIDI clock to" value={sound.clockOut ?? ''} onChange={(e) => onChange({ clockOut: e.target.value || undefined })}>
                <option value="">Off</option>
                {[...new Set([...outs, ...(sound.clockOut ? [sound.clockOut] : [])])].map((n) => (
                  <option key={n} value={n}>
                    {n}
                    {outs.includes(n) ? '' : ' (not connected)'}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="hint clock-state" aria-live="polite">
            {sound.clockIn
              ? clockBpm
                ? `Following the clock from ${sound.clockIn} at ${clockBpm.toFixed(1)} BPM. Start and Stop there play and stop here.`
                : `Waiting for a clock from ${sound.clockIn}. Turn on "send MIDI clock" for that port in the other program.`
              : 'To follow a DAW on this computer, send its clock through a virtual MIDI cable such as loopMIDI.'}
          </p>
        </section>
      )}

      <p className="hint">Snapping recorded hits and playing pads from the keyboard are set on the Pads tab.</p>
    </div>
  );
}
