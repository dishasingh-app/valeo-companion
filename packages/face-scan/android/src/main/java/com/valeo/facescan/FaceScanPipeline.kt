package com.valeo.facescan

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Matrix
import android.graphics.Rect
import android.hardware.camera2.CameraCaptureSession
import android.hardware.camera2.CameraCharacteristics
import android.hardware.camera2.CaptureRequest
import android.hardware.camera2.CaptureResult
import android.hardware.camera2.TotalCaptureResult
import android.os.SystemClock
import android.util.Log
import android.util.Range
import android.util.Size
import androidx.camera.camera2.interop.applyCamera2InteropAsync
import androidx.camera.camera2.interop.cameraCharacteristics
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.FocusMeteringAction
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.core.SurfaceOrientedMeteringPointFactory
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.google.mediapipe.framework.image.BitmapImageBuilder
import com.google.mediapipe.tasks.core.BaseOptions
import com.google.mediapipe.tasks.core.Delegate
import com.google.mediapipe.tasks.vision.core.RunningMode
import com.google.mediapipe.tasks.vision.facelandmarker.FaceLandmarker
import java.nio.ByteBuffer
import java.nio.ByteOrder
import java.util.concurrent.Executor
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min

/**
 * One face scan: front camera → MediaPipe landmarks → skin colour → C++ core.
 *
 * Frames are analysed on a single background thread; nothing is stored and
 * no image leaves this class. [Listener] callbacks run on that thread; the
 * view hops to the main thread itself.
 *
 * Lifecycle: [start] once, [stop] once. Create a new pipeline per scan.
 */
