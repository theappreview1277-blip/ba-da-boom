// Which hits play when: the plugin's version of fromModel.ts (patternFromModel) and
// song.ts (songPattern). One cycle is one 4/4 bar of 16 steps.
#pragma once
#include <algorithm>
#include <cmath>
#include <vector>
#include "play_model.h"

namespace bdb {

struct Hit {
    double cycle;     // onset, in cycles
    int track;
    double velocity;
    double length;    // in cycles (one step, divided by the ratchet)
    double pitch = 0;   // the step's semitones
    double filter = 1;  // the step's low-pass, 0..1 (1 = open)
};

/** A hit's note (synths) or sample speed, and low-pass cutoff (-1 none), with the step's own pitch and filter. */
struct StepTone {
    double note, speed, cutoff;
};

/** fromModel.ts stepControls: the track's controls with the step's pitch and low-pass. */
inline StepTone stepTone(const Controls& c, const Hit& h) {
    StepTone t{c.note, c.speed, c.cutoff};
    if (h.pitch != 0) {
        if (c.synth) t.note += h.pitch;
        else t.speed *= std::pow(2.0, h.pitch / 12);
    }
    if (h.filter < 1) {
        const double hz = stepCutoff(h.filter);
        t.cutoff = c.cutoff >= 0 ? std::min(c.cutoff, hz) : hz;
    }
    return t;
}

/**
 * Appends the hits of `pattern` whose onset falls in [begin, end), with the pattern's
 * cycle 0 at `origin`. Not sorted. No allocation when `out` has room.
 */
void patternHits(const PlayModel& m, int pattern, double origin, double begin, double end, std::vector<Hit>& out);

/** Song playback: the song's first bar is cycle 0. Hits in [begin, end). */
void songHits(const PlayModel& m, double begin, double end, std::vector<Hit>& out);

/** The song entry at `cycle` and the cycle it started at, or false after the end (no loop). */
bool songPosition(const PlayModel& m, double cycle, int& index, double& start);

/** fromModel.ts swingOffset, in steps. */
double swingOffset(int step, double swing);

}  // namespace bdb
