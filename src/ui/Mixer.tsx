// The mixer: every track side by side, with its level, pan, effect sends and a
// meter, then the master bus (pump, EQ, compressor). Mute and solo stay on the
// track rows and the master level in the top bar, so each control has one place.
import { memo, useRef } from 'react';
import { masterFxOf, type MasterFx, type Project, type Track, type TrackSound } from '../model/types';
import { trackColor } from './colors';
import { db, Knob, pct } from './controls';

interface Props {
  tracks: Track[];
  master: Project['master'];
  onMaster: (patch: Partial<MasterFx>, mergeKey?: string) => void;
  selectedTrack: string;
  meterRef: (index: number) => (el: HTMLDivElement | null) => void;
  onSound: (trackId: string, patch: Partial<TrackSound>, mergeKey?: string) => void;
  onSelect: (trackId: string) => void;
}

const panText = (v: number) => (Math.abs(v) < 0.01 ? 'C' : v < 0 ? `L${Math.round(-v * 100)}` : `R${Math.round(v * 100)}`);
let gestures = 0;

/** A vertical fader: a range input turned upright. */
function Fader({ label, value, max, onChange }: { label: string; value: number; max: number; onChange: (v: number, key: string) => void }) {
  const key = useRef(`fader:${label}:${gestures}`);
  const fresh = () => (key.current = `fader:${label}:${++gestures}`);
  return (
    <input
      className="fader"
      type="range"
      min={0}
      max={max}
      step={0.01}
      value={value}
      aria-label={label}
      aria-valuetext={db(value)}
      onPointerDown={fresh}
      onKeyDown={(e) => {
        e.stopPropagation();
        if (!e.repeat) fresh();
      }}
      onChange={(e) => onChange(Number(e.target.value), key.current)}
    />
  );
}

const dB = (v: number) => `${v > 0 ? '+' : ''}${v.toFixed(1)} dB`;
const ms = (v: number) => (v < 10 ? `${v.toFixed(1)} ms` : `${Math.round(v)} ms`);

/** The master bus: pump (one track ducks the rest), three-band EQ and compressor. */
function MasterStrip({ tracks, master, onMaster }: { tracks: Track[]; master: Project['master']; onMaster: Props['onMaster'] }) {
  const m = masterFxOf({ master });
  const comp = m.compThreshold < 0;
  return (
    <div className="master-strip" role="group" aria-label="Master bus">
      <div className="strip-name">Master</div>
      <section aria-label="Pump">
        <h4 title="One track (usually the kick) pushes the rest of the mix down each time it plays, for a pumping, breathing groove">Pump</h4>
        <label className="master-pick">
          Key
          <select aria-label="Pump key track" value={m.pumpTrack ?? ''} onChange={(e) => onMaster({ pumpTrack: e.target.value || null })}>
            <option value="">Off</option>
            {tracks.map((t, i) => (
              <option key={t.id} value={t.id}>
                {i + 1} {t.name}
              </option>
            ))}
          </select>
        </label>
        <div className="strip-knobs">
          <Knob label="Depth" title="How far the rest of the mix is pushed down" value={m.pumpDepth} min={0} max={1} format={pct} reset={0.6} disabled={m.pumpTrack === null} onChange={(v, k) => onMaster({ pumpDepth: v }, `master:${k}`)} />
          <Knob label="Release" title="How long the rest of the mix takes to come back up" value={m.pumpRelease} min={20} max={800} step={1} format={ms} reset={200} disabled={m.pumpTrack === null} onChange={(v, k) => onMaster({ pumpRelease: v }, `master:${k}`)} />
        </div>
      </section>
      <section aria-label="EQ">
        <h4 title="Tone of the whole mix: low shelf at 120 Hz, mid at 1 kHz, high shelf at 8 kHz">EQ</h4>
        <div className="strip-knobs">
          <Knob label="Low" title="Bass, below 120 Hz" value={m.eqLow} min={-12} max={12} step={0.5} format={dB} reset={0} onChange={(v, k) => onMaster({ eqLow: v }, `master:${k}`)} />
          <Knob label="Mid" title="Middle, around 1 kHz" value={m.eqMid} min={-12} max={12} step={0.5} format={dB} reset={0} onChange={(v, k) => onMaster({ eqMid: v }, `master:${k}`)} />
          <Knob label="High" title="Treble, above 8 kHz" value={m.eqHigh} min={-12} max={12} step={0.5} format={dB} reset={0} onChange={(v, k) => onMaster({ eqHigh: v }, `master:${k}`)} />
        </div>
      </section>
      <section aria-label="Compressor">
        <h4 title="Evens out the loudness of the whole mix: anything louder than the threshold is turned down by the ratio">Compressor</h4>
        <div className="strip-knobs">
          <Knob label="Thresh" title="Level above which the mix is turned down. 0 dB = off" value={m.compThreshold} min={-40} max={0} step={0.5} format={(v) => (v >= 0 ? 'Off' : `${v.toFixed(1)} dB`)} reset={0} onChange={(v, k) => onMaster({ compThreshold: v }, `master:${k}`)} />
          <Knob label="Ratio" title="How hard it turns down: 4 means 4 dB over becomes 1 dB over" value={m.compRatio} min={1.5} max={20} step={0.1} format={(v) => `${v.toFixed(1)}:1`} reset={4} disabled={!comp} onChange={(v, k) => onMaster({ compRatio: v }, `master:${k}`)} />
          <Knob label="Makeup" title="Gain after the compressor" value={m.compMakeup} min={0} max={18} step={0.5} format={dB} reset={0} onChange={(v, k) => onMaster({ compMakeup: v }, `master:${k}`)} />
        </div>
        <div className="strip-knobs">
          <Knob label="Attack" title="How fast it turns down" value={m.compAttack} min={0.1} max={100} step={0.1} format={ms} reset={10} disabled={!comp} onChange={(v, k) => onMaster({ compAttack: v }, `master:${k}`)} />
          <Knob label="Release" title="How fast it lets go" value={m.compRelease} min={10} max={1000} step={1} format={ms} reset={150} disabled={!comp} onChange={(v, k) => onMaster({ compRelease: v }, `master:${k}`)} />
        </div>
        <div className="master-gr" title="How much the compressor is turning the mix down now">
          <span>Reduction</span>
          <div className="meter h">
            <div className="meter-fill master-gr-fill" />
          </div>
        </div>
      </section>
    </div>
  );
}