class FaceScanPipeline(
  private val context: Context,
  private val owner: LifecycleOwner,
  private val previewView: PreviewView,
  private val durationSec: Int,
  private val listener: Listener,
) {

  interface Listener {
    fun onProgress(pct: Double, usableSec: Double, bpm: Double)
    /** "ok" | "noFace" | "tooDark" | "moving"; only on change. */
    fun onQuality(issue: String)
    fun onResult(result: FaceScanCore.Result)
    fun onError(code: String, message: String)
    /** Skin regions in upright-image pixels, for the debug overlay. */
    fun onRegions(regions: List<Rect>, imageWidth: Int, imageHeight: Int)
  }

  private val executor: ExecutorService =
    Executors.newSingleThreadExecutor { r -> Thread(r, "FaceScan-camera") }

  @Volatile private var running = false
  private var provider: ProcessCameraProvider? = null
  private var preview: Preview? = null
  private var analysis: ImageAnalysis? = null
  private var camera: Camera? = null

  // Analysis-thread state.
  private var landmarker: FaceLandmarker? = null
  private var core: FaceScanCore? = null
  private val skin = SkinRegions()
  private var raw: Bitmap? = null
  private var upright: Bitmap? = null
  private val matrix = Matrix()
  private var firstFrameNs = 0L
  private var lastFrameMs = -1L
  // Exposure set-up: meter on the face, then lock once it has settled.
  @Volatile private var aeState: Int? = null // written by the camera's capture callback
  private var faceSinceT = -1.0
  private var meteredAtT = -1.0
  private var lockedAtT = -1.0
  private var lockInfo = "not locked"
  private var fpsInfo = "default"
  private var lastGoodT = -1.0
  private var usableSec = 0.0
  private var lastIssue = ""
  private var motion = 0.0
  private var lastNose: SkinRegions.Point? = null
  private var lastProgressAt = 0L
  private var lastBpmAt = 0L
  private var bpm = 0.0
  private var startedAtMs = 0L
  private var finished = false
  // Per-scan counters for the summary log line.
  private val issueCounts = mutableMapOf<String, Int>()
  private var analysedFrames = 0
  private var skinFractionSum = 0.0

  fun start() {
    running = true
    startedAtMs = SystemClock.elapsedRealtime()
    executor.execute {
      try {
        landmarker = createLandmarker()
        core = FaceScanCore()
      } catch (e: Throwable) {
        Log.e(TAG, "model load failed", e)
        fail("E_MODEL", "Could not load the face model: ${e.message}")
      }
    }
    val future = ProcessCameraProvider.getInstance(context)
    future.addListener({
      if (!running) return@addListener
      try {
        bind(future.get())
      } catch (e: Throwable) {
        Log.e(TAG, "camera bind failed", e)
        fail("E_CAMERA", "Could not start the front camera: ${e.message}")
      }
    }, ContextCompat.getMainExecutor(context))
  }

  /** Main thread. Safe to call more than once. */
  fun stop() {
    if (!running && provider == null) return
    running = false
    analysis?.clearAnalyzer()
    val p = provider
    val uses = listOfNotNull(preview, analysis)
    if (p != null && uses.isNotEmpty()) p.unbind(*uses.toTypedArray())
    provider = null
    preview = null
    analysis = null
    camera = null
    // Close native resources on the analysis thread, after any frame in flight.
    executor.execute {
      landmarker?.close()
      landmarker = null
      core?.close()
      core = null
      raw = null
      upright = null
    }
    executor.shutdown()
  }

  // ------------------------------------------------------------ camera

  private fun bind(p: ProcessCameraProvider) {
    val aspect = AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY
    val pv = Preview.Builder()
      .setResolutionSelector(ResolutionSelector.Builder().setAspectRatioStrategy(aspect).build())
      .build()
    pv.setSurfaceProvider(previewView.surfaceProvider)

    val an = ImageAnalysis.Builder()
      .setResolutionSelector(
        ResolutionSelector.Builder()
          .setAspectRatioStrategy(aspect)
          .setResolutionStrategy(
            ResolutionStrategy(
              ANALYSIS_SIZE,
              ResolutionStrategy.FALLBACK_RULE_CLOSEST_HIGHER_THEN_LOWER,
            ),
          )
          .build(),
      )
      .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
      .setOutputImageFormat(ImageAnalysis.OUTPUT_IMAGE_FORMAT_RGBA_8888)
      .build()
    an.setAnalyzer(executor) { image -> image.use { analyze(it) } }

    camera = p.bindToLifecycle(owner, CameraSelector.DEFAULT_FRONT_CAMERA, pv, an)
    provider = p
    preview = pv
    analysis = an
    configureCamera()
  }

  /**
   * Frame rate + auto-exposure state reporting.
   *
   * 24-30 fps rather than a fixed 30: a fixed 30 caps each exposure at 1/30 s,
   * so indoors the camera adds sensor gain instead, giving a darker, grainier
   * face. The core resamples, so a varying frame rate is fine.
   */
  private fun configureCamera() {
    val cam = camera ?: return
    val ranges = cam.cameraInfo.cameraCharacteristics
      .get(CameraCharacteristics.CONTROL_AE_AVAILABLE_TARGET_FPS_RANGES)
    val range = pickFpsRange(ranges)
    fpsInfo = "${range ?: "default"} of ${ranges?.joinToString() ?: "?"}"
    cam.cameraControl.applyCamera2InteropAsync {
      if (range != null) setCaptureRequestOption(CaptureRequest.CONTROL_AE_TARGET_FPS_RANGE, range)
      setRepeatingCaptureCallback(
        DIRECT,
        object : CameraCaptureSession.CaptureCallback() {
          override fun onCaptureCompleted(
            session: CameraCaptureSession,
            request: CaptureRequest,
            result: TotalCaptureResult,
          ) {
            aeState = result.get(CaptureResult.CONTROL_AE_STATE)
          }
        },
      )
    }
  }

  /**
   * Points auto exposure and white balance at the face, so the lock that
   * follows suits the skin rather than a bright wall or window behind it.
   * [cx], [cy], [size]: face box in upright-image fractions.
   */
  private fun meterOnFace(cx: Float, cy: Float, size: Float, rotation: Int) {
    // Upright fractions -> the analysis buffer's own (sensor) orientation.
    val (sx, sy) = when (rotation) {
      90 -> cy to 1f - cx
      180 -> 1f - cx to 1f - cy
      270 -> 1f - cy to cx
      else -> cx to cy
    }
    ContextCompat.getMainExecutor(context).execute {
      val an = analysis ?: return@execute
      val cam = camera ?: return@execute
      val point = SurfaceOrientedMeteringPointFactory(1f, 1f, an)
        .createPoint(sx, sy, size.coerceIn(0.15f, 0.6f))
      val action = FocusMeteringAction.Builder(
        point,
        FocusMeteringAction.FLAG_AE or FocusMeteringAction.FLAG_AWB,
      ).disableAutoCancel().build()
      val result = cam.cameraControl.startFocusAndMetering(action)
      result.addListener({
        // Cameras without metering regions refuse this; exposure then stays
        // whole-frame and the lock still waits for it to settle.
        runCatching { result.get() }.onFailure { Log.w(TAG, "face metering not applied: ${it.message}") }
      }, ContextCompat.getMainExecutor(context))
    }
  }

  /**
   * Freezes exposure and white balance once they have settled. Auto
   * exposure keeps nudging brightness, which swamps the tiny colour change
   * of the pulse.
   */
  private fun lockExposure() {
    val cam = camera ?: return
    cam.cameraControl.applyCamera2InteropAsync {
      setCaptureRequestOption(CaptureRequest.CONTROL_AE_LOCK, true)
      setCaptureRequestOption(CaptureRequest.CONTROL_AWB_LOCK, true)
    }
  }

  // ---------------------------------------------------------- analysis

  private fun analyze(image: ImageProxy) {
    if (!running || finished) return
    val lm = landmarker ?: return
    val core = core ?: return

    val ns = image.imageInfo.timestamp
    if (firstFrameNs == 0L) firstFrameNs = ns
    val t = (ns - firstFrameNs) / 1e9

    val frame = toUpright(image) ?: return
    val ms = ns / 1_000_000
    if (ms <= lastFrameMs) return
    lastFrameMs = ms

    val result = lm.detectForVideo(BitmapImageBuilder(frame).build(), ms)
    val face = result.faceLandmarks().firstOrNull()
    val m = face?.let { points ->
      skin.measure(frame, points.map { SkinRegions.Point(it.x(), it.y()) })
    }

    val issue = when {
      m == null -> "noFace"
      m.brightness < MIN_BRIGHTNESS -> "tooDark"
      updateMotion(m) > MAX_MOTION -> "moving"
      else -> "ok"
    }
    if (m == null) lastNose = null
    if (issue != lastIssue) {
      lastIssue = issue
      listener.onQuality(issue)
    }
    if (m != null) listener.onRegions(m.regions, frame.width, frame.height)

    // Until exposure is locked (and has taken effect), frames only guide the
    // user and the exposure set-up; none of them reach the core.
    if (lockedAtT < 0) {
      prepareExposure(t, face?.map { SkinRegions.Point(it.x(), it.y()) }, m, image.imageInfo.rotationDegrees)
      return
    }
    if (t < lockedAtT + LOCK_SETTLE_SEC) return

    analysedFrames++
    issueCounts[issue] = (issueCounts[issue] ?: 0) + 1
    if (m != null) skinFractionSum += m.skinFraction

    if (issue == "ok" && m != null) {
      core.addSample(t, m.r, m.g, m.b)
      // Only time between consecutive good frames counts as usable.
      if (lastGoodT >= 0) usableSec += min(t - lastGoodT, MAX_GAP_SEC)
      lastGoodT = t
    } else {
      lastGoodT = -1.0
    }

    val now = SystemClock.elapsedRealtime()
    if (now - lastBpmAt >= 1000 && usableSec >= 5) {
      lastBpmAt = now
      val r = core.result()
      bpm = if (r.heartRateValid) r.heartRateBpm else 0.0
    }
    if (now - lastProgressAt >= 200) {
      lastProgressAt = now
      listener.onProgress(min(1.0, usableSec / durationSec), usableSec, bpm)
    }

    val timedOut = now - startedAtMs > (durationSec * 3 + 10) * 1000L
    if (usableSec >= durationSec || timedOut) {
      finished = true
      val r = core.result()
      logSummary(r, now, timedOut)
      listener.onProgress(min(1.0, usableSec / durationSec), usableSec, bpm)
      listener.onResult(r)
    }
  }

  /**
   * Before the scan counts: meter on the face, then lock exposure once the
   * face has been in view for [FACE_STEADY_SEC] and the camera reports auto
   * exposure has settled. Gives up waiting after [MAX_METER_WAIT_SEC].
   */
  private fun prepareExposure(
    t: Double,
    face: List<SkinRegions.Point>?,
    m: SkinRegions.Measurement?,
    rotation: Int,
  ) {
    if (face == null || m == null) {
      // Face gone: start over, and re-meter where it reappears.
      faceSinceT = -1.0
      meteredAtT = -1.0
      return
    }
    if (faceSinceT < 0) faceSinceT = t
    if (meteredAtT < 0) {
      var minX = 1f; var maxX = 0f; var minY = 1f; var maxY = 0f
      for (p in face) {
        minX = min(minX, p.x); maxX = max(maxX, p.x)
        minY = min(minY, p.y); maxY = max(maxY, p.y)
      }
      meterOnFace((minX + maxX) / 2, (minY + maxY) / 2, max(maxX - minX, maxY - minY), rotation)
      meteredAtT = t
    }

    val ae = aeState
    // FLASH_REQUIRED = settled but dim; there is no flash to use, so accept it.
    val settled = ae == CaptureResult.CONTROL_AE_STATE_CONVERGED ||
      ae == CaptureResult.CONTROL_AE_STATE_FLASH_REQUIRED
    val waited = t - meteredAtT
    val steady = t - faceSinceT >= FACE_STEADY_SEC && waited >= MIN_METER_WAIT_SEC
    val ready = steady && (settled || (ae == null && waited >= NO_AE_STATE_WAIT_SEC))
    if (ready || waited >= MAX_METER_WAIT_SEC) {
      lockedAtT = t
      lockInfo = "locked at %.1fs (face for %.1fs, waited %.1fs, ae=%s%s, skin brightness %.0f)".format(
        t, t - faceSinceT, waited, aeStateName(ae), if (ready) "" else ", gave up waiting", m.brightness,
      )
      ContextCompat.getMainExecutor(context).execute { lockExposure() }
    }
  }

  private fun aeStateName(s: Int?) = when (s) {
    null -> "unknown"
    CaptureResult.CONTROL_AE_STATE_INACTIVE -> "inactive"
    CaptureResult.CONTROL_AE_STATE_SEARCHING -> "searching"
    CaptureResult.CONTROL_AE_STATE_CONVERGED -> "converged"
    CaptureResult.CONTROL_AE_STATE_LOCKED -> "locked"
    CaptureResult.CONTROL_AE_STATE_FLASH_REQUIRED -> "dim"
    CaptureResult.CONTROL_AE_STATE_PRECAPTURE -> "precapture"
    else -> s.toString()
  }

  /** One line per scan for development: what was analysed and what came out. */
  private fun logSummary(r: FaceScanCore.Result, now: Long, timedOut: Boolean) {
    val wallSec = (now - startedAtMs) / 1000.0
    Log.i(
      TAG,
      (
        "scan done%s: wall %.1fs, analysed %d frames (%.1f fps), %s | core: %d samples @ %.1f fps, " +
          "usable %.1fs, HR %.1f bpm valid=%b conf=%.2f snr=%.1f dB, RR %.1f valid=%b conf=%.2f"
        ).format(
          if (timedOut) " (timed out)" else "",
          wallSec, analysedFrames, analysedFrames / wallSec, issueCounts,
          r.frames, r.frameRate, r.usableSeconds,
          r.heartRateBpm, r.heartRateValid, r.heartRateConfidence, r.snr,
          r.respiratoryRateBrpm, r.respiratoryRateValid, r.respiratoryRateConfidence,
        ),
    )
    Log.i(TAG, "exposure: $lockInfo; fps range $fpsInfo")
    val faces = analysedFrames - (issueCounts["noFace"] ?: 0)
    if (faces > 0) Log.i(TAG, "skin filter kept %.0f%% of box pixels on average".format(100 * skinFractionSum / faces))
  }

  /** Nose movement per frame, in face widths, smoothed. */
  private fun updateMotion(m: SkinRegions.Measurement): Double {
    val prev = lastNose
    lastNose = m.nose
    if (prev == null) return 0.0
    val step = hypot((m.nose.x - prev.x).toDouble(), (m.nose.y - prev.y).toDouble()) / m.faceWidth
    motion = motion * 0.7 + step * 0.3
    return motion
  }

  /**
   * Copies the RGBA frame into reused bitmaps and rotates it upright, so the
   * face model and the skin regions see a normal portrait face. No
   * allocation per frame once the sizes are known.
   */
  private fun toUpright(image: ImageProxy): Bitmap? {
    val plane = image.planes.firstOrNull() ?: return null
    val stridePx = plane.rowStride / plane.pixelStride
    val w = image.width
    val h = image.height
    val buffer = plane.buffer.apply { rewind() }

    val src = if (plane.pixelStride == 4 && buffer.remaining() >= stridePx * h * 4) {
      val b = raw?.takeIf { it.width == stridePx && it.height == h }
        ?: Bitmap.createBitmap(stridePx, h, Bitmap.Config.ARGB_8888).also { raw = it }
      b.copyPixelsFromBuffer(buffer)
      b
    } else {
      image.toBitmap() // rare: padded last row; allocates
    }

    val rot = image.imageInfo.rotationDegrees
    val uw = if (rot % 180 == 0) w else h
    val uh = if (rot % 180 == 0) h else w
    val out = upright?.takeIf { it.width == uw && it.height == uh }
      ?: Bitmap.createBitmap(uw, uh, Bitmap.Config.ARGB_8888).also { upright = it }

    matrix.reset()
    matrix.postRotate(rot.toFloat())
    when (rot) {
      90 -> matrix.postTranslate(h.toFloat(), 0f)
      180 -> matrix.postTranslate(w.toFloat(), h.toFloat())
      270 -> matrix.postTranslate(0f, w.toFloat())
    }
    Canvas(out).drawBitmap(src, matrix, null)
    return out
  }

  private fun createLandmarker(): FaceLandmarker {
    // Load the model into a direct buffer ourselves, so it works whether or
    // not the host app compresses assets.
    val bytes = context.assets.open(MODEL_ASSET).use { it.readBytes() }
    val model = ByteBuffer.allocateDirect(bytes.size).order(ByteOrder.nativeOrder())
    model.put(bytes).rewind()
    val options = FaceLandmarker.FaceLandmarkerOptions.builder()
      .setBaseOptions(
        BaseOptions.builder().setModelAssetBuffer(model).setDelegate(Delegate.CPU).build(),
      )
      .setRunningMode(RunningMode.VIDEO)
      .setNumFaces(1)
      .setMinFaceDetectionConfidence(0.5f)
      .setMinFacePresenceConfidence(0.5f)
      .setMinTrackingConfidence(0.5f)
      .setOutputFaceBlendshapes(false)
      .build()
    return FaceLandmarker.createFromOptions(context, options)
  }

  private fun fail(code: String, message: String) {
    if (finished) return
    finished = true
    listener.onError(code, message)
  }

  companion object {
    private const val TAG = "FaceScan"
    private const val MODEL_ASSET = "face_landmarker.task"
    private val ANALYSIS_SIZE = Size(640, 480)
    /** Face continuously in view before exposure may lock. */
    private const val FACE_STEADY_SEC = 1.0
    /** Time after face metering starts before exposure may lock. */
    private const val MIN_METER_WAIT_SEC = 0.5
    /** Cameras that never report their AE state: lock after this long. */
    private const val NO_AE_STATE_WAIT_SEC = 1.5
    /** Lock anyway after this long (e.g. flickering light keeps AE searching). */
    private const val MAX_METER_WAIT_SEC = 4.0
    /** Frames right after the lock may still carry the old exposure. */
    private const val LOCK_SETTLE_SEC = 0.3
    private val DIRECT = Executor { it.run() }

    /**
     * Prefers a 24-30 fps range (longer exposures in dim light), then a
     * fixed 30, then anything that tops out at 30.
     */
    internal fun pickFpsRange(ranges: Array<Range<Int>>?): Range<Int>? {
      if (ranges == null) return null
      return ranges.filter { it.upper == 30 && it.lower in 24..29 }.minByOrNull { it.lower }
        ?: ranges.firstOrNull { it.lower == 30 && it.upper == 30 }
        ?: ranges.filter { it.upper == 30 }.maxByOrNull { it.lower }
    }
    private const val MAX_GAP_SEC = 0.5
    /** Mean skin luma below this reads as too dark (0-255). */
    private const val MIN_BRIGHTNESS = 50.0
    /** Smoothed nose movement, face widths per frame. */
    private const val MAX_MOTION = 0.01
  }
}
