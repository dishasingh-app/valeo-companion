// Replays a scan trace recorded on the phone (debug builds save one CSV per
// scan under Android/data/<app>/files/scans/) through the core, in several
// variants, so tuning can be checked on a laptop without another scan.
//
//   cpp/tools/replay.sh path/to/scan-*.csv
//
// Columns: t,issue,motion,brightness,r,g,b,fr,fg,fb,lr,lg,lb,rr,rg,rb
// (all skin regions together, then forehead, left cheek, right cheek).

#include <cmath>
#include <cstdio>
#include <cstdlib>
#include <fstream>
#include <sstream>
#include <string>
#include <vector>

#include "facescan/core.h"

namespace {

struct Row {
  double t = 0;
  std::string issue;
  double motion = 0;
  double rgb[4][3];  // all, forehead, left, right; NaN when missing
};

double num(const std::string& s) {
  return s.empty() ? NAN : std::strtod(s.c_str(), nullptr);
}

std::vector<Row> load(const char* path) {
  std::ifstream in(path);
  std::vector<Row> rows;
  std::string line;
  std::getline(in, line);  // header
  while (std::getline(in, line)) {
    std::vector<std::string> f;
    std::stringstream ss(line);
    std::string cell;
    while (std::getline(ss, cell, ',')) f.push_back(cell);
    while (f.size() < 16) f.emplace_back();
    Row r;
    r.t = num(f[0]);
    r.issue = f[1];
    r.motion = num(f[2]);
    for (int k = 0; k < 4; ++k)
      for (int c = 0; c < 3; ++c) r.rgb[k][c] = num(f[4 + k * 3 + c]);
    rows.push_back(r);
  }
  return rows;
}

void run(const std::vector<Row>& rows, const char* label, int region,
         double maxMotion) {
  facescan::ScanSession s;
  for (const Row& r : rows) {
    const double* c = r.rgb[region];
    if (std::isnan(c[0])) continue;              // no face / no skin here
    if (r.issue == "tooDark") continue;
    if (r.motion > maxMotion) continue;
    s.addSample(r.t, c[0], c[1], c[2]);
  }
  const facescan::ScanResult o = s.result();
  std::printf(
      "%-30s %4d samples %5.1fs usable | HR %6.1f bpm %-5s snr %5.1f dB "
      "conf %.2f | RR %5.1f %-5s snr %5.1f dB\n",
      label, o.frames, o.usableSeconds, o.heartRate.value,
      o.heartRate.valid ? "valid" : "-", o.snr, o.heartRate.confidence,
      o.respiratoryRate.value, o.respiratoryRate.valid ? "valid" : "-",
      o.respiratorySnr);
}

}  // namespace

int main(int argc, char** argv) {
  for (int i = 1; i < argc; ++i) {
    const std::vector<Row> rows = load(argv[i]);
    std::printf("\n%s: %zu frames\n", argv[i], rows.size());
    const char* names[4] = {"all regions", "forehead", "left cheek",
                            "right cheek"};
    const double limits[3] = {0.2, 0.5, 1e9};
    const char* limitNames[3] = {"motion<=0.2 (app)", "motion<=0.5",
                                 "no motion limit"};
    for (int k = 0; k < 4; ++k)
      for (int l = 0; l < 3; ++l) {
        char label[64];
        std::snprintf(label, sizeof label, "%s, %s", names[k], limitNames[l]);
        run(rows, label, k, limits[l]);
      }
  }
  return 0;
}
