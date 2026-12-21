package com.valeo.companion.voice

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.media.AudioAttributes
import android.media.AudioDeviceInfo
import android.media.AudioFormat
import android.media.AudioManager
import android.media.AudioRecord
import android.media.AudioTrack
import android.media.MediaRecorder
import android.media.audiofx.AcousticEchoCanceler
import android.media.audiofx.NoiseSuppressor
import android.os.Build
import android.util.Base64
import android.util.Log
import androidx.core.content.ContextCompat
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.annotations.ReactModule
import com.valeo.companion.specs.NativeVoiceAudioSpec
import java.util.ArrayDeque
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Realtime two-way voice audio for the BioTwin assistant.
 *
 * Capture: AudioRecord on the VOICE_COMMUNICATION source (hardware echo
 * cancellation + noise suppression on most phones), PCM16 mono, emitted to JS
 * in fixed-size base64 chunks from a dedicated thread.
 *
 * Playback: a bounded queue drained by a writer thread into a streaming
 * AudioTrack (voice-communication usage so AEC knows what is being played).
 * flushPlayback() cuts audio within ~20 ms for barge-in.
 *
 * Nothing here holds more than [MAX_QUEUED_MS] of audio in memory.
 */
@ReactModule(name = NativeVoiceAudioSpec.NAME)
class VoiceAudioModule(private val context: ReactApplicationContext) : NativeVoiceAudioSpec(context) {

  private val audioManager = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
  private var prepared = false
  private var savedMode = AudioManager.MODE_NORMAL
  private var savedSpeakerphone = false

  // ------------------------------------------------------------------ session

  override fun prepare(promise: Promise) {
    try {
      if (!prepared) {
        savedMode = audioManager.mode
        @Suppress("DEPRECATION")
        savedSpeakerphone = audioManager.isSpeakerphoneOn
        audioManager.mode = AudioManager.MODE_IN_COMMUNICATION
        routeToLoudspeakerUnlessHeadset()
        prepared = true
      }
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("E_PREPARE", e.message, e)
    }
  }

  /** Communication mode defaults to the earpiece; a demo needs the loudspeaker. */
  private fun routeToLoudspeakerUnlessHeadset() {
    val external = setOf(
      AudioDeviceInfo.TYPE_WIRED_HEADSET,
      AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
      AudioDeviceInfo.TYPE_BLUETOOTH_SCO,
      AudioDeviceInfo.TYPE_USB_HEADSET,
    ) + if (Build.VERSION.SDK_INT >= 31) setOf(AudioDeviceInfo.TYPE_BLE_HEADSET) else emptySet()

    if (Build.VERSION.SDK_INT >= 31) {
      val devices = audioManager.availableCommunicationDevices
      val target = devices.firstOrNull { it.type in external }
        ?: devices.firstOrNull { it.type == AudioDeviceInfo.TYPE_BUILTIN_SPEAKER }
      if (target != null) audioManager.setCommunicationDevice(target)
    } else {
      val hasHeadset = audioManager.getDevices(AudioManager.GET_DEVICES_OUTPUTS).any { it.type in external }
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = !hasHeadset
    }
  }

  override fun release() {
    stopCapture()
    stopPlayback()
    if (prepared) {
      if (Build.VERSION.SDK_INT >= 31) audioManager.clearCommunicationDevice()
      @Suppress("DEPRECATION")
      audioManager.isSpeakerphoneOn = savedSpeakerphone
      audioManager.mode = savedMode
      prepared = false
    }
  }

  override fun invalidate() {
    release()
    super.invalidate()
  }

  // ------------------------------------------------------------------ capture

  @Volatile private var capturing = false
  private var recorder: AudioRecord? = null
  private var captureThread: Thread? = null
  private var aec: AcousticEchoCanceler? = null
  private var ns: NoiseSuppressor? = null

  override fun startCapture(sampleRate: Double, chunkMs: Double, promise: Promise) {
    if (capturing) return promise.resolve(null)
    if (ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) != PackageManager.PERMISSION_GRANTED) {
      emitError("permission", "Microphone permission not granted")
      return promise.reject("E_PERMISSION", "Microphone permission not granted")
    }
    val rate = sampleRate.toInt()
    val chunkBytes = rate * 2 * chunkMs.toInt() / 1000
    val minBuf = AudioRecord.getMinBufferSize(rate, AudioFormat.CHANNEL_IN_MONO, AudioFormat.ENCODING_PCM_16BIT)
    if (minBuf <= 0) return promise.reject("E_CAPTURE", "Unsupported capture format ($rate Hz)")