export const Mixer = memo(function Mixer({ tracks, master, onMaster, selectedTrack, meterRef, onSound, onSelect }: Props) {
  const anySolo = tracks.some((t) => t.solo);
  return (
    <div className="mixer" role="group" aria-label="Mixer">
      {tracks.map((t, i) => {
        const s = t.sound;
        const silent = t.mute || (anySolo && !t.solo);
        return (
          <div
            key={t.id}
            className={`strip ${t.id === selectedTrack ? 'selected' : ''} ${silent ? 'silent' : ''}`}
            style={{ ['--track' as string]: trackColor(i) }}
            data-strip={i}
            aria-label={`Track ${i + 1}: ${t.name}`}
            onPointerDown={() => t.id !== selectedTrack && onSelect(t.id)}
          >
            <div className="strip-name" title={t.name}>
              <span className="strip-num">{i + 1}</span> {t.name}
            </div>
            <div className="strip-knobs">
              <Knob label="Pan" value={s.pan} min={-1} max={1} format={panText} reset={0} onChange={(v, k) => onSound(t.id, { pan: v }, `mix:${k}`)} />
              <Knob label="Rev" title="Reverb send" value={s.reverbSend} min={0} max={1} format={pct} reset={0} onChange={(v, k) => onSound(t.id, { reverbSend: v }, `mix:${k}`)} />
              <Knob label="Dly" title="Delay send" value={s.delaySend} min={0} max={1} format={pct} reset={0} onChange={(v, k) => onSound(t.id, { delaySend: v }, `mix:${k}`)} />
            </div>
            <div className="strip-fader">
              <Fader label={`${t.name} level`} value={s.volume} max={1.5} onChange={(v, k) => onSound(t.id, { volume: v }, k)} />
              <div className="meter v strip-meter">
                <div className="meter-fill" ref={meterRef(i)} />
              </div>
            </div>
            <output className="strip-db">{db(s.volume)}</output>
          </div>
        );
      })}
      <MasterStrip tracks={tracks} master={master} onMaster={onMaster} />
    </div>
  );
});
