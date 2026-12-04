// The master bus effects (pump, EQ, compressor) as an AudioWorklet, for live playback and
// export alike. The arithmetic is masterDsp.ts; this file wraps it in a processor and gives
// the app a node to put in the master chain.
//
// Inputs: 0 = the whole mix, 1 = the pump track's own sound (its orbit output), which is
// already part of the mix. Output: the mix after the pump, EQ and compressor.
import { masterFxActive, type MasterFx, type Project } from '../../model/types';
import { createMasterDsp, masterDspParams } from './masterDsp';
import { registerWorklet } from './superdough';

export const MASTER_PROCESSOR = 'bdb-master';

const source = `
const createMasterDsp = ${createMasterDsp.toString()};
class BdbMaster extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.dsp = createMasterDsp(sampleRate);
    this.dsp.set(options.processorOptions.params);
    this.port.onmessage = (e) => this.dsp.set(e.data);
    this.frames = 0;
  }
  process(inputs, outputs) {
    const out = outputs[0];
    const mix = inputs[0];
    const key = inputs[1];
    const n = out[0].length;
    if (mix.length) {
      out[0].set(mix[0]);
      out[1].set(mix[1] ?? mix[0]);
    } else {
      out[0].fill(0);
      out[1].fill(0);
    }
    // A key input with nothing playing into it has no channels: that is silence, not "no key",
    // so the pump's envelope keeps falling as it does in the plugin.
    if (!this.zeros || this.zeros.length !== n) this.zeros = new Float32Array(n);
    const kl = key && key.length ? key[0] : this.zeros;
    const kr = key && key.length ? key[1] ?? key[0] : this.zeros;
    this.dsp.process(out[0], out[1], kl, kr, n);
    this.frames += n;
    if (this.frames >= 2048) {
      this.frames = 0;
      this.port.postMessage(this.dsp.reduction());
    }
    return true;
  }
}
registerProcessor('${MASTER_PROCESSOR}', BdbMaster);
`;

// superdough loads registered worklets into each context it initialises (live and export).
registerWorklet(`data:text/javascript;base64,${btoa(source)}`);

/** The superdough orbit of the pump track (track index + 1), or null. */
export function pumpOrbit(project: Project, m: MasterFx): number | null {
  if (!masterFxActive(m) || m.pumpTrack === null) return null;
  const i = project.tracks.findIndex((t) => t.id === m.pumpTrack);
  return i < 0 ? null : i + 1;
}

export function createMasterFxNode(ac: BaseAudioContext, m: MasterFx): AudioWorkletNode {
  return new AudioWorkletNode(ac, MASTER_PROCESSOR, {
    numberOfInputs: 2,
    numberOfOutputs: 1,
    outputChannelCount: [2],
    channelCount: 2,
    channelCountMode: 'explicit',
    channelInterpretation: 'speakers',
    processorOptions: { params: masterDspParams(m) },
  });
}
