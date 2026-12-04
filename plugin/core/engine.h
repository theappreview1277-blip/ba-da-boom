// The plugin's sound engine: plays the play model's hits with superdough's sampler voice
// (sampler.mjs onTriggerSample + superdough.mjs's gain, filter and pan stages), into a
// stereo mix and one stereo output per track.
#pragma once
#include <array>
#include <cstdint>
#include <map>
#include <memory>
#include <string>
#include <vector>
#include "convolver.h"
#include "dsp.h"
#include "master_fx.h"
#include "oscillator.h"
#include "play_model.h"
#include "sample.h"
#include "scheduler.h"

namespace bdb {

/** Every sound the model uses, decoded at the engine's sample rate, by superdough sound name. */
struct SampleSet {
    std::map<std::string, std::shared_ptr<const SampleData>> sounds;
    /** Reversed copies, for tracks that play backwards. */
    std::map<std::string, std::shared_ptr<const SampleData>> reversedSounds;
    /** White, pink and brown noise buffers to use instead of the engine's own (the tests pass the app's). */
    std::array<std::shared_ptr<const SampleData>, 3> noise;
    /** Crackle buffers for the crackle sounds in turn, instead of the engine's own (the tests pass the app's). */
    std::vector<std::shared_ptr<const SampleData>> crackles;
    /**
     * Tests: start each supersaw's voices at phases drawn from its start time (as a 32-bit float, the
     * worklet's `begin`), the way the tests seed the app's worklet, instead of from the running sequence.
     */
    bool supersawPhasesFromStart = false;
    /**
     * Tests: the noise for each reverb in the order they are made (stereo, already decayed and faded in,
     * as reverbGen.mjs makes it before its low-pass), instead of the engine's own.
     */
    std::vector<std::shared_ptr<const SampleData>> reverbNoise;
    const SampleData* find(const std::string& key, bool reverse) const {
        auto& m = reverse ? reversedSounds : sounds;
        auto it = m.find(key);
        return it == m.end() ? nullptr : it->second.get();
    }
};

constexpr int kMaxTracks = 16;
constexpr int kMaxVoices = 256;

struct Voice {
    bool active = false;
    int track = 0;
    const SampleData* sample = nullptr;
    enum Source { Sample = 0, Wave, Supersaw, Pulse, Noise, Kick };
    int source = Sample;     // Noise plays a looped engine-made buffer through the sample path
    bool synth = false;      // made by the engine instead of read from a sample (Wave, Supersaw, Pulse, Kick)
    bool loop = false;       // the sample loops (noise)
    bool oscStarted = false;
    Oscillator osc;
    std::shared_ptr<const WaveTables> oscTables;
    double oscFrequency = 0;
    // supersaw (worklets.mjs SuperSawOscillatorProcessor, 5 voices)
    std::array<double, 5> sawPhase{}, sawDt{};
    // pulse (worklets.mjs PulseOscillatorProcessor)
    double phi = -3.14159265358979323846, y0 = 0, y1 = 0, dphif = 0, envf = 0, pulseEnv = 1, pulseWidth = 0;
    // sbd (synth.mjs): a pitch-swept triangle through a tanh shaper, plus a brown noise click
    ParamTimeline kickDetune, kickGain, kickNoiseGain, kickMix;
    long long kickStartFrame = 0, kickFirstQuantum = 0;
    double kickNoiseRead = 0;
    double start = 0;        // seconds (engine clock) when the sound starts
    double readOffset = 0;   // frames into the sample at `start`
    double rate = 1;         // playback rate
    double stopAt = 0;       // bufferSource.stop() time
    double gain = 1;         // gain * velocity
    double pan = 0;          // -1..1
    ParamTimeline env;       // envelope gain
    ParamTimeline cutGain{1};  // the cut-group gain (fades out when another sound in the group starts)
    // Filters: up to two each (24 dB = two in series).
    int lpCount = 0, hpCount = 0, bpCount = 0;
    std::array<Biquad, 2> lp, hp, bp;
    double lpQ = 1, hpQ = 1, bpQ = 1, hpFreq = 0, bpFreq = 0;
    ParamTimeline lpFreq;
    // Effects, in superdough's order after the filters.
    int vowelCount = 0;
    std::array<Biquad, 5> vowel;
    std::array<double, 5> vowelGain{};
    double coarse = 0;               // > 0: hold every coarse-th frame of each render quantum
    float holdL = 0, holdR = 0;
    double crush = 0;                // > 0: bits
    double shape = -1;               // >= 0: shape amount, already mapped
    double distort = -1;             // >= 0: k for the s-curve
    bool tremolo = false;
    double tremoloBase = 0;          // the AM gain without the LFO
    Lfo tremoloLfo;
    bool phaser = false;
    Biquad phaserNotch;
    double phaserFreq = 0, phaserQ = 1;
    Lfo phaserLfo;
    // Sends to the track's (orbit's) delay and reverb, from the voice's output.
    float delaySend = 0, roomSend = 0;
};

/**
 * One track's orbit effects (superdoughoutput.mjs Orbit): the feedback delay (feedbackdelay.mjs) and
 * the reverb (reverb.mjs), each made at the track's first sound that sends to it.
 */
struct OrbitBus {
    bool delayOn = false, reverbOn = false;
    // Chromium's DelayNode with its output fed back through a gain: in a cycle the feedback comes
    // a render quantum (128 frames) late, so the loop is delayTime + 128 frames.
    float delayTime = 0, feedback = 0;          // in effect
    float nextDelayTime = 0, nextFeedback = 0;  // from `changeAt` on
    double changeAt = -1;
    std::array<std::vector<float>, 2> line;     // the delay's input, a ring
    std::array<std::array<float, 128>, 2> lastOut{};  // its output over the last quantum
    long long written = 0;
    std::array<Convolver, 2> reverb;
    bool ownIr = false;  // a response of its own (the tests'), so never the shared reverb
    long long reverbRinging = 0;  // frames its own reverb still rings with no new sends
};

class Engine {
public:
    void prepare(double sampleRate);
    double sampleRate() const { return sr_; }

