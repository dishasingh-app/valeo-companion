// Small, dependency-free signal-processing toolbox used by the face-scan core.
//
// Internal header: not part of the public API (include/facescan/core.h).
// Everything here works on plain std::vector<double> sampled at a fixed rate.

#pragma once

#include <cstddef>
#include <vector>

#include "facescan/core.h"

namespace facescan {
namespace dsp {

/** A run of consecutive usable grid points: indices [begin, end). */
struct Range {
  std::size_t begin = 0;
  std::size_t end = 0;
  std::size_t size() const { return end - begin; }
};

/**
 * The camera trace re-sampled onto an even time grid t0, t0 + 1/fs, ...
 *
 * Cameras deliver frames at uneven times (jitter, variable fps, dropped
 * frames). Most DSP assumes evenly spaced samples, so we first rebuild the
 * colour trace at exactly fs samples per second by linear interpolation.
 * Grid points that fall inside a gap (no frame for > maxGap seconds) are not
 * trustworthy; `segments` lists the usable runs between such gaps.
 */
struct UniformTrace {
  double fs = 0;
  double t0 = 0;
  std::vector<double> r, g, b;
  std::vector<Range> segments;
  std::size_t size() const { return g.size(); }
};

UniformTrace resample(const std::vector<Sample>& samples, double fs,
                      double maxGapSec);

/** Duration covered by samples, minus every frame-to-frame gap > maxGapSec. */
double usableSeconds(const std::vector<Sample>& samples, double maxGapSec);

/**
 * Removes the best-fit straight line (least squares) from x. Slow lighting
 * drift looks like a huge very-low-frequency component; removing it first
 * keeps it from leaking into the bands we care about.
 */
void detrendLinear(std::vector<double>& x);

/**
 * Zero-phase band-pass between the corner frequencies lowHz and highHz.
 * A 4th-order Butterworth high-pass and low-pass (each built from two
 * "biquad" IIR sections) are run forwards and then backwards over the signal
 * ("filtfilt"), which cancels the time shift a one-way filter would add and
 * doubles the attenuation. The ends are padded with a mirror image of the
 * signal so the filter settles before the real data starts.
 * Note: at the corners themselves the response is down 6 dB, so callers put
 * the corners a little outside the band they want to keep intact.
 */
void bandpass(std::vector<double>& x, double fs, double lowHz, double highHz);

/** Power spectrum |X(f)|^2 of a real signal, on bins 0, binHz, 2*binHz, ... */
struct Spectrum {
  double binHz = 0;
  std::vector<double> power;  // bins 0 .. nfft/2
};

/**
 * Hann-windowed, zero-padded FFT power spectrum.
 * - The Hann window tapers the ends to zero so the abrupt start/stop of the
 *   recording does not smear energy across all frequencies ("leakage").
 * - Zero-padding to at least minNfft points (and >= 4x the length) does not
 *   add information but samples the spectrum more finely, which makes the
 *   peak interpolation below accurate.
 */
Spectrum powerSpectrum(const std::vector<double>& x, double fs,
                       std::size_t minNfft = 4096);

struct Peak {
  bool found = false;
  double freqHz = 0;    // interpolated peak frequency
  bool atEdge = false;  // spectrum still rising at the band edge: true peak
                        // is outside the band
};

/**
 * Strongest frequency in [lowHz, highHz]. The true peak usually lies between
 * two bins; fitting a parabola through the log-power of the top bin and its
 * two neighbours locates it to a small fraction of a bin.
 */
Peak dominantPeak(const Spectrum& s, double lowHz, double highHz);

/**
 * Signal-to-noise ratio in dB, in the style of de Haan & Jeanne (2013):
 * power within +-halfWidthHz of f0 (and of 2*f0 if withHarmonic) divided by
 * the power in the rest of [lowHz, highHz]. Only bins inside the band count.
 */
double snrDb(const Spectrum& s, double f0, double halfWidthHz, double lowHz,
             double highHz, bool withHarmonic);

}  // namespace dsp
}  // namespace facescan
