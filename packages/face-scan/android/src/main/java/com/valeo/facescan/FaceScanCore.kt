package com.valeo.facescan

/**
 * Kotlin handle on one C++ ScanSession (libfacescan.so).
 *
 * Owns native memory: always [close] it, or use `use { }`. Not thread-safe;
 * the camera pipeline (step 5) will feed it from a single analysis thread.
 */
class FaceScanCore : AutoCloseable {

  /** Flat copy of the C++ ScanResult. */
  data class Result(
    val frames: Int,
    val durationSec: Double,
    val frameRate: Double,
    val heartRateValid: Boolean,
    val heartRateBpm: Double,
    val heartRateConfidence: Double,
    val respiratoryRateValid: Boolean,
    val respiratoryRateBrpm: Double,
    val respiratoryRateConfidence: Double,
    val snr: Double,
    val usableSeconds: Double,
  )

  private var handle: Long = nativeCreate()

  fun reset() = nativeReset(checkOpen())

  fun addSample(t: Double, r: Double, g: Double, b: Double) =
    nativeAddSample(checkOpen(), t, r, g, b)

  fun result(): Result {
    val v = nativeResult(checkOpen())
    return Result(
      frames = v[RESULT_FRAMES].toInt(),
      durationSec = v[RESULT_DURATION],
      frameRate = v[RESULT_FRAME_RATE],
      heartRateValid = v[RESULT_HR_VALID] != 0.0,
      heartRateBpm = v[RESULT_HR_VALUE],
      heartRateConfidence = v[RESULT_HR_CONFIDENCE],
      respiratoryRateValid = v[RESULT_RR_VALID] != 0.0,
      respiratoryRateBrpm = v[RESULT_RR_VALUE],
      respiratoryRateConfidence = v[RESULT_RR_CONFIDENCE],
      snr = v[RESULT_SNR],
      usableSeconds = v[RESULT_USABLE],
    )
  }

  override fun close() {
    if (handle != 0L) {
      nativeDestroy(handle)
      handle = 0L
    }
  }

  private fun checkOpen(): Long {
    check(handle != 0L) { "FaceScanCore used after close()" }
    return handle
  }

  companion object {
    init {
      System.loadLibrary("facescan")
    }

    val version: String get() = nativeVersion()
    val algorithm: String get() = nativeAlgorithm()

    // Indices into nativeResult(); must match facescan_jni.cpp.
    private const val RESULT_FRAMES = 0
    private const val RESULT_DURATION = 1
    private const val RESULT_FRAME_RATE = 2
    private const val RESULT_HR_VALID = 3
    private const val RESULT_HR_VALUE = 4
    private const val RESULT_HR_CONFIDENCE = 5
    private const val RESULT_RR_VALID = 6
    private const val RESULT_RR_VALUE = 7
    private const val RESULT_RR_CONFIDENCE = 8
    private const val RESULT_SNR = 9
    private const val RESULT_USABLE = 10

    @JvmStatic private external fun nativeVersion(): String
    @JvmStatic private external fun nativeAlgorithm(): String
    @JvmStatic private external fun nativeCreate(): Long
    @JvmStatic private external fun nativeDestroy(handle: Long)
    @JvmStatic private external fun nativeReset(handle: Long)
    @JvmStatic private external fun nativeAddSample(
      handle: Long, t: Double, r: Double, g: Double, b: Double,
    )
    @JvmStatic private external fun nativeResult(handle: Long): DoubleArray
  }
}
