// POS ("Plane-Orthogonal-to-Skin") pulse extraction.
// Wang, den Brinker, Stuijk, de Haan, "Algorithmic Principles of Remote PPG",
// IEEE TBME 2017. Internal header, not part of the public API.

#pragma once

#include <cstddef>
#include <vector>

namespace facescan {
namespace pos {

/** Default sliding-window length from the paper (about one heartbeat+). */
constexpr double kWindowSec = 1.6;

/**
 * Turns evenly sampled mean skin colour (r, g, b, n samples at fs Hz) into a
 * 1-D pulse signal of n samples. Returns all zeros if n is shorter than one
 * window or a channel is not positive.
 */
std::vector<double> pulse(const double* r, const double* g, const double* b,
                          std::size_t n, double fs,
                          double windowSec = kWindowSec);

}  // namespace pos
}  // namespace facescan
