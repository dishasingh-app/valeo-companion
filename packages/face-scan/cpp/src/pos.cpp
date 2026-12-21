#include "pos.h"

#include <cmath>

namespace facescan {
namespace pos {

// Why POS works, in short: each heartbeat changes skin colour very slightly,
// mostly in green, in a fixed direction in RGB space. Lighting changes and
// motion mostly scale all three channels together. After dividing each
// channel by its recent mean ("temporal normalisation"), an overall brightness
// change becomes the direction [1,1,1]. Projecting onto two axes that are both
// orthogonal to [1,1,1] removes it, and mixing the two projections with the
// ratio of their standard deviations ("alpha tuning") cancels the remaining
// distortion while keeping the pulse.
std::vector<double> pulse(const double* r, const double* g, const double* b,
                          std::size_t n, double fs, double windowSec) {
  std::vector<double> h(n, 0.0);
  const std::size_t l = static_cast<std::size_t>(std::ceil(windowSec * fs));
  if (l < 2 || n < l) return h;

  std::vector<double> s1(l), s2(l);
  const double invL = 1.0 / static_cast<double>(l);

  // Slide a window of l samples one sample at a time.
  for (std::size_t m = 0; m + l <= n; ++m) {
    // 1. Temporal normalisation: divide each channel by its mean in the window.
    double mr = 0, mg = 0, mb = 0;
    for (std::size_t k = 0; k < l; ++k) {
      mr += r[m + k];
      mg += g[m + k];
      mb += b[m + k];
    }
    mr *= invL;
    mg *= invL;
    mb *= invL;
    if (!(mr > 0 && mg > 0 && mb > 0)) continue;

    // 2. Projection onto the plane orthogonal to skin tone:
    //    P = [[0, 1, -1], [-2, 1, 1]]  ->  S1 = G - B,  S2 = -2R + G + B.
    double m1 = 0, m2 = 0;
    for (std::size_t k = 0; k < l; ++k) {
      const double cr = r[m + k] / mr;
      const double cg = g[m + k] / mg;
      const double cb = b[m + k] / mb;
      s1[k] = cg - cb;
      s2[k] = -2.0 * cr + cg + cb;
      m1 += s1[k];
      m2 += s2[k];
    }
    m1 *= invL;
    m2 *= invL;

    // 3. Alpha tuning: h = S1 + (std(S1) / std(S2)) * S2.
    double v1 = 0, v2 = 0;
    for (std::size_t k = 0; k < l; ++k) {
      v1 += (s1[k] - m1) * (s1[k] - m1);
      v2 += (s2[k] - m2) * (s2[k] - m2);
    }
    const double alpha = v2 > 1e-24 ? std::sqrt(v1 / v2) : 0.0;

    // 4. Overlap-add the zero-mean window result into the output.
    double mh = 0;
    for (std::size_t k = 0; k < l; ++k) {
      s1[k] += alpha * s2[k];  // reuse s1 as h for this window
      mh += s1[k];
    }
    mh *= invL;
    for (std::size_t k = 0; k < l; ++k) h[m + k] += s1[k] - mh;
  }
  return h;
}

}  // namespace pos
}  // namespace facescan
