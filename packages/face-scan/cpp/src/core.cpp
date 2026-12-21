#include "facescan/core.h"

#include <algorithm>
#include <cmath>

#include "dsp.h"
#include "pos.h"

namespace facescan {

namespace {

// Everything is re-sampled to this rate before analysis. 30 Hz is the usual
// camera rate and is far above twice the highest frequency we look for
// (3.5 Hz), so nothing of interest is lost.
constexpr double kGridHz = 30.0;

// No frame for longer than this = the camera stalled or the face was lost.
constexpr double kMaxGapSec = 0.5;

// Usable segments shorter than this are too short for POS and the filters.
constexpr double kMinSegmentSec = 2.0;

// Heart rate band: 0.7-3.5 Hz = 42-210 bpm.
constexpr double kHrLowHz = 0.7;
constexpr double kHrHighHz = 3.5;
// Band-pass corners sit just outside 0.7-3.5 Hz so that a pulse at the very
// edge of the band (42 or 210 bpm) loses only ~1 dB instead of 6 dB.
constexpr double kHrFilterLowHz = 0.55;
constexpr double kHrFilterHighHz = 4.5;
constexpr double kHrMinUsableSec = 10.0;
// SNR window around the peak and its first harmonic (de Haan & Jeanne 2013).
constexpr double kHrSnrHalfWidthHz = 0.1;

// HR SNR threshold, dB: 0 dB = the pulse windows hold as much power as all
// the rest of the 0.7-3.5 Hz band. Why 0:
// - Noise floor: the +-0.1 Hz windows at f0 and 2*f0 cover ~0.4 of the
//   2.8 Hz band, so flat noise gives 10*log10(0.4/2.4) = -7.8 dB; since f0 is
//   placed on the *largest* noise peak, pure noise measured median -5..-8 dB,
//   99th percentile -1.6 dB and worst -0.8 dB over 500 seeds x 10-60 s
//   (shorter scans have fewer, larger chance peaks).
// - Signal: synthetic pulses at a plausible amplitude give +1..+6 dB from
//   15 s on; de Haan & Jeanne report clean recordings typically above 0 dB.
constexpr double kHrSnrThresholdDb = 0.0;

// Confidence: linear in SNR, 0 at kHrConfZeroDb (typical pure noise), 1 at
// kHrConfFullDb (a clean, steady pulse), clamped to 0..1, so monotonic.
// At the validity threshold (0 dB) confidence is 0.33.
constexpr double kHrConfZeroDb = -4.0;
constexpr double kHrConfFullDb = 8.0;

// Respiration band: 0.1-0.5 Hz = 6-30 breaths/min.
constexpr double kRrLowHz = 0.1;
constexpr double kRrHighHz = 0.5;
constexpr double kRrFilterLowHz = 0.08;
constexpr double kRrFilterHighHz = 0.65;
constexpr double kRrMinUsableSec = 20.0;
// The band is only 0.4 Hz wide, so use a narrower window (+-3 brpm) and no
// harmonic (2*f0 is usually outside the band).
constexpr double kRrSnrHalfWidthHz = 0.05;

// RR SNR threshold, dB. The +-0.05 Hz window is 1/4 of the 0.4 Hz band, so
// flat noise gives 10*log10(0.1/0.3) = -4.8 dB, but the band holds only about
// 4-24 independent frequency cells (0.4 Hz x 10-60 s), so chance peaks are
// big: pure noise measured median -1 dB, 99th percentile +4..+6 dB over 500
// seeds. 6 dB (the peak holds 4x the power of the rest of the band) clears
// that; a synthetic 0.5 % breathing modulation gives >= 9 dB at 20 s.
constexpr double kRrSnrThresholdDb = 6.0;
// Confidence: 0 at 0 dB, 1 at 15 dB, linear and clamped (0.4 at threshold).
constexpr double kRrConfZeroDb = 0.0;
constexpr double kRrConfFullDb = 15.0;

double linearConfidence(double snr, double zeroDb, double fullDb) {
  return std::clamp((snr - zeroDb) / (fullDb - zeroDb), 0.0, 1.0);
}

// Copies x[range] into a new vector.
std::vector<double> slice(const std::vector<double>& x, const dsp::Range& r) {
  return std::vector<double>(x.begin() + static_cast<std::ptrdiff_t>(r.begin),
                             x.begin() + static_cast<std::ptrdiff_t>(r.end));
}

}  // namespace

const char* version() { return "0.2.0"; }

const char* algorithm() { return "pos-v1"; }

void ScanSession::reset() { samples_.clear(); }  // keeps capacity

void ScanSession::addSample(double t, double r, double g, double b) {
  if (!samples_.empty() && t <= samples_.back().t) return;
  // One up-front allocation covers 60 s at 60 fps, so the camera thread does
  // not reallocate during a normal scan.
  if (samples_.capacity() == 0) samples_.reserve(4096);
  samples_.push_back({t, r, g, b});
}

ScanResult ScanSession::result() const {
  ScanResult out;
  out.frames = static_cast<int>(samples_.size());
  if (samples_.size() < 2) return out;
  out.durationSec = samples_.back().t - samples_.front().t;
  if (out.durationSec > 0) {
    out.frameRate = static_cast<double>(samples_.size() - 1) / out.durationSec;
  }
  out.usableSeconds = dsp::usableSeconds(samples_, kMaxGapSec);

  // 1. Even time grid, split into usable segments at gaps.
  const dsp::UniformTrace tr = dsp::resample(samples_, kGridHz, kMaxGapSec);
  const double fs = tr.fs;
  const std::size_t minSeg =
      static_cast<std::size_t>(std::ceil(kMinSegmentSec * fs));

  // 2. Per segment: POS pulse and a luminance (breathing) trace. Gaps stay
  //    zero in the full-length signals, which keeps every segment at its true
  //    time so a steady rhythm stays in phase across a gap.
  std::vector<double> pulse(tr.size(), 0.0);
  std::vector<double> breath(tr.size(), 0.0);
  bool any = false;
  for (const dsp::Range& seg : tr.segments) {
    if (seg.size() < minSeg) continue;
    any = true;

    // Heart: POS -> remove trend -> band-pass around 0.7-3.5 Hz.
    std::vector<double> h = pos::pulse(&tr.r[seg.begin], &tr.g[seg.begin],
                                       &tr.b[seg.begin], seg.size(), fs);
    dsp::detrendLinear(h);
    dsp::bandpass(h, fs, kHrFilterLowHz, kHrFilterHighHz);
    std::copy(h.begin(), h.end(),
              pulse.begin() + static_cast<std::ptrdiff_t>(seg.begin));

    // Breathing: overall brightness (R+G+B), as a relative change from its
    // mean so the result does not depend on skin tone or exposure. Then
    // remove trend and band-pass around 0.1-0.5 Hz.
    std::vector<double> lum = slice(tr.r, seg);
    double mean = 0;
    for (std::size_t i = 0; i < lum.size(); ++i) {
      lum[i] += tr.g[seg.begin + i] + tr.b[seg.begin + i];
      mean += lum[i];
    }
    mean /= static_cast<double>(lum.size());
    if (mean <= 0) continue;
    for (double& v : lum) v = v / mean - 1.0;
    dsp::detrendLinear(lum);
    dsp::bandpass(lum, fs, kRrFilterLowHz, kRrFilterHighHz);
    std::copy(lum.begin(), lum.end(),
              breath.begin() + static_cast<std::ptrdiff_t>(seg.begin));
  }
  if (!any) return out;

  // 3. Heart rate = strongest frequency of the pulse in 0.7-3.5 Hz.
  {
    const dsp::Spectrum spec = dsp::powerSpectrum(pulse, fs);
    const dsp::Peak peak = dsp::dominantPeak(spec, kHrLowHz, kHrHighHz);
    if (peak.found) {
      out.snr = dsp::snrDb(spec, peak.freqHz, kHrSnrHalfWidthHz, kHrLowHz,
                           kHrHighHz, true);
      out.heartRate.value = peak.freqHz * 60.0;
      out.heartRate.confidence =
          linearConfidence(out.snr, kHrConfZeroDb, kHrConfFullDb);
      out.heartRate.valid = !peak.atEdge &&
                            out.usableSeconds >= kHrMinUsableSec &&
                            out.snr >= kHrSnrThresholdDb;
    }
  }

  // 4. Respiratory rate = strongest frequency of brightness in 0.1-0.5 Hz.
  {
    const dsp::Spectrum spec = dsp::powerSpectrum(breath, fs);
    const dsp::Peak peak = dsp::dominantPeak(spec, kRrLowHz, kRrHighHz);
    if (peak.found) {
      out.respiratorySnr = dsp::snrDb(spec, peak.freqHz, kRrSnrHalfWidthHz,
                                      kRrLowHz, kRrHighHz, false);
      out.respiratoryRate.value = peak.freqHz * 60.0;
      out.respiratoryRate.confidence =
          linearConfidence(out.respiratorySnr, kRrConfZeroDb, kRrConfFullDb);
      out.respiratoryRate.valid = !peak.atEdge &&
                                  out.usableSeconds >= kRrMinUsableSec &&
                                  out.respiratorySnr >= kRrSnrThresholdDb;
    }
  }
  return out;
}

}  // namespace facescan