    val rec = try {
      @Suppress("MissingPermission")
      AudioRecord(
        MediaRecorder.AudioSource.VOICE_COMMUNICATION,
        rate,
        AudioFormat.CHANNEL_IN_MONO,
        AudioFormat.ENCODING_PCM_16BIT,
        maxOf(minBuf, chunkBytes) * 4,
      )
    } catch (e: Exception) {
      return promise.reject("E_CAPTURE", e.message, e)
    }
    if (rec.state != AudioRecord.STATE_INITIALIZED) {
      rec.release()
      return promise.reject("E_CAPTURE", "Microphone is unavailable (in use by another app?)")
    }
    // Usually already on for VOICE_COMMUNICATION; enabling is harmless.
    if (AcousticEchoCanceler.isAvailable()) aec = AcousticEchoCanceler.create(rec.audioSessionId)?.apply { enabled = true }
    if (NoiseSuppressor.isAvailable()) ns = NoiseSuppressor.create(rec.audioSessionId)?.apply { enabled = true }
    Log.i(TAG, "capture $rate Hz, chunk $chunkBytes B, aec=${aec?.enabled == true}, ns=${ns?.enabled == true}")

    try {
      rec.startRecording()
    } catch (e: Exception) {
      releaseRecorder(rec)
      return promise.reject("E_CAPTURE", e.message, e)
    }
    recorder = rec
    capturing = true
    captureThread = Thread({ captureLoop(rec, chunkBytes) }, "VoiceCapture").apply {
      priority = Thread.MAX_PRIORITY
      start()
    }
    promise.resolve(null)
  }

  private fun captureLoop(rec: AudioRecord, chunkBytes: Int) {
    android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO)
    val buf = ByteArray(chunkBytes)
    // AudioRecord often starts with a click / garbage samples, and AEC needs a
    // moment to converge. Skip ~200 ms so VAD doesn't hear a phantom word.
    val warmupChunks = maxOf(1, 200 / maxOf(1, chunkBytes / (rec.sampleRate * 2 / 1000)))
    var chunkIndex = 0
    while (capturing) {
      var filled = 0
      while (filled < chunkBytes && capturing) {
        val n = rec.read(buf, filled, chunkBytes - filled)
        if (n < 0) {
          if (capturing) emitError("capture", "AudioRecord.read failed ($n)")
          capturing = false
          break
        }
        filled += n
      }
      if (filled < chunkBytes) break
      if (chunkIndex++ < warmupChunks) continue
      emitOnCaptureChunk(Arguments.createMap().apply {
        putString("data", Base64.encodeToString(buf, 0, chunkBytes, Base64.NO_WRAP))
        putDouble("level", rmsLevel(buf, chunkBytes))
      })
    }
  }

  override fun stopCapture() {
    capturing = false
    captureThread?.join(500)
    captureThread = null
    recorder?.let { releaseRecorder(it) }
    recorder = null
  }

  private fun releaseRecorder(rec: AudioRecord) {
    try { rec.stop() } catch (_: Exception) {}
    rec.release()
    aec?.release(); aec = null
    ns?.release(); ns = null
  }

  // ------------------------------------------------------------------ playback

  private val queueLock = Object()
  private val queue = ArrayDeque<ByteArray>()
  private var queuedBytes = 0
  @Volatile private var playbackRate = 24_000
  @Volatile private var playing = false // writer thread alive
  @Volatile private var flushGen = 0 // bumps on flush; writer abandons stale slices
  private var track: AudioTrack? = null
  private var writerThread: Thread? = null
  private var audible = false // last emitted onPlaybackState

  override fun startPlayback(sampleRate: Double) {
    if (playing) return
    playbackRate = sampleRate.toInt()
    val minBuf = AudioTrack.getMinBufferSize(playbackRate, AudioFormat.CHANNEL_OUT_MONO, AudioFormat.ENCODING_PCM_16BIT)
    val t = try {
      AudioTrack.Builder()
        .setAudioAttributes(
          AudioAttributes.Builder()
            .setUsage(AudioAttributes.USAGE_VOICE_COMMUNICATION)
            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
            .build(),
        )
        .setAudioFormat(
          AudioFormat.Builder()
            .setSampleRate(playbackRate)
            .setChannelMask(AudioFormat.CHANNEL_OUT_MONO)
            .setEncoding(AudioFormat.ENCODING_PCM_16BIT)
            .build(),
        )
        // ~100 ms device buffer keeps flush latency low and avoids underruns.
        .setBufferSizeInBytes(maxOf(minBuf * 2, playbackRate * 2 / 10))
        .setTransferMode(AudioTrack.MODE_STREAM)
        .build()
    } catch (e: Exception) {
      emitError("playback", "AudioTrack init failed: ${e.message}")
      return
    }
    t.play()
    track = t
    playing = true
    writerThread = Thread({ writerLoop(t) }, "VoicePlayback").apply {
      priority = Thread.MAX_PRIORITY
      start()
    }
  }

  override fun enqueuePlayback(base64Pcm: String) {
    val bytes = try { Base64.decode(base64Pcm, Base64.DEFAULT) } catch (_: Exception) { return }
    if (bytes.isEmpty()) return
    val maxBytes = playbackRate * 2 * MAX_QUEUED_MS / 1000
    synchronized(queueLock) {
      queue.addLast(bytes)
      queuedBytes += bytes.size
      while (queuedBytes > maxBytes && queue.size > 1) queuedBytes -= queue.removeFirst().size
      queueLock.notifyAll()
    }
  }

  private fun writerLoop(t: AudioTrack) {
    android.os.Process.setThreadPriority(android.os.Process.THREAD_PRIORITY_URGENT_AUDIO)
    val sliceBytes = playbackRate * 2 * SLICE_MS / 1000
    var framesWritten = headFrames(t)
    var lastLevelAt = 0L
    while (playing) {
      val chunk: ByteArray?
      val gen: Int
      synchronized(queueLock) {
        if (queue.isEmpty()) queueLock.wait(20)
        chunk = queue.pollFirst()
        if (chunk != null) queuedBytes -= chunk.size
        gen = flushGen
      }
      if (chunk == null) {
        // Queue drained: report "not playing" only once the device buffer is heard.
        if (audible && headFrames(t) >= framesWritten) setAudible(false)
        continue
      }
      if (!audible) setAudible(true)
      var off = 0
      while (off < chunk.size && playing && gen == flushGen) {
        val len = min(sliceBytes, chunk.size - off)
        val n = t.write(chunk, off, len)
        if (n < 0) {
          emitError("playback", "AudioTrack.write failed ($n)")
          break
        }
        off += n
        framesWritten += n / 2
        val now = System.currentTimeMillis()
        if (now - lastLevelAt >= 60) {
          lastLevelAt = now
          emitOnPlaybackLevel(Arguments.createMap().apply { putDouble("level", rmsLevel(chunk, off - n, n)) })
        }
      }
      if (gen != flushGen) framesWritten = headFrames(t)
    }
  }

  /** Playback head in frames, unwrapped from the unsigned 32-bit counter. */
  private fun headFrames(t: AudioTrack): Long = t.playbackHeadPosition.toLong() and 0xFFFFFFFFL

  override fun flushPlayback() {
    synchronized(queueLock) {
      queue.clear()
      queuedBytes = 0
      flushGen++
    }
    track?.let {
      try {
        it.pause()
        it.flush()
        it.play()
      } catch (_: Exception) {}
    }
    if (audible) setAudible(false)
  }

  override fun stopPlayback() {
    playing = false
    synchronized(queueLock) {
      queue.clear()
      queuedBytes = 0
      flushGen++
      queueLock.notifyAll()
    }
    track?.let {
      try { it.pause(); it.flush() } catch (_: Exception) {}
    }
    writerThread?.join(500)
    writerThread = null
    track?.release()
    track = null
    if (audible) setAudible(false)
  }

  @Synchronized
  private fun setAudible(v: Boolean) {
    if (audible == v) return
    audible = v
    emitOnPlaybackState(Arguments.createMap().apply { putBoolean("playing", v) })
    if (!v) emitOnPlaybackLevel(Arguments.createMap().apply { putDouble("level", 0.0) })
  }

  // ------------------------------------------------------------------ helpers

  private fun emitError(source: String, message: String) {
    Log.w(TAG, "$source: $message")
    emitOnAudioError(Arguments.createMap().apply {
      putString("source", source)
      putString("message", message)
    })
  }

  companion object {
    private const val TAG = "VoiceAudio"
    private const val MAX_QUEUED_MS = 30_000
    private const val SLICE_MS = 20

    /** RMS of PCM16 LE mapped to a 0..1 loudness that looks good on an orb. */
    fun rmsLevel(buf: ByteArray, len: Int): Double = rmsLevel(buf, 0, len)

    fun rmsLevel(buf: ByteArray, off: Int, len: Int): Double {
      var sum = 0.0
      var n = 0
      var i = off
      while (i + 1 < off + len) {
        val s = ((buf[i + 1].toInt() shl 8) or (buf[i].toInt() and 0xFF)).toShort().toDouble()
        sum += s * s
        n++
        i += 2
      }
      if (n == 0) return 0.0
      val rms = sqrt(sum / n) / 32768.0
      // ~-50 dBFS -> 0, ~-10 dBFS -> 1
      val db = 20 * kotlin.math.log10(rms + 1e-9)
      return ((db + 50) / 40).coerceIn(0.0, 1.0)
    }
  }
}
