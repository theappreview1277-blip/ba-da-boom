// The master bus: sidechain pump, three-band EQ and compressor. Line for line the same
// arithmetic as the app's src/engine/audio/masterDsp.ts, so the plugin sounds like the app.
#pragma once
#include <algorithm>
#include <array>
#include <cmath>
#include "play_model.h"

namespace bdb {

class MasterFx {
public:
    void prepare(double sampleRate) {
        sr_ = sampleRate;
        applied_ = MasterParams{};
        on_ = false;
        env_ = pumpEnv_ = 0;
        for (auto& b : bands_) b = Band{};
    }

    /** Takes new settings (no allocation); unchanged settings cost a comparison. */
    void set(const MasterParams& p) {
        if (p == applied_) return;
        applied_ = p;
        on_ = p.on;
        const double gains[3] = {p.eqLow, p.eqMid, p.eqHigh};
        std::array<std::array<double, 5>, 3> coefs = {shelf(p.eqLow, 120, false), peaking(p.eqMid, 1000, 0.8), shelf(p.eqHigh, 8000, true)};
        for (size_t b = 0; b < 3; b++) {
            const bool was = bands_[b].on;
            bands_[b].on = gains[b] != 0;
            bands_[b].c = coefs[b];
            // A band that comes back on starts from silence, as the app's does.
            if (!was && bands_[b].on) bands_[b].s = {};
        }
        attackCoef_ = coef(p.compAttack);
        releaseCoef_ = coef(p.compRelease);
        pumpCoef_ = coef(p.pumpRelease);
        makeup_ = std::pow(10.0, p.compMakeup / 20);
        if (!(p.compThreshold < 0)) env_ = 0;
        if (!p.pump) pumpEnv_ = 0;
    }

    bool on() const { return on_; }
    /** The pump track, or -1. */
    int pumpTrack() const { return on_ && applied_.pump ? applied_.pumpTrack : -1; }
    double reduction() const { return env_; }

    /** In place on l/r; keyL/keyR are the pump track's own sound (already in l/r), or null. */
    void process(float* l, float* r, const float* keyL, const float* keyR, int n) {
        if (!on_) return;
        const MasterParams& p = applied_;
        const bool comp = p.compThreshold < 0;
        const bool pump = p.pump && keyL && keyR && p.pumpDepth > 0;
        const double slope = 1 - 1 / p.compRatio;
        for (int i = 0; i < n; i++) {
            double x0 = l[i], x1 = r[i];
            if (pump) {
                const double k0 = keyL[i], k1 = keyR[i];
                const double k = std::max(std::abs(k0), std::abs(k1));
                pumpEnv_ = k > pumpEnv_ ? k : pumpEnv_ * pumpCoef_;
                const double g = 1 - p.pumpDepth * std::min(1.0, pumpEnv_ / kPumpFull);
                x0 = (x0 - k0) * g + k0;
                x1 = (x1 - k1) * g + k1;
            }
            for (auto& band : bands_) {
                if (!band.on) continue;
                const auto& c = band.c;
                auto& s0 = band.s[0];
                auto& s1 = band.s[1];
                const double y0 = c[0] * x0 + c[1] * s0[0] + c[2] * s0[1] - c[3] * s0[2] - c[4] * s0[3];
                s0[1] = s0[0];
                s0[0] = x0;
                s0[3] = s0[2];
                s0[2] = y0;
                const double y1 = c[0] * x1 + c[1] * s1[0] + c[2] * s1[1] - c[3] * s1[2] - c[4] * s1[3];
                s1[1] = s1[0];
                s1[0] = x1;
                s1[3] = s1[2];
                s1[2] = y1;
                x0 = y0;
                x1 = y1;
            }
            if (comp) {
                const double peak = std::max(std::abs(x0), std::abs(x1));
                const double over = 20 * std::log10(std::max(peak, 1e-9)) - p.compThreshold;
                const double gr = 2 * over < -kKnee ? 0
                                  : 2 * std::abs(over) <= kKnee ? slope * (over + kKnee / 2) * (over + kKnee / 2) / (2 * kKnee)
                                                                : slope * over;
                env_ = gr > env_ ? attackCoef_ * env_ + (1 - attackCoef_) * gr : releaseCoef_ * env_ + (1 - releaseCoef_) * gr;
                const double g = std::pow(10.0, -env_ / 20) * makeup_;
                x0 *= g;
                x1 *= g;
            } else if (makeup_ != 1) {
                x0 *= makeup_;
                x1 *= makeup_;
            }
            l[i] = static_cast<float>(x0);
            r[i] = static_cast<float>(x1);
        }
    }

private:
    static constexpr double kKnee = 6, kPumpFull = 0.25, kPi = 3.14159265358979323846;
    struct Band {
        bool on = false;
        std::array<double, 5> c{1, 0, 0, 0, 0};
        std::array<std::array<double, 4>, 2> s{};  // x1 x2 y1 y2 per channel
    };
    double coef(double ms) const { return std::exp(-1 / ((ms / 1000) * sr_)); }
    std::array<double, 5> shelf(double gain, double freq, bool high) const {
        const double A = std::pow(10.0, gain / 40);
        const double w0 = 2 * kPi * freq / sr_;
        const double cs = std::cos(w0);
        const double alpha = std::sin(w0) / 2 * std::sqrt(2.0);
        const double sq = 2 * std::sqrt(A) * alpha;
        double b0, b1, b2, a0, a1, a2;
        if (!high) {
            b0 = A * (A + 1 - (A - 1) * cs + sq);
            b1 = 2 * A * (A - 1 - (A + 1) * cs);
            b2 = A * (A + 1 - (A - 1) * cs - sq);
            a0 = A + 1 + (A - 1) * cs + sq;
            a1 = -2 * (A - 1 + (A + 1) * cs);
            a2 = A + 1 + (A - 1) * cs - sq;
        } else {
            b0 = A * (A + 1 + (A - 1) * cs + sq);
            b1 = -2 * A * (A - 1 + (A + 1) * cs);
            b2 = A * (A + 1 + (A - 1) * cs - sq);
            a0 = A + 1 - (A - 1) * cs + sq;
            a1 = 2 * (A - 1 - (A + 1) * cs);
            a2 = A + 1 - (A - 1) * cs - sq;
        }
        return {b0 / a0, b1 / a0, b2 / a0, a1 / a0, a2 / a0};
    }
    std::array<double, 5> peaking(double gain, double freq, double q) const {
        const double A = std::pow(10.0, gain / 40);
        const double w0 = 2 * kPi * freq / sr_;
        const double cs = std::cos(w0);
        const double alpha = std::sin(w0) / (2 * q);
        const double a0 = 1 + alpha / A;
        return {(1 + alpha * A) / a0, (-2 * cs) / a0, (1 - alpha * A) / a0, (-2 * cs) / a0, (1 - alpha / A) / a0};
    }
    double sr_ = 44100;
    MasterParams applied_;
    bool on_ = false;
    std::array<Band, 3> bands_{};
    double env_ = 0, pumpEnv_ = 0;
    double attackCoef_ = 0, releaseCoef_ = 0, pumpCoef_ = 0, makeup_ = 1;
};

}  // namespace bdb
