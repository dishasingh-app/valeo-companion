// Laptop unit tests for the core. Run: npm run test:core (from the package)
// or sh packages/face-scan/cpp/run-tests.sh (from the app root).

#include <chrono>
#include <cmath>
#include <cstdio>
#include <cstring>
#include <random>
#include <utility>
#include <vector>

#include "facescan/core.h"

static int failures = 0;

#define CHECK(cond)                                              \
  do {                                                           \
    if (!(cond)) {                                               \
      std::printf("FAIL %s:%d  %s\n", __FILE__, __LINE__, #cond); \
      failures++;                                                \
    }                                                            \
  } while (0)

static bool near(double a, double b, double tol) {
  return std::fabs(a - b) <= tol;
}

static void testEmptySession() {
  facescan::ScanSession s;
  auto r = s.result();
  CHECK(r.frames == 0);
  CHECK(r.durationSec == 0);
  CHECK(r.frameRate == 0);
  CHECK(!r.heartRate.valid);
  CHECK(!r.respiratoryRate.valid);
}

static void testFrameRateAndDuration() {
  facescan::ScanSession s;
  for (int i = 0; i <= 300; i++) s.addSample(i / 30.0, 120, 100, 90);
  auto r = s.result();
  CHECK(r.frames == 301);
  CHECK(near(r.durationSec, 10.0, 1e-9));
  CHECK(near(r.frameRate, 30.0, 1e-9));
}

static void testOutOfOrderSamplesIgnored() {
  facescan::ScanSession s;
  s.addSample(1.0, 1, 1, 1);
  s.addSample(1.0, 2, 2, 2);  // same time
  s.addSample(0.5, 3, 3, 3);  // earlier
  s.addSample(2.0, 4, 4, 4);
  CHECK(s.sampleCount() == 2);
}

static void testReset() {
  facescan::ScanSession s;
  s.addSample(0, 1, 1, 1);
  s.addSample(1, 1, 1, 1);
  s.reset();
  CHECK(s.sampleCount() == 0);
  CHECK(s.result().frames == 0);
}

static void testVersion() {
  CHECK(std::strlen(facescan::version()) > 0);
  CHECK(std::strlen(facescan::algorithm()) > 0);
  CHECK(std::strcmp(facescan::version(), "0.2.0") == 0);
  CHECK(std::strcmp(facescan::algorithm(), "pos-v1") == 0);
}

// ---------------------------------------------------------------------------
// Synthetic face traces
// ---------------------------------------------------------------------------

struct Synth {
  double seconds = 30;
  double fps = 30;
  double hrBpm = 72;
  double rrBrpm = 15;
  bool pulse = true;
  bool breathing = true;
  double noise = 0.15;     // Gaussian sensor noise per channel, 0-255 units
  double jitterSec = 0;    // uniform +- jitter on each timestamp
  int dropEvery = 0;       // drop every Nth frame (0 = none)
  double gapStart = -1;    // seconds; one gap [gapStart, gapStart + gapLen)
  double gapLen = 0;
  unsigned seed = 1;
};

// Skin tone ~ (150, 110, 90). The pulse changes each channel by a small
// fraction of its level, strongest in green: relative strengths 0.33 : 0.77 :
// 0.53 (de Haan & van Leest 2014 blood-volume signature), green ~0.3 %.
// A weak second harmonic gives a realistic non-sinusoidal waveform.
// Breathing and lighting drift scale all channels together (brightness).
static facescan::ScanSession makeSession(const Synth& o) {
  const double kPi = 3.14159265358979323846;
  const double base[3] = {150, 110, 90};
  const double pbv[3] = {0.33, 0.77, 0.53};
  const double pulseScale = 0.004;
  const double respRel = 0.005;
  std::mt19937 rng(o.seed);
  std::normal_distribution<double> noise(0.0, 1.0);
  std::uniform_real_distribution<double> jitter(-1.0, 1.0);

  facescan::ScanSession s;
  const int n = static_cast<int>(o.seconds * o.fps) + 1;
  const double phase0 = 0.7 * o.seed;
  for (int i = 0; i < n; i++) {
    const double nominal = i / o.fps;
    const double t = nominal + (i > 0 ? o.jitterSec * jitter(rng) : 0.0);
    double c[3];
    const double fh = o.hrBpm / 60.0;
    const double p = o.pulse ? std::sin(2 * kPi * fh * t + phase0) +
                                   0.3 * std::sin(4 * kPi * fh * t + 0.5)
                             : 0.0;
    const double resp =
        o.breathing ? respRel * std::sin(2 * kPi * (o.rrBrpm / 60.0) * t) : 0.0;
    const double drift = 1.0 + 0.05 * t / o.seconds +
                         0.01 * std::sin(2 * kPi * 0.02 * t + 1.0);
    for (int k = 0; k < 3; k++) {
      c[k] = base[k] * drift * (1.0 + pulseScale * pbv[k] * p + resp) +
             o.noise * noise(rng);
    }
    if (o.dropEvery > 0 && i > 0 && i % o.dropEvery == 0) continue;
    if (o.gapStart >= 0 && nominal >= o.gapStart &&
        nominal < o.gapStart + o.gapLen) {
      continue;
    }
    s.addSample(t, c[0], c[1], c[2]);
  }
  return s;
}

static void report(const char* name, const facescan::ScanResult& r) {
  std::printf(
      "  %-26s HR %6.2f (%s, conf %.2f, snr %5.1f dB)  RR %5.2f (%s, conf "
      "%.2f, snr %5.1f dB)  usable %.2f s\n",
      name, r.heartRate.value, r.heartRate.valid ? "valid" : "INVALID",
      r.heartRate.confidence, r.snr, r.respiratoryRate.value,
      r.respiratoryRate.valid ? "valid" : "INVALID",
      r.respiratoryRate.confidence, r.respiratorySnr, r.usableSeconds);
}

static facescan::ScanResult run(const char* name, const Synth& o) {
  auto r = makeSession(o).result();
  report(name, r);
  return r;
}

static void testHeartAndBreathing72() {
  Synth o;
  auto r = run("30s 30fps HR72 RR15", o);
  CHECK(r.heartRate.valid);
  CHECK(near(r.heartRate.value, 72, 1.5));
  CHECK(r.heartRate.confidence > 0.5);
  CHECK(r.respiratoryRate.valid);
  CHECK(near(r.respiratoryRate.value, 15, 1.5));
  CHECK(near(r.usableSeconds, 30, 0.05));
}

static void testHeartRateRange() {
  const double rates[] = {50, 150};
  for (double hr : rates) {
    Synth o;
    o.hrBpm = hr;
    char name[32];
    std::snprintf(name, sizeof name, "HR%.0f", hr);
    auto r = run(name, o);
    CHECK(r.heartRate.valid);
    CHECK(near(r.heartRate.value, hr, 1.5));
  }
}

static void testJitterAndFrameRates() {
  const double fpsList[] = {24, 30, 60};
  for (double fps : fpsList) {
    Synth o;
    o.fps = fps;
    o.jitterSec = 0.005;
    o.hrBpm = 84;
    o.rrBrpm = 12;
    char name[40];
    std::snprintf(name, sizeof name, "%.0ffps +-5ms HR84 RR12", fps);
    auto r = run(name, o);
    CHECK(near(r.frameRate, fps, 0.5));
    CHECK(r.heartRate.valid);
    CHECK(near(r.heartRate.value, 84, 1.5));
    CHECK(r.respiratoryRate.valid);
    CHECK(near(r.respiratoryRate.value, 12, 1.5));
  }
}

static void testDroppedFramesAndGap() {
  Synth o;
  o.dropEvery = 37;
  o.gapStart = 12.0;
  o.gapLen = 1.0;
  auto r = run("drops + 1s gap", o);
  // The gap removes 1 s of frames; the interval spanning it is ~1.03 s.
  CHECK(near(r.durationSec, 30, 0.05));
  CHECK(near(r.usableSeconds, 30 - 1.0, 0.1));
  CHECK(r.usableSeconds < r.durationSec - 0.9);
  CHECK(r.heartRate.valid);
  CHECK(near(r.heartRate.value, 72, 1.5));
  CHECK(r.respiratoryRate.valid);
  CHECK(near(r.respiratoryRate.value, 15, 1.5));

  // Dropped single frames (33-67 ms holes) are not gaps.
  Synth d;
  d.dropEvery = 5;
  auto r2 = run("every 5th frame dropped", d);
  CHECK(near(r2.usableSeconds, r2.durationSec, 1e-9));
  CHECK(r2.heartRate.valid);
  CHECK(near(r2.heartRate.value, 72, 1.5));
}

static void testShortScans() {
  Synth o;
  o.seconds = 8;
  auto r = run("8 s", o);
  CHECK(!r.heartRate.valid);
  CHECK(!r.respiratoryRate.valid);

  o.seconds = 15;
  r = run("15 s", o);
  CHECK(r.heartRate.valid);
  CHECK(near(r.heartRate.value, 72, 1.5));
  CHECK(!r.respiratoryRate.valid);
}

static void testPureNoiseIsInvalid() {
  // No pulse (breathing/drift still present): HR must never be reported.
  const double lengths[] = {10, 20, 30, 60};
  for (double sec : lengths) {
    for (unsigned seed = 1; seed <= 10; seed++) {
      Synth o;
      o.seconds = sec;
      o.pulse = false;
      o.seed = seed;
      auto r = makeSession(o).result();
      if (seed == 1) {
        char name[32];
        std::snprintf(name, sizeof name, "noise %.0f s", sec);
        report(name, r);
      }
      CHECK(!r.heartRate.valid);
      CHECK(r.heartRate.confidence < 0.4);
    }
  }
  // Neither pulse nor breathing: both invalid.
  for (unsigned seed = 1; seed <= 10; seed++) {
    Synth o;
    o.pulse = false;
    o.breathing = false;
    o.seed = seed;
    auto r = makeSession(o).result();
    if (seed == 1) report("noise only, no breathing", r);
    CHECK(!r.heartRate.valid);
    CHECK(!r.respiratoryRate.valid);
  }
}

static void testPerformance60s() {
  Synth o;
  o.seconds = 60;
  auto s = makeSession(o);
  auto r = s.result();
  CHECK(r.heartRate.valid);
  CHECK(near(r.heartRate.value, 72, 1.5));
  CHECK(r.respiratoryRate.valid);
  CHECK(near(r.respiratoryRate.value, 15, 1.5));

  const int reps = 20;
  const auto t0 = std::chrono::steady_clock::now();
  for (int i = 0; i < reps; i++) r = s.result();
  const auto t1 = std::chrono::steady_clock::now();
  const double ms =
      std::chrono::duration<double, std::milli>(t1 - t0).count() / reps;
  std::printf("  result() on 60 s x 30 fps: %.2f ms (-O1 + ASan/UBSan build)\n",
              ms);
}

static void testPollingWhileScanning() {
  // Like the app: result() about once per second while frames arrive,
  // including the first second (too few samples for any analysis).
  facescan::ScanSession s;
  std::mt19937 rng(3);
  std::normal_distribution<double> n(0, 1);
  for (int i = 0; i < 12 * 30; i++) {
    s.addSample(i / 30.0, 150 + n(rng), 110 + n(rng), 90 + n(rng));
    if (i % 30 == 0 || i < 5) {
      auto r = s.result();
      CHECK(std::isfinite(r.snr));
      CHECK(std::isfinite(r.respiratorySnr));
      CHECK(std::isfinite(r.heartRate.value));
      CHECK(std::isfinite(r.respiratoryRate.value));
      CHECK(r.heartRate.confidence >= 0 && r.heartRate.confidence <= 1);
      CHECK(r.respiratoryRate.confidence >= 0 &&
            r.respiratoryRate.confidence <= 1);
    }
  }
  // Degenerate input: all-zero colour (e.g. lens covered).
  facescan::ScanSession z;
  for (int i = 0; i < 400; i++) z.addSample(i / 30.0, 0, 0, 0);
  auto rz = z.result();
  CHECK(!rz.heartRate.valid);
  CHECK(!rz.respiratoryRate.valid);
}

int main() {
  testEmptySession();
  testFrameRateAndDuration();
  testOutOfOrderSamplesIgnored();
  testReset();
  testVersion();
  testHeartAndBreathing72();
  testHeartRateRange();
  testJitterAndFrameRates();
  testDroppedFramesAndGap();
  testShortScans();
  testPureNoiseIsInvalid();
  testPerformance60s();
  testPollingWhileScanning();
  if (failures == 0) std::printf("core tests: all passed\n");
  return failures == 0 ? 0 : 1;
}
