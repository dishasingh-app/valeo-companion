// Face-scan core: platform-independent signal processing.
//
// Android (JNI) and iOS (Swift, Phase 3) feed it one sample per camera frame,
// the mean R, G, B of the skin regions, and read back a ScanResult. It never
// sees an image. Plain C++17, no dependencies, so it also builds on a laptop
// for unit tests (cpp/run-tests.sh).

#pragma once

#include <cstddef>
#include <vector>

namespace facescan {

/** Version of the core; bump when results can change for the same input. */
const char* version();

/** Name of the algorithm the core runs ("pos-v1"). */
const char* algorithm();

struct Sample {
  double t;  // seconds, monotonic
  double r;  // mean skin colour, 0-255
  double g;
  double b;
};

struct Vital {
  bool valid = false;
  double value = 0;       // bpm or breaths per minute
  double confidence = 0;  // 0..1
};

struct ScanResult {
  int frames = 0;
  double durationSec = 0;
  double frameRate = 0;
  Vital heartRate;
  Vital respiratoryRate;
  double snr = 0;             // heart-rate SNR in dB (de Haan & Jeanne 2013)
  double usableSeconds = 0;   // durationSec minus frame gaps > 0.5 s
  double respiratorySnr = 0;  // breathing-band SNR in dB (added in 0.2.0)
};

/** One scan. Not thread-safe: call from one thread at a time. */
class ScanSession {
 public:
  void reset();

  /** Adds one frame. Samples with t not after the previous one are ignored. */
  void addSample(double t, double r, double g, double b);

  std::size_t sampleCount() const { return samples_.size(); }

  /** Result for everything added so far. Cheap enough to call every second. */
  ScanResult result() const;

 private:
  std::vector<Sample> samples_;
};

}  // namespace facescan
