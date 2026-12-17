#include "facescan/core.h"

namespace facescan {

const char* version() { return "0.1.0"; }

const char* algorithm() { return "none"; }

void ScanSession::reset() { samples_.clear(); }

void ScanSession::addSample(double t, double r, double g, double b) {
  if (!samples_.empty() && t <= samples_.back().t) return;
  samples_.push_back({t, r, g, b});
}

ScanResult ScanSession::result() const {
  ScanResult out;
  out.frames = static_cast<int>(samples_.size());
  if (samples_.size() >= 2) {
    out.durationSec = samples_.back().t - samples_.front().t;
    if (out.durationSec > 0) {
      out.frameRate = (samples_.size() - 1) / out.durationSec;
    }
  }
  // Step 6: POS + band-pass + FFT fill heartRate, respiratoryRate, snr and
  // usableSeconds. Until then every vital stays invalid.
  return out;
}

}  // namespace facescan
