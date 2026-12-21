#include "dsp.h"

#include <algorithm>
#include <cmath>
#include <complex>

namespace facescan {
namespace dsp {

namespace {

constexpr double kPi = 3.14159265358979323846;

/** Smallest power of two >= n. */
std::size_t nextPow2(std::size_t n) {
  std::size_t p = 1;
  while (p < n) p <<= 1;
  return p;
}

/**
 * In-place radix-2 FFT (Cooley-Tukey). a.size() must be a power of two.
 * Step 1 reorders the input by bit-reversed index; step 2 combines pairs of
 * ever larger sub-transforms ("butterflies").
 */
void fft(std::vector<std::complex<double>>& a) {
  const std::size_t n = a.size();
  for (std::size_t i = 1, j = 0; i < n; ++i) {
    std::size_t bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) std::swap(a[i], a[j]);
  }
  for (std::size_t len = 2; len <= n; len <<= 1) {
    const double ang = -2.0 * kPi / static_cast<double>(len);
    const std::complex<double> wlen(std::cos(ang), std::sin(ang));
    for (std::size_t i = 0; i < n; i += len) {
      std::complex<double> w(1.0, 0.0);
      for (std::size_t k = 0; k < len / 2; ++k) {
        const std::complex<double> u = a[i + k];
        const std::complex<double> v = a[i + k + len / 2] * w;
        a[i + k] = u + v;
        a[i + k + len / 2] = u - v;
        w *= wlen;
      }
    }
  }
}

/** One 2nd-order IIR section ("biquad"), coefficients normalised by a0. */
struct Biquad {
  double b0 = 1, b1 = 0, b2 = 0, a1 = 0, a2 = 0;

  // Low/high-pass section with quality factor q, from the RBJ Audio EQ
  // Cookbook.
  static Biquad make(double fs, double fc, double q, bool highPass) {
    const double w0 = 2.0 * kPi * fc / fs;
    const double c = std::cos(w0);
    const double alpha = std::sin(w0) / (2.0 * q);
    const double a0 = 1.0 + alpha;
    Biquad f;
    if (highPass) {
      f.b0 = (1.0 + c) / 2.0 / a0;
      f.b1 = -(1.0 + c) / a0;
      f.b2 = (1.0 + c) / 2.0 / a0;
    } else {
      f.b0 = (1.0 - c) / 2.0 / a0;
      f.b1 = (1.0 - c) / a0;
      f.b2 = (1.0 - c) / 2.0 / a0;
    }
    f.a1 = -2.0 * c / a0;
    f.a2 = (1.0 - alpha) / a0;
    return f;
  }

