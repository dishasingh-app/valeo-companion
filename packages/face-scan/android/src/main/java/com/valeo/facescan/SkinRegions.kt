package com.valeo.facescan

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Rect
import kotlin.math.hypot
import kotlin.math.max
import kotlin.math.min
import kotlin.math.roundToInt

/**
 * Turns one upright camera frame + MediaPipe face landmarks into the mean
 * skin colour of three regions (forehead, both cheeks).
 *
 * These regions have thin skin, good blood supply and little hair or motion
 * from talking, which is why rPPG research uses them. The cheek boxes sit
 * level with the nose wings, below where glasses rims usually are. Sizes are
 * relative to the face width so they scale with distance.
 *
 * Inside each box only skin-coloured pixels count (YCrCb skin range): metal
 * or plastic frames, glare and dark beard hairs are left out even when they
 * enter a box. All numbers here are tuning points.
 *
 * Not thread-safe: one instance per analysis thread (reuses its pixel buffer).
 */
class SkinRegions {

  /** A landmark in upright-image pixels. */
  data class Point(val x: Float, val y: Float)

  data class Measurement(
    val r: Double,
    val g: Double,
    val b: Double,
    /** Mean luma (0-255) of the counted pixels. */
    val brightness: Double,
    val pixels: Int,
    /** Share of the boxes' pixels that passed the skin filter (0..1). */
    val skinFraction: Double,
    /** Face width in pixels (cheek to cheek). */
    val faceWidth: Float,
    /** Nose tip, for motion checks. */
    val nose: Point,
    val regions: List<Rect>,
    /** Mean R, G, B per region (same order as [regions]); NaN if no skin pixels. */
    val regionRgb: List<DoubleArray>,
  )

  private var buffer = IntArray(0)

  // Smoothed positions of the landmarks used here, in pixels, by index.
  private val smoothed = HashMap<Int, Point>()

  /** Forgets the smoothed landmark positions (call when the face is lost). */
  fun reset() = smoothed.clear()

  /**
   * [landmarks] are MediaPipe's normalised (0..1) x/y pairs for one face,
   * in the same upright orientation as [frame].
   *
   * Landmarks jitter by 1-2 px per frame even on a still face. Placed raw,
   * the small boxes would shift with that jitter, and the colour change from
   * pixels entering and leaving a box is larger than the pulse. So positions
   * are smoothed over a few frames, and snap to the new spot on a real move.
   */
  fun measure(frame: Bitmap, landmarks: List<Point>): Measurement? {
    if (landmarks.size <= USED.max()) return null
    val w = frame.width
    val h = frame.height
    fun raw(i: Int) = Point(landmarks[i].x * w, landmarks[i].y * h)

    val rawWidth = raw(LEFT_EDGE).let { l -> raw(RIGHT_EDGE).let { r -> hypot(r.x - l.x, r.y - l.y) } }
    if (rawWidth < MIN_FACE_WIDTH_PX) return null
    for (i in USED) {
      val p = raw(i)
      val s = smoothed[i]
      smoothed[i] = if (s == null || hypot(p.x - s.x, p.y - s.y) > SNAP * rawWidth) {
        p
      } else {
        Point(s.x + SMOOTHING * (p.x - s.x), s.y + SMOOTHING * (p.y - s.y))
      }
    }
    fun px(i: Int) = smoothed.getValue(i)

    val left = px(LEFT_EDGE)
    val right = px(RIGHT_EDGE)
    val faceWidth = hypot(right.x - left.x, right.y - left.y)

    val regions = listOfNotNull(
      box(px(FOREHEAD), faceWidth * 0.40f, faceWidth * 0.14f, w, h),
      box(px(LEFT_CHEEK), faceWidth * 0.16f, faceWidth * 0.16f, w, h),
      box(px(RIGHT_CHEEK), faceWidth * 0.16f, faceWidth * 0.16f, w, h),
    )

    var sr = 0L
    var sg = 0L
    var sb = 0L
    var sl = 0L
    var n = 0
    var total = 0
    val regionRgb = ArrayList<DoubleArray>(regions.size)
    for (rect in regions) {
      var rr = 0L
      var rg = 0L
      var rb = 0L
      var rn = 0
      val size = rect.width() * rect.height()
      total += size
      if (buffer.size < size) buffer = IntArray(size)
      frame.getPixels(buffer, 0, rect.width(), rect.left, rect.top, rect.width(), rect.height())
      for (i in 0 until size) {
        val c = buffer[i]
        val r = Color.red(c)
        val g = Color.green(c)
        val b = Color.blue(c)
        // Skip shadows and clipped highlights: they carry no pulse.
        val luma = (299 * r + 587 * g + 114 * b) / 1000
        if (luma < MIN_LUMA || r > MAX_CHANNEL || g > MAX_CHANNEL || b > MAX_CHANNEL) continue
        if (!isSkin(r, g, b)) continue
        sr += r
        sg += g
        sb += b
        sl += luma
        n++
        rr += r
        rg += g
        rb += b
        rn++
      }
      regionRgb.add(
        if (rn > 0) doubleArrayOf(rr.toDouble() / rn, rg.toDouble() / rn, rb.toDouble() / rn)
        else doubleArrayOf(Double.NaN, Double.NaN, Double.NaN),
      )
    }
    if (n < MIN_PIXELS) return null
    return Measurement(
      r = sr.toDouble() / n,
      g = sg.toDouble() / n,
      b = sb.toDouble() / n,
      brightness = sl.toDouble() / n,
      pixels = n,
      skinFraction = if (total > 0) n.toDouble() / total else 0.0,
      faceWidth = faceWidth,
      nose = px(NOSE_TIP),
      regions = regions,
      regionRgb = regionRgb,
    )
  }

