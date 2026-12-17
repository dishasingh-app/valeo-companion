// Laptop unit tests for the core. Run: npm run test:core (from the package)
// or sh packages/face-scan/cpp/run-tests.sh (from the app root).

#include <cmath>
#include <cstdio>
#include <cstring>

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
}

int main() {
  testEmptySession();
  testFrameRateAndDuration();
  testOutOfOrderSamplesIgnored();
  testReset();
  testVersion();
  if (failures == 0) std::printf("core tests: all passed\n");
  return failures == 0 ? 0 : 1;
}
