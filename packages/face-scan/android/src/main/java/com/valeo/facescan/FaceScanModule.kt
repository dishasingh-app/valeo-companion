package com.valeo.facescan

import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import java.util.concurrent.Executors

/**
 * React Native bridge for the face-scan core.
 *
 * Scaffold: exposes the core's version and runs recorded traces through it.
 * The camera view (FaceScanView) arrives in Phase 1 step 3.
 */
@ReactModule(name = NativeFaceScanSpec.NAME)
class FaceScanModule(context: ReactApplicationContext) : NativeFaceScanSpec(context) {

  // Analysis is kept off the JS thread; one at a time is enough.
  private val worker = Executors.newSingleThreadExecutor { r ->
    Thread(r, "FaceScan-analyze")
  }

  override fun invalidate() {
    worker.shutdownNow()
    super.invalidate()
  }

  override fun getInfo(): WritableMap = Arguments.createMap().apply {
    putString("coreVersion", FaceScanCore.version)
    putString("algorithm", FaceScanCore.algorithm)
  }

  override fun analyzeTrace(
    t: ReadableArray,
    r: ReadableArray,
    g: ReadableArray,
    b: ReadableArray,
    promise: Promise,
  ) {
    val n = t.size()
    if (r.size() != n || g.size() != n || b.size() != n) {
      promise.reject("E_ARG", "t, r, g and b must have the same length")
      return
    }
    // Copy out of the ReadableArrays here; they belong to the calling thread.
    val ts = DoubleArray(n) { t.getDouble(it) }
    val rs = DoubleArray(n) { r.getDouble(it) }
    val gs = DoubleArray(n) { g.getDouble(it) }
    val bs = DoubleArray(n) { b.getDouble(it) }

    worker.execute {
      try {
        val result = FaceScanCore().use { core ->
          for (i in 0 until n) core.addSample(ts[i], rs[i], gs[i], bs[i])
          core.result()
        }
        promise.resolve(result.toMap())
      } catch (e: Throwable) {
        promise.reject("E_CORE", e.message ?: "face-scan core failed", e)
      }
    }
  }

  private fun FaceScanCore.Result.toMap(): WritableMap = Arguments.createMap().apply {
    putInt("frames", frames)
    putDouble("durationSec", durationSec)
    putDouble("frameRate", frameRate)
    putBoolean("heartRateValid", heartRateValid)
    putDouble("heartRateBpm", heartRateBpm)
    putDouble("heartRateConfidence", heartRateConfidence)
    putBoolean("respiratoryRateValid", respiratoryRateValid)
    putDouble("respiratoryRateBrpm", respiratoryRateBrpm)
    putDouble("respiratoryRateConfidence", respiratoryRateConfidence)
    putDouble("snr", snr)
    putDouble("usableSeconds", usableSeconds)
  }
}