  // Runs the filter over x in place, starting from rest.
  void run(std::vector<double>& x) const {
    double x1 = 0, x2 = 0, y1 = 0, y2 = 0;
    for (double& v : x) {
      const double y = b0 * v + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
      x2 = x1;
      x1 = v;
      y2 = y1;
      y1 = y;
      v = y;
    }
  }
};

// A 4th-order Butterworth filter is two biquads in a row with
// Q = 1 / (2 cos(pi/8)) and 1 / (2 cos(3 pi/8)). Butterworth = as flat as
// possible in the pass band; 4th order = falls off at 24 dB per octave.
constexpr double kButter4Q[2] = {0.54119610014619698, 1.3065629648763766};

}  // namespace

UniformTrace resample(const std::vector<Sample>& s, double fs,
                      double maxGapSec) {
  UniformTrace out;
  out.fs = fs;
  if (s.size() < 2 || fs <= 0) return out;
  out.t0 = s.front().t;
  const double duration = s.back().t - s.front().t;
  const std::size_t n = static_cast<std::size_t>(std::floor(duration * fs)) + 1;
  out.r.resize(n);
  out.g.resize(n);
  out.b.resize(n);

  // Walk the grid and the samples together. For grid time t find the two
  // frames around it (s[i] <= t <= s[i+1]) and blend them linearly.
  std::size_t i = 0;
  bool inRun = false;
  Range run;
  for (std::size_t k = 0; k < n; ++k) {
    const double t = out.t0 + static_cast<double>(k) / fs;
    while (i + 2 < s.size() && s[i + 1].t < t) ++i;
    const Sample& a = s[i];
    const Sample& b = s[i + 1];
    const double dt = b.t - a.t;
    const double w = std::clamp((t - a.t) / dt, 0.0, 1.0);
    out.r[k] = a.r + w * (b.r - a.r);
    out.g[k] = a.g + w * (b.g - a.g);
    out.b[k] = a.b + w * (b.b - a.b);

    // A grid point strictly inside a long gap is a guess, not a measurement.
    const bool usable = dt <= maxGapSec || t <= a.t || t >= b.t;
    if (usable && !inRun) {
      run.begin = k;
      inRun = true;
    } else if (!usable && inRun) {
      run.end = k;
      out.segments.push_back(run);
      inRun = false;
    }
  }
  if (inRun) {
    run.end = n;
    out.segments.push_back(run);
  }
  return out;
}

double usableSeconds(const std::vector<Sample>& s, double maxGapSec) {
  if (s.size() < 2) return 0;
  double total = s.back().t - s.front().t;
  for (std::size_t i = 1; i < s.size(); ++i) {
    const double dt = s[i].t - s[i - 1].t;
    if (dt > maxGapSec) total -= dt;
  }
  return std::max(0.0, total);
}

void detrendLinear(std::vector<double>& x) {
  const std::size_t n = x.size();
  if (n < 2) return;
  // Least-squares line y = a + b*(i - mean_i).
  const double mi = (static_cast<double>(n) - 1.0) / 2.0;
  double my = 0;
  for (double v : x) my += v;
  my /= static_cast<double>(n);
  double sxy = 0, sxx = 0;
  for (std::size_t i = 0; i < n; ++i) {
    const double di = static_cast<double>(i) - mi;
    sxy += di * (x[i] - my);
    sxx += di * di;
  }
  const double slope = sxy / sxx;
  for (std::size_t i = 0; i < n; ++i) {
    x[i] -= my + slope * (static_cast<double>(i) - mi);
  }
}

void bandpass(std::vector<double>& x, double fs, double lowHz, double highHz) {
  const std::size_t n = x.size();
  if (n < 4) return;
  const Biquad stages[4] = {
      Biquad::make(fs, lowHz, kButter4Q[0], true),
      Biquad::make(fs, lowHz, kButter4Q[1], true),
      Biquad::make(fs, highHz, kButter4Q[0], false),
      Biquad::make(fs, highHz, kButter4Q[1], false),
  };

  // Mirror-pad by about two periods of the low corner frequency, so the
  // filter's start-up wobble ("transient") lands in the padding.
  const std::size_t pad =
      std::min(n - 1, static_cast<std::size_t>(std::ceil(2.0 * fs / lowHz)));
  std::vector<double> y;
  y.reserve(n + 2 * pad);
  for (std::size_t k = pad; k >= 1; --k) y.push_back(2.0 * x[0] - x[k]);
  y.insert(y.end(), x.begin(), x.end());
  for (std::size_t k = 1; k <= pad; ++k) {
    y.push_back(2.0 * x[n - 1] - x[n - 1 - k]);
  }

  // Forward pass, then the same filters over the time-reversed signal.
  for (const Biquad& f : stages) f.run(y);
  std::reverse(y.begin(), y.end());
  for (const Biquad& f : stages) f.run(y);
  std::reverse(y.begin(), y.end());

  std::copy(y.begin() + static_cast<std::ptrdiff_t>(pad),
            y.begin() + static_cast<std::ptrdiff_t>(pad + n), x.begin());
}

Spectrum powerSpectrum(const std::vector<double>& x, double fs,
                       std::size_t minNfft) {
  Spectrum out;
  const std::size_t n = x.size();
  if (n < 2 || fs <= 0) return out;
  const std::size_t nfft = nextPow2(std::max(minNfft, 4 * n));
  std::vector<std::complex<double>> buf(nfft, std::complex<double>(0, 0));
  for (std::size_t i = 0; i < n; ++i) {
    const double w = 0.5 - 0.5 * std::cos(2.0 * kPi * static_cast<double>(i) /
                                          static_cast<double>(n - 1));
    buf[i] = std::complex<double>(x[i] * w, 0.0);
  }
  fft(buf);
  out.binHz = fs / static_cast<double>(nfft);
  out.power.resize(nfft / 2 + 1);
  for (std::size_t k = 0; k < out.power.size(); ++k) {
    out.power[k] = std::norm(buf[k]);
  }
  return out;
}

Peak dominantPeak(const Spectrum& s, double lowHz, double highHz) {
  Peak p;
  if (s.power.size() < 3 || s.binHz <= 0) return p;
  const std::size_t lo = std::max<std::size_t>(
      1, static_cast<std::size_t>(std::ceil(lowHz / s.binHz)));
  const std::size_t hi =
      std::min(s.power.size() - 2,
               static_cast<std::size_t>(std::floor(highHz / s.binHz)));
  if (lo >= hi) return p;
  std::size_t k = lo;
  for (std::size_t i = lo; i <= hi; ++i) {
    if (s.power[i] > s.power[k]) k = i;
  }
  if (!(s.power[k] > 0)) return p;
  p.found = true;
  // If the band's strongest bin is its first/last one and the spectrum keeps
  // rising beyond the band, the real peak lies outside the band.
  p.atEdge = (k == lo && s.power[k - 1] >= s.power[k]) ||
             (k == hi && s.power[k + 1] >= s.power[k]);

  // Parabola through log-power at k-1, k, k+1. The vertex offset (in bins) is
  // 0.5 * (a - c) / (a - 2b + c). A Hann-window peak is close to a Gaussian,
  // whose logarithm is exactly a parabola, so this is very accurate.
  const double tiny = 1e-300;
  const double a = std::log(s.power[k - 1] + tiny);
  const double b = std::log(s.power[k] + tiny);
  const double c = std::log(s.power[k + 1] + tiny);
  const double denom = a - 2.0 * b + c;
  double delta = denom < 0 ? 0.5 * (a - c) / denom : 0.0;
  delta = std::clamp(delta, -0.5, 0.5);
  p.freqHz = (static_cast<double>(k) + delta) * s.binHz;
  return p;
}

double snrDb(const Spectrum& s, double f0, double halfWidthHz, double lowHz,
             double highHz, bool withHarmonic) {
  double signal = 0, noise = 0;
  for (std::size_t k = 0; k < s.power.size(); ++k) {
    const double f = static_cast<double>(k) * s.binHz;
    if (f < lowHz || f > highHz) continue;
    const bool nearF0 = std::fabs(f - f0) <= halfWidthHz;
    const bool nearHarmonic =
        withHarmonic && std::fabs(f - 2.0 * f0) <= halfWidthHz;
    const bool nearPeak = nearF0 || nearHarmonic;
    (nearPeak ? signal : noise) += s.power[k];
  }
  if (signal <= 0) return -100.0;
  if (noise <= 0) return 100.0;
  return 10.0 * std::log10(signal / noise);
}

}  // namespace dsp
}  // namespace facescan
