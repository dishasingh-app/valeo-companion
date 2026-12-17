// JNI glue between FaceScanCore.kt and the C++ core. Keep this file thin:
// convert types and forward, no signal processing here.

#include <jni.h>

#include "facescan/core.h"

namespace {

facescan::ScanSession* session(jlong handle) {
  return reinterpret_cast<facescan::ScanSession*>(handle);
}

// Must match FaceScanCore.RESULT_* indices in Kotlin.
constexpr int kResultSize = 11;

}  // namespace

extern "C" {

JNIEXPORT jstring JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeVersion(JNIEnv* env, jclass) {
  return env->NewStringUTF(facescan::version());
}

JNIEXPORT jstring JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeAlgorithm(JNIEnv* env, jclass) {
  return env->NewStringUTF(facescan::algorithm());
}

JNIEXPORT jlong JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeCreate(JNIEnv*, jclass) {
  return reinterpret_cast<jlong>(new facescan::ScanSession());
}

JNIEXPORT void JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeDestroy(JNIEnv*, jclass,
                                                   jlong handle) {
  delete session(handle);
}

JNIEXPORT void JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeReset(JNIEnv*, jclass,
                                                 jlong handle) {
  session(handle)->reset();
}

JNIEXPORT void JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeAddSample(JNIEnv*, jclass,
                                                     jlong handle, jdouble t,
                                                     jdouble r, jdouble g,
                                                     jdouble b) {
  session(handle)->addSample(t, r, g, b);
}

JNIEXPORT jdoubleArray JNICALL
Java_com_valeo_facescan_FaceScanCore_nativeResult(JNIEnv* env, jclass,
                                                  jlong handle) {
  const facescan::ScanResult r = session(handle)->result();
  const jdouble values[kResultSize] = {
      static_cast<jdouble>(r.frames),
      r.durationSec,
      r.frameRate,
      r.heartRate.valid ? 1.0 : 0.0,
      r.heartRate.value,
      r.heartRate.confidence,
      r.respiratoryRate.valid ? 1.0 : 0.0,
      r.respiratoryRate.value,
      r.respiratoryRate.confidence,
      r.snr,
      r.usableSeconds,
  };
  jdoubleArray out = env->NewDoubleArray(kResultSize);
  if (out != nullptr) env->SetDoubleArrayRegion(out, 0, kResultSize, values);
  return out;
}

}  // extern "C"
