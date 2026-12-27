package com.valeo.facescan

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Rect
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.ReactContext
import com.facebook.react.bridge.WritableMap
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.UIManagerHelper
import com.facebook.react.uimanager.events.Event
import kotlin.math.max

/**
 * Native view behind <FaceScanView>: the front-camera preview plus an
 * optional overlay of the skin regions. Starts a [FaceScanPipeline] while
 * `active` is true and the view is on screen, and turns its callbacks into
 * React Native events.
 */
@SuppressLint("ViewConstructor")
class FaceScanView(private val reactContext: ThemedReactContext) :
  FrameLayout(reactContext), FaceScanPipeline.Listener {

  private val previewView = PreviewView(reactContext).apply {
    // TextureView-based: behaves inside React Native's view hierarchy.
    implementationMode = PreviewView.ImplementationMode.COMPATIBLE
    scaleType = PreviewView.ScaleType.FILL_CENTER
  }
  // Last preview frame, kept on screen after a scan so the user sees their
  // own face under the results instead of a black box. In memory only; it is
  // never saved and is dropped when the next scan starts.
  private val frozen = ImageView(reactContext).apply {
    scaleType = ImageView.ScaleType.CENTER_CROP
    visibility = GONE
  }
  private val overlay = RegionOverlay(reactContext)

  private var active = false
  private var durationSec = 30
  private var debugOverlay = false
  private var pipeline: FaceScanPipeline? = null

  init {
    addView(previewView, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    addView(frozen, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
    addView(overlay, LayoutParams(LayoutParams.MATCH_PARENT, LayoutParams.MATCH_PARENT))
  }

  fun setActive(value: Boolean) { active = value }
  fun setDurationSec(value: Int) { durationSec = value.coerceIn(10, 120) }
  fun setDebugOverlay(value: Boolean) {
    debugOverlay = value
    overlay.visibility = if (value) View.VISIBLE else View.GONE
  }

  /** Called after each batch of prop changes. */
  fun applyProps() = sync()

  /** View removed for good. */
  fun release() {
    active = false
    sync()
  }

  override fun onAttachedToWindow() {
    super.onAttachedToWindow()
    sync()
  }

  override fun onDetachedFromWindow() {
    stopPipeline()
    super.onDetachedFromWindow()
  }

  private fun sync() {
    val shouldRun = active && isAttachedToWindow
    if (shouldRun && pipeline == null) startPipeline()
    if (!shouldRun && pipeline != null) stopPipeline()
  }

  private fun startPipeline() {
    val granted = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) ==
      PackageManager.PERMISSION_GRANTED
    if (!granted) {
      emitError("E_PERMISSION", "Camera permission has not been granted.")
      return
    }
    val owner = reactContext.currentActivity as? LifecycleOwner
    if (owner == null) {
      emitError("E_NO_ACTIVITY", "No active screen to attach the camera to.")
      return
    }
    overlay.clear()
    frozen.setImageDrawable(null)
    frozen.visibility = GONE
    pipeline = FaceScanPipeline(context, owner, previewView, durationSec, this).also { it.start() }
  }

  private fun stopPipeline() {
    overlay.clear() // no skin boxes left over a stopped camera
    pipeline?.stop()
    pipeline = null
  }

  // ----------------------------------------------- pipeline callbacks

  override fun onProgress(pct: Double, usableSec: Double, live: FaceScanPipeline.Live) = emit("topScanProgress") {
    putDouble("pct", pct)
    putDouble("elapsedSec", usableSec)
    putDouble("bpm", live.bpm)
    putBoolean("bpmValid", live.bpmValid)
    putDouble("brpm", live.brpm)
    putBoolean("brpmValid", live.brpmValid)
  }

  override fun onQuality(issue: String) = emit("topScanQuality") { putString("issue", issue) }

  override fun onResult(result: FaceScanCore.Result) {
    emit("topScanResult") {
      putInt("frames", result.frames)
      putDouble("durationSec", result.durationSec)
      putDouble("frameRate", result.frameRate)
      putBoolean("heartRateValid", result.heartRateValid)
      putDouble("heartRateBpm", result.heartRateBpm)
      putDouble("heartRateConfidence", result.heartRateConfidence)
      putBoolean("respiratoryRateValid", result.respiratoryRateValid)
      putDouble("respiratoryRateBrpm", result.respiratoryRateBrpm)
      putDouble("respiratoryRateConfidence", result.respiratoryRateConfidence)
      putDouble("snr", result.snr)
      putDouble("usableSeconds", result.usableSeconds)
      putString("algorithm", FaceScanCore.algorithm)
    }
    // Scan finished: keep the last frame on screen, then release the camera.
    post {
      freezeFrame()
      stopPipeline()
    }
  }

  /** Main thread. Copies what the preview shows now (already mirrored and cropped). */
  private fun freezeFrame() {
    val frame = runCatching { previewView.bitmap }.getOrNull() ?: return
    frozen.setImageBitmap(frame)
    frozen.visibility = VISIBLE
  }

  override fun onError(code: String, message: String) {
    emitError(code, message)
    post { stopPipeline() }
  }

  override fun onRegions(regions: List<Rect>, imageWidth: Int, imageHeight: Int) {
    if (!debugOverlay) return
    val copy = regions.map { Rect(it) }
    post { overlay.show(copy, imageWidth, imageHeight) }
  }

  private fun emitError(code: String, message: String) = emit("topScanError") {
    putString("code", code)
    putString("message", message)
  }

  /** Builds the payload now, dispatches on the main thread. */
  private fun emit(name: String, fill: WritableMap.() -> Unit) {
    val data = Arguments.createMap().apply(fill)
    post {
      val ctx = reactContext as ReactContext
      val surfaceId = UIManagerHelper.getSurfaceId(this)
      UIManagerHelper.getEventDispatcher(ctx)
        ?.dispatchEvent(ScanEvent(surfaceId, id, name, data))
    }
  }

  // React Native lays out its own children only; lay out ours ourselves,
  // or the camera preview stays at 0x0.
  private val measureAndLayout = Runnable {
    measure(
      MeasureSpec.makeMeasureSpec(width, MeasureSpec.EXACTLY),
      MeasureSpec.makeMeasureSpec(height, MeasureSpec.EXACTLY),
    )
    layout(left, top, right, bottom)
  }

  override fun requestLayout() {
    super.requestLayout()
    post(measureAndLayout)
  }

  private class ScanEvent(
    surfaceId: Int,
    viewId: Int,
    private val name: String,
    private val data: WritableMap,
  ) : Event<ScanEvent>(surfaceId, viewId) {
    override fun getEventName() = name
    override fun getEventData(): WritableMap = data
  }

  /**
   * Draws skin regions over the preview. Maps upright analysis-image pixels
   * to the FILL_CENTER preview, mirrored like the front-camera preview.
   */
  private class RegionOverlay(context: Context) : View(context) {
    private val paint = Paint().apply {
      style = Paint.Style.STROKE
      strokeWidth = 4f
      color = Color.rgb(94, 234, 212)
    }
    private var regions: List<Rect> = emptyList()
    private var imageW = 0
    private var imageH = 0

    init { visibility = GONE }

    fun show(r: List<Rect>, w: Int, h: Int) {
      regions = r
      imageW = w
      imageH = h
      invalidate()
    }

    fun clear() = show(emptyList(), 0, 0)

    override fun onDraw(canvas: Canvas) {
      if (imageW == 0 || imageH == 0) return
      val scale = max(width.toFloat() / imageW, height.toFloat() / imageH)
      val dx = (width - imageW * scale) / 2
      val dy = (height - imageH * scale) / 2
      for (r in regions) {
        val l = width - (r.right * scale + dx)
        val rr = width - (r.left * scale + dx)
        canvas.drawRect(l, r.top * scale + dy, rr, r.bottom * scale + dy, paint)
      }
    }
  }
}