    /** Starts the sound of one hit at `time` seconds on the engine clock. Call in onset order. */
    void trigger(const PlayModel& m, const SampleSet& s, const Hit& h, double time, double cps);
    /**
     * Renders `frames` frames starting at engine time `time` into `mix` (stereo) and, when given,
     * `tracks` (kMaxTracks stereo pairs, may be null). Outputs are overwritten.
     * Track outputs are before the master bus, volume and clipper; the mix is after.
     * `master`: the master bus (pump, EQ, compressor); null leaves it off.
     */
    void render(double time, int frames, float* mixL, float* mixR, float* const* tracks, double masterVolume, bool clip = true, const MasterParams* master = nullptr);
    /** The master compressor's gain reduction in dB. */
    double masterReduction() const { return master_.reduction(); }
    /** An extra gain for a track's sound (the plugin's volume and mute), reached smoothly over the next render. */
    void setTrackGain(int track, double gain) {
        if (track >= 0 && track < kMaxTracks) trackGain_[track] = gain;
    }
    /** Each track's peak level since the last call (whether or not the host takes its own output), then reset. */
    float takePeak(int track) {
        const float p = peaks_[track];
        peaks_[track] = 0;
        return p;
    }
    /** Fades every sound out quickly (transport stop). */
    void stopAll(double time);
    void clear();
    int activeVoices() const;

private:
    Voice* allocate(double time);
    void setEffects(Voice& v, const Controls& c, const Hit& h, double t, double endWithRelease, double cps);
    void setSends(Voice& v, const Controls& c, const SampleSet& set, double t);
    void renderChunk(double time, int frames, int offset, int total, float* mixL, float* mixR, float* const* tracks);
    void effects(Voice& v, long long frame, bool mono, float& l, float& r);
    double sr_ = 44100;
    std::array<Voice, kMaxVoices> voices_{};
    std::array<Voice*, 64> cutGroups_{};  // superdough's cutGroups, by choke group number
    SoftClipper clipper_;
    MasterFx master_;
    std::array<std::array<float, 256>, 2> key_{};  // the pump track's own sound in the chunk being rendered
    std::array<std::shared_ptr<const WaveTables>, 4> waves_;  // sine, square, sawtooth, triangle at sr_
    // noise.mjs getNoiseBuffer: 2 s of white, pink and brown noise, and a few crackles (made fresh for
    // every sound in superdough; here taken in turn).
    std::array<SampleData, 3> noise_;
    std::array<SampleData, 4> crackle_;
    long long crackles_ = 0;  // crackle sounds started so far
    std::vector<float> kickCurve_;  // synth.mjs makeSaturationCurve(2, sampleRate)
    // The tracks' delay and reverb, and what the voices send them in the chunk being rendered.
    static constexpr int kChunk = 256;
    std::array<OrbitBus, kMaxTracks> buses_;
    std::array<std::array<std::array<float, kChunk>, 4>, kMaxTracks> sends_{};  // delay L, R, reverb L, R
    std::array<std::shared_ptr<const ConvolverIr>, 2> reverbIr_;  // the engine's own reverb (both channels)
    // Tracks whose sound only reaches the mix share one reverb: every track's reverb has the same
    // response here, so one convolution of the summed sends sounds the same as one per track.
    std::array<Convolver, 2> sharedReverb_;
    std::array<std::array<float, kChunk>, 2> sharedSend_{};
    long long sharedRinging_ = 0;  // frames the shared reverb still rings with no new sends
    std::array<bool, kMaxTracks> sentReverb_{};  // a voice sent to the track's reverb in this chunk
    int reverbsMade_ = 0;
    uint64_t random_ = 0x9e3779b97f4a7c15ull;     // for the noise buffers
    uint64_t sawRandom_ = 0x2545f4914f6cdd1dull;  // for the supersaw voices' phases
    static double random(uint64_t& state);         // 0..1, like Math.random (splitmix64)
    double random() { return random(random_); }
    std::vector<std::vector<float>> reverbGenNoise();
    const SampleData* noiseBuffer(const SampleSet& set, int type) const {
        const auto& given = set.noise[static_cast<size_t>(type)];
        return given && given->frames() ? given.get() : &noise_[static_cast<size_t>(type)];
    }
    std::array<float, kMaxTracks> peaks_{};
    std::array<double, kMaxTracks> trackGain_ = filled(1.0), trackGainDone_ = filled(1.0);
    static std::array<double, kMaxTracks> filled(double v) {
        std::array<double, kMaxTracks> a;
        a.fill(v);
        return a;
    }
};

/** What an offline render (export) gives back. */
struct Rendered {
    std::vector<float> left, right;
    int events = 0;
};

/**
 * exportWav.ts renderPattern: the pattern (or the song, once) for `bars` bars plus up to
 * `tailSeconds`, master volume and clipper applied. pattern < 0 means the song.
 */
Rendered renderOffline(const PlayModel& m, const SampleSet& s, int pattern, int bars, double sampleRate, double tailSeconds = 6);

}  // namespace bdb