  /**
   * Classic YCrCb skin test (Chai & Ngan 1999): skin of every tone falls in
   * a narrow band of the two colour-difference channels, while grey frames,
   * white glare and most backgrounds do not.
   */
  private fun isSkin(r: Int, g: Int, b: Int): Boolean {
    val cr = 128 + (500 * r - 419 * g - 81 * b) / 1000
    val cb = 128 + (-169 * r - 331 * g + 500 * b) / 1000
    return cr in 133..173 && cb in 77..127
  }

  private fun box(c: Point, bw: Float, bh: Float, w: Int, h: Int): Rect? {
    val l = max(0, (c.x - bw / 2).roundToInt())
    val t = max(0, (c.y - bh / 2).roundToInt())
    val r = min(w, (c.x + bw / 2).roundToInt())
    val b = min(h, (c.y + bh / 2).roundToInt())
    return if (r - l >= 4 && b - t >= 4) Rect(l, t, r, b) else null
  }

  companion object {
    // MediaPipe face-mesh landmark indices.
    const val FOREHEAD = 151
    // Mid-cheek, level with the nose wings (50/280 sit right under the eyes,
    // on glasses rims).
    const val LEFT_CHEEK = 205
    const val RIGHT_CHEEK = 425
    const val LEFT_EDGE = 234
    const val RIGHT_EDGE = 454
    const val NOSE_TIP = 1
    private val USED = intArrayOf(FOREHEAD, LEFT_CHEEK, RIGHT_CHEEK, LEFT_EDGE, RIGHT_EDGE, NOSE_TIP)

    /** Share of each new landmark position taken per frame (time constant ~4 frames). */
    private const val SMOOTHING = 0.25f
    /** A jump bigger than this, in face widths, is a real move: snap, don't smooth. */
    private const val SNAP = 0.05f

    private const val MIN_FACE_WIDTH_PX = 80f
    private const val MIN_LUMA = 25
    private const val MAX_CHANNEL = 250
    private const val MIN_PIXELS = 200
  }
}
