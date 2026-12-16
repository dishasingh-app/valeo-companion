package com.valeo.companion.qc

import android.bluetooth.BluetoothDevice
import android.bluetooth.BluetoothManager
import android.bluetooth.le.ScanResult
import android.content.Context
import android.os.Handler
import android.os.Looper
import android.util.Log
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.WritableArray
import com.facebook.react.bridge.WritableMap
import com.facebook.react.module.annotations.ReactModule
import com.oudmon.ble.base.bean.SleepDisplay
import com.oudmon.ble.base.bluetooth.BleOperateManager
import com.oudmon.ble.base.bluetooth.DeviceManager
import com.oudmon.ble.base.bluetooth.ListenerKey
import com.oudmon.ble.base.communication.CommandHandle
import com.oudmon.ble.base.communication.Constants
import com.oudmon.ble.base.communication.ICommandResponse
import com.oudmon.ble.base.communication.LargeDataHandler
import com.oudmon.ble.base.communication.req.BloodOxygenSettingReq
import com.oudmon.ble.base.communication.req.HeartRateSettingReq
import com.oudmon.ble.base.communication.req.PressureReq
import com.oudmon.ble.base.communication.req.PressureSettingReq
import com.oudmon.ble.base.communication.req.ReadDetailSportDataReq
import com.oudmon.ble.base.communication.req.ReadHeartRateReq
import com.oudmon.ble.base.communication.req.SetTimeReq
import com.oudmon.ble.base.communication.req.SimpleKeyReq
import com.oudmon.ble.base.communication.responseImpl.DeviceNotifyListener
import com.oudmon.ble.base.communication.rsp.BaseRspCmd
import com.oudmon.ble.base.communication.rsp.BatteryRsp
import com.oudmon.ble.base.communication.rsp.DeviceNotifyRsp
import com.oudmon.ble.base.communication.rsp.BloodOxygenSettingRsp
import com.oudmon.ble.base.communication.rsp.HeartRateSettingRsp
import com.oudmon.ble.base.communication.rsp.PressureRsp
import com.oudmon.ble.base.communication.rsp.PressureSettingRsp
import com.oudmon.ble.base.communication.rsp.ReadDetailSportDataRsp
import com.oudmon.ble.base.communication.rsp.ReadHeartRateRsp
import com.oudmon.ble.base.communication.rsp.SetTimeRsp
import com.oudmon.ble.base.communication.rsp.StartHeartRateRsp
import com.oudmon.ble.base.communication.rsp.TodaySportDataRsp
import com.oudmon.ble.base.scan.BleScannerHelper
import com.oudmon.ble.base.scan.ScanRecord
import com.oudmon.ble.base.scan.ScanWrapperCallback
import com.oudmon.ble.base.util.DateUtil
import com.oudmon.ble.base.util.SleepAnalyzerUtils
import com.valeo.companion.specs.NativeQcWirelessSpec
import java.util.concurrent.atomic.AtomicBoolean

/**
 * React Native bridge for the QC Wireless SDK.
 *
 * Every SDK call is callback-based; each is wrapped in a [Once], which settles
 * the JS promise exactly once and rejects with E_TIMEOUT if the watch never
 * answers (unsupported command, out of range, ...).
 */
@ReactModule(name = NativeQcWirelessSpec.NAME)
class QcWirelessModule(context: ReactApplicationContext) :
  NativeQcWirelessSpec(context), QcSdk.Listener {

  private val main = Handler(Looper.getMainLooper())
  private val commands: CommandHandle get() = CommandHandle.getInstance()
  private val manager: BleOperateManager get() = BleOperateManager.getInstance()

  init {
    QcSdk.addListener(this)
  }

  override fun invalidate() {
    QcSdk.removeListener(this)
    stopScanInternal("invalidated")
    setLiveUpdates(false)
    super.invalidate()
  }

  // ---------------------------------------------------------------- state

  override fun isBluetoothEnabled(): Boolean {
    val bm = reactApplicationContext.getSystemService(Context.BLUETOOTH_SERVICE) as BluetoothManager?
    return bm?.adapter?.isEnabled == true
  }

  override fun isConnected(): Boolean = QcSdk.ready && manager.isConnected

  override fun getSavedDevice(): WritableMap = Arguments.createMap().apply {
    putString("mac", QcSdk.savedMac)
    putString("name", QcSdk.savedName)
  }

  override fun onConnection(state: String, mac: String) {
    Log.i(TAG, "connection: $state mac=$mac pending=${pendingConnect != null}")
    emitOnConnectionChange(Arguments.createMap().apply {
      putString("state", state)
      putString("mac", mac)
    })
    val pending = pendingConnect ?: return
    when (state) {
      "ready" -> {
        pendingConnect = null
        // Tell the watch pairing finished (vendor sample does this after binding).
        commands.executeReqCmdNoCallback(SimpleKeyReq(Constants.CMD_BIND_SUCCESS))
        pending.resolve(null)
      }
      "bluetoothOff" -> {
        pendingConnect = null
        pending.reject("E_BLUETOOTH_OFF", "Bluetooth was switched off")
      }
      // Dropped before services were discovered: not a supported watch, or out of range.
      "disconnected" -> {
        pendingConnect = null
        manager.setNeedConnect(false)
        pending.reject("E_CONNECT_FAILED", "The device disconnected before it was ready")
      }
    }
  }

  // ---------------------------------------------------------------- scan

  private var scanning = false
  private val seen = HashSet<String>()
  private var rawResults = 0
  private val stopScanRunnable = Runnable { stopScanInternal("timeout") }

  private val scanCallback = object : ScanWrapperCallback {
    override fun onStart() {
      Log.i(TAG, "scan: SDK onStart")
    }
    override fun onStop() {
      Log.i(TAG, "scan: SDK onStop")
    }
    override fun onScanFailed(errorCode: Int) {
      // 1 already started, 2 app registration failed, 3 internal, 4 unsupported, 6 too frequent
      Log.e(TAG, "scan: failed errorCode=$errorCode")
      stopScanInternal("failed:$errorCode")
    }
    override fun onParsedData(device: BluetoothDevice?, scanRecord: ScanRecord?) {}
    override fun onBatchScanResults(results: MutableList<ScanResult>?) {}

    override fun onLeScan(device: BluetoothDevice?, rssi: Int, scanRecord: ByteArray?) {
      if (device == null) return
      rawResults++
      val name = try { device.name } catch (e: SecurityException) {
        Log.w(TAG, "scan: no BLUETOOTH_CONNECT, cannot read device name", e)
        null
      }
      synchronized(seen) { if (!seen.add(device.address)) return }
      // Log every new address, named or not: rings often advertise without a name.
      Log.i(TAG, "scan: found mac=${device.address} name=${name ?: "<none>"} rssi=$rssi")
      emitOnScanResult(Arguments.createMap().apply {
        putString("mac", device.address)
        putString("name", name ?: "")
        putInt("rssi", rssi)
      })
    }
  }

  override fun startScan(timeoutMs: Double) {
    main.post {
      stopScanInternal("restart", emit = false)
      synchronized(seen) { seen.clear() }
      rawResults = 0
      Log.i(TAG, "scan: start timeout=${timeoutMs.toLong()}ms bluetoothOn=${isBluetoothEnabled()}")
      try {
        BleScannerHelper.getInstance().reSetCallback()
        BleScannerHelper.getInstance().scanDevice(reactApplicationContext, null, scanCallback)
        scanning = true
        main.postDelayed(stopScanRunnable, timeoutMs.toLong().coerceIn(3_000, 60_000))
      } catch (e: SecurityException) {
        Log.e(TAG, "scan: permission denied", e)
        emitOnScanStopped(Arguments.createMap().apply { putString("reason", "permission") })
      }
    }
  }

  override fun stopScan() {
    main.post { stopScanInternal("stopped") }
  }

  private fun stopScanInternal(reason: String, emit: Boolean = true) {
    main.removeCallbacks(stopScanRunnable)
    if (!scanning) return
    scanning = false
    Log.i(TAG, "scan: stop reason=$reason callbacks=$rawResults unique=${synchronized(seen) { seen.size }}")
    try {
      BleScannerHelper.getInstance().stopScan(reactApplicationContext)
    } catch (_: SecurityException) {}
    if (emit) emitOnScanStopped(Arguments.createMap().apply { putString("reason", reason) })
  }

  // ---------------------------------------------------------------- connection

  @Volatile private var pendingConnect: Once? = null

  override fun connect(mac: String, timeoutMs: Double, promise: Promise) {
    Log.i(TAG, "connect: mac=$mac timeout=${timeoutMs.toLong()}ms ready=${QcSdk.ready}")
    main.post {
      stopScanInternal("connecting")
      if (QcSdk.ready && QcSdk.currentMac.equals(mac, ignoreCase = true) && manager.isConnected) {
        promise.resolve(null)
        return@post
      }
      pendingConnect?.reject("E_SUPERSEDED", "A newer connect() replaced this one")
      pendingConnect = Once(promise, timeoutMs.toLong().coerceIn(5_000, 60_000), "connect")
      DeviceManager.getInstance().deviceAddress = mac
      manager.setNeedConnect(true) // let the SDK auto-reconnect after drops
      onConnection("connecting", mac)
      try {
        manager.connectDirectly(mac)
      } catch (e: SecurityException) {
        Log.e(TAG, "connect: permission denied", e)
        pendingConnect?.reject("E_PERMISSION", "Bluetooth permission missing")
        pendingConnect = null
      }
    }
  }

  override fun disconnect(promise: Promise) {
    Log.i(TAG, "disconnect")
    manager.setNeedConnect(false)
    manager.disconnect()
    promise.resolve(null)
  }

  override fun unbind(promise: Promise) {
    Log.i(TAG, "unbind")
    manager.unBindDevice()
    DeviceManager.getInstance().reSet()
    QcSdk.forget()
    promise.resolve(null)
  }

  // ---------------------------------------------------------------- commands

  override fun syncTime(promise: Promise) = whenReady(promise) {
    val once = Once(promise, CMD_TIMEOUT, "syncTime")
    commands.executeReqCmd(SetTimeReq(0), ICommandResponse<SetTimeRsp> { rsp ->
      QcSdk.newSleepProtocol = rsp.mNewSleepProtocol
      once.resolve(Arguments.createMap().apply {
        putBoolean("temperature", rsp.mSupportTemperature)
        putBoolean("bloodOxygen", rsp.mSupportBloodOxygen)
        putBoolean("bloodPressure", rsp.mSupportBloodPressure)
        putBoolean("manualHeartRate", rsp.mSupportManualHeart)
        putBoolean("oneKeyCheck", rsp.mSupportOneKeyCheck)
        putBoolean("weather", rsp.mSupportWeather)
        putBoolean("newSleepProtocol", rsp.mNewSleepProtocol)
        putInt("maxWatchFace", rsp.mMaxWatchFace)
      })
    })
  }

  override fun getBattery(promise: Promise) = whenReady(promise) {
    val once = Once(promise, CMD_TIMEOUT, "getBattery")
    commands.executeReqCmd(
      SimpleKeyReq(Constants.CMD_GET_DEVICE_ELECTRICITY_VALUE),
      ICommandResponse<BatteryRsp> { rsp -> once.resolveIfOk(rsp) { rsp.batteryValue } },
    )
  }

  override fun getTodaySummary(promise: Promise) = whenReady(promise) {
    val once = Once(promise, CMD_TIMEOUT, "getTodaySummary")
    commands.executeReqCmd(
      SimpleKeyReq(Constants.CMD_GET_STEP_TODAY),
      ICommandResponse<TodaySportDataRsp> { rsp ->
        once.resolveIfOk(rsp) {
          val t = rsp.sportTotal
          Log.i(TAG, "today: steps=${t?.totalSteps} run=${t?.runningSteps} kcal=${t?.calorie} dist=${t?.walkDistance} sleep=${t?.sleepDuration}")
          Arguments.createMap().apply {
            putInt("totalSteps", t?.totalSteps ?: 0)
            putInt("runningSteps", t?.runningSteps ?: 0)
            putInt("calorie", t?.calorie ?: 0)
            putInt("walkDistance", t?.walkDistance ?: 0)
            putInt("sportDuration", t?.sportDuration ?: 0)
            putInt("sleepDuration", t?.sleepDuration ?: 0)
          }
        }
      },
    )
  }

  // ---------------------------------------------------------------- monitoring

  /** Reads HR, SpO2 and stress switches one after another (the watch is serial). */
  private fun readMonitoring(onDone: (WritableMap) -> Unit) {
    val out = Arguments.createMap()
    commands.executeReqCmd(HeartRateSettingReq.getReadInstance(), ICommandResponse<HeartRateSettingRsp> { hr ->
      out.putBoolean("heartRate", hr.isEnable)
      out.putInt("heartIntervalMinutes", hr.heartInterval)
      commands.executeReqCmd(BloodOxygenSettingReq.getReadInstance(), ICommandResponse<BloodOxygenSettingRsp> { ox ->
        out.putBoolean("spo2", ox.isEnable)
        commands.executeReqCmd(PressureSettingReq.getReadInstance(), ICommandResponse<PressureSettingRsp> { st ->
          out.putBoolean("stress", st.isEnable)
          onDone(out)
        })
      })
    })
  }

  override fun getMonitoring(promise: Promise) = whenReady(promise) {
    val once = Once(promise, CMD_TIMEOUT * 3, "getMonitoring")
    readMonitoring { once.resolve(it) }
  }

  override fun setMonitoring(
    heartRate: Boolean,
    heartIntervalMinutes: Double,
    spo2: Boolean,
    stress: Boolean,
    promise: Promise,
  ) = whenReady(promise) {
    val interval = listOf(10, 15, 20, 30, 60)
      .minByOrNull { kotlin.math.abs(it - heartIntervalMinutes.toInt()) } ?: 10
    Log.i(TAG, "setMonitoring: hr=$heartRate/$interval min spo2=$spo2 stress=$stress")
    val once = Once(promise, CMD_TIMEOUT * 6, "setMonitoring")
    commands.executeReqCmd(HeartRateSettingReq.getWriteInstance(heartRate, interval), ICommandResponse<HeartRateSettingRsp> {
      commands.executeReqCmd(BloodOxygenSettingReq.getWriteInstance(spo2), ICommandResponse<BloodOxygenSettingRsp> {
        commands.executeReqCmd(PressureSettingReq.getWriteInstance(stress), ICommandResponse<PressureSettingRsp> {
          // Read back what the watch actually stored.
          readMonitoring { once.resolve(it) }
        })
      })
    })
  }

  override fun getStepDetails(dayOffset: Double, promise: Promise) = whenReady(promise) {
    val once = Once(promise, CMD_TIMEOUT, "getStepDetails")
    // 96 slots of 15 minutes; the watch keeps 7 days.
    commands.executeReqCmd(
      ReadDetailSportDataReq(dayOffset.toInt(), 0, 95),
      ICommandResponse<ReadDetailSportDataRsp> { rsp ->
        val list = rsp.bleStepDetailses.orEmpty()
        Log.i(TAG, "getStepDetails day -${dayOffset.toInt()}: ${list.size} slots, total walk=${list.sumOf { it.walkSteps }} run=${list.sumOf { it.runSteps }}")
        once.resolveIfOk(rsp) {
          Arguments.createArray().apply {
            list.forEach { d ->
              pushMap(Arguments.createMap().apply {
                putInt("year", d.year)
                putInt("month", d.month)
                putInt("day", d.day)
                putInt("timeIndex", d.timeIndex)
                putInt("walkSteps", d.walkSteps)
                putInt("runSteps", d.runSteps)
                putInt("calorie", d.calorie)
                putInt("distance", d.distance)
              })
            }
          }
        }
      },
    )
  }

  override fun getSleep(dayOffset: Double, promise: Promise) = whenReady(promise) {
    val once = Once(promise, LARGE_DATA_TIMEOUT, "getSleep")
    val newProtocol = QcSdk.newSleepProtocol
    val callback = { display: SleepDisplay? ->
      Log.i(TAG, "getSleep day -${dayOffset.toInt()} new=$newProtocol: sleep=${display?.sleepTime} wake=${display?.wakeTime} total=${display?.totalSleepDuration} deep=${display?.deepSleepDuration} light=${display?.shallowSleepDuration} segments=${display?.list?.joinToString { "${it.sleepStart}-${it.sleepEnd}:${it.type}" }}")
      once.resolve(sleepToMap(display, newProtocol))
    }
    if (newProtocol) {
      LargeDataHandler.getInstance().syncSleepList(dayOffset.toInt()) { callback(it) }
    } else {
      SleepAnalyzerUtils.getInstance()
        .syncSleepReturnSleepDisplay(QcSdk.currentMac, dayOffset.toInt()) { callback(it) }
    }
  }

  override fun getHeartRate(dayOffset: Double, promise: Promise) = whenReady(promise) {
    // Per the SDK doc: local "now" (unix s + tz offset), minus whole days. 3 days max.
    val tzSeconds = (ReadHeartRateRsp.getTimeZone() * 3600).toInt()
    val nowTime = DateUtil().unixTimestamp + tzSeconds - dayOffset.toLong() * 86_400
    var last: ReadHeartRateRsp? = null
    val once = Once(promise, CMD_TIMEOUT, "getHeartRate") {
      // Multi-packet reply that never flagged its end: use what arrived.
      last?.let { heartToMap(it) }
    }
    commands.executeReqCmd(ReadHeartRateReq(nowTime), ICommandResponse<ReadHeartRateRsp> { rsp ->
      last = rsp
      Log.d(TAG, "getHeartRate: packet end=${rsp.isEndFlag} utc=${rsp.getmUtcTime()} n=${rsp.getmHeartRateArray()?.size}")
      if (rsp.isEndFlag) once.resolveIfOk(rsp) { heartToMap(rsp) }
    })
  }

  override fun getSpO2(promise: Promise) = whenReady(promise) {
    val once = Once(promise, LARGE_DATA_TIMEOUT, "getSpO2")
    LargeDataHandler.getInstance().syncBloodOxygenWithCallback { list ->
      Log.i(TAG, "spo2: ${list?.size ?: 0} days " + list.orEmpty().joinToString { "${it.dateStr}@${it.unix_time} min=${it.minArray} max=${it.maxArray}" })
      once.resolve(Arguments.createArray().apply {
        list.orEmpty().forEach { e ->
          pushMap(Arguments.createMap().apply {
            putString("date", e.dateStr ?: "")
            putDouble("unixTime", e.unix_time.toDouble())
            putArray("min", intArray(e.minArray))
            putArray("max", intArray(e.maxArray))
          })
        }
      })
    }
  }

  override fun getStress(dayOffset: Double, promise: Promise) = whenReady(promise) {
    var last: PressureRsp? = null
    val once = Once(promise, CMD_TIMEOUT, "getStress") { last?.let { stressToMap(it) } }
    commands.executeReqCmd(
      PressureReq(dayOffset.toInt().toByte()),
      ICommandResponse<PressureRsp> { rsp ->
        last = rsp
        Log.d(TAG, "getStress: packet end=${rsp.isEndFlag} n=${rsp.pressureArray?.size}")
        if (rsp.isEndFlag) once.resolveIfOk(rsp) { stressToMap(rsp) }
      },
    )
  }

  override fun measure(kind: String, promise: Promise) = whenReady(promise) {
    // A manual reading takes 30-60 s on the wrist; intermediate packets carry 0.
    val once = Once(promise, MEASURE_TIMEOUT, "measure:$kind")
    val cb = ICommandResponse<StartHeartRateRsp> { rsp ->
      val err = rsp.errCode.toInt()
      val value = rsp.value.toInt() and 0xff
      val sbp = rsp.sbp.toInt() and 0xff
      Log.d(TAG, "measure:$kind packet err=$err value=$value sbp=$sbp")
      if (err != 0 || value > 0 || sbp > 0) {
        once.resolve(Arguments.createMap().apply {
          putString("kind", kind)
          putInt("value", value)
          putInt("sbp", sbp)
          putInt("dbp", rsp.dbp.toInt() and 0xff)
          putInt("errorCode", err)
        })
      }
    }
    when (kind) {
      "heartRate" -> manager.manualModeHeart(cb)
      "bloodPressure" -> manager.manualModeBP(cb)
      "spo2" -> manager.manualModeSpO2(cb)
      "stress" -> manager.manualModePressure(cb)
      else -> once.reject("E_ARG", "Unknown measurement kind: $kind")
    }
  }

  // ---------------------------------------------------------------- live data

  private var liveListener: DeviceNotifyListener? = null

  override fun setLiveUpdates(enabled: Boolean) {
    if (enabled && liveListener == null) {
      val l = object : DeviceNotifyListener() {
        override fun onDataResponse(rsp: DeviceNotifyRsp?) {
          if (rsp == null || rsp.status != BaseRspCmd.RESULT_OK) return
          Log.d(TAG, "live: dataType=${rsp.dataType}")
          // 1 HR, 2 BP, 3 SpO2, 4 steps, 5 temperature, 7 new workout.
          emitOnLiveData(Arguments.createMap().apply { putInt("dataType", rsp.dataType) })
        }
      }
      liveListener = l
      manager.addOutDeviceListener(ListenerKey.Heart, l)
    } else if (!enabled && liveListener != null) {
      manager.removeNotifyListener(ListenerKey.Heart)
      liveListener = null
    }
  }

  // ---------------------------------------------------------------- helpers

  private inline fun whenReady(promise: Promise, block: () -> Unit) {
    if (!QcSdk.ready) {
      Log.w(TAG, "command rejected: watch not ready")
      promise.reject("E_NOT_CONNECTED", "Wearable is not connected")
      return
    }
    try {
      block()
    } catch (e: SecurityException) {
      promise.reject("E_PERMISSION", "Bluetooth permission missing", e)
    } catch (e: Exception) {
      Log.e(TAG, "command failed in SDK", e)
      promise.reject("E_SDK", e.message ?: "QC SDK error", e)
    }
  }

  /** Settles a promise once; on timeout uses [fallback] if it returns non-null. */
  private inner class Once(
    private val promise: Promise,
    timeoutMs: Long,
    private val label: String,
    private val fallback: (() -> Any?)? = null,
  ) {
    private val done = AtomicBoolean(false)
    private val started = System.currentTimeMillis()
    private val timeout = Runnable {
      Log.w(TAG, "$label: timeout after ${timeoutMs}ms")
      val value = fallback?.invoke()
      if (value != null) resolve(value) else reject("E_TIMEOUT", "$label: no reply from wearable")
    }

    init {
      Log.d(TAG, "$label: sent")
      main.postDelayed(timeout, timeoutMs)
    }

    private fun elapsed() = System.currentTimeMillis() - started

    fun resolve(value: Any?) {
      if (done.compareAndSet(false, true)) {
        main.removeCallbacks(timeout)
        Log.i(TAG, "$label: ok in ${elapsed()}ms -> ${summary(value)}")
        promise.resolve(value)
      }
    }

    fun reject(code: String, message: String) {
      if (done.compareAndSet(false, true)) {
        main.removeCallbacks(timeout)
        Log.w(TAG, "$label: $code $message (${elapsed()}ms)")
        promise.reject(code, message)
      }
    }

    inline fun resolveIfOk(rsp: BaseRspCmd, map: () -> Any?) {
      if (rsp.status == BaseRspCmd.RESULT_OK) resolve(map())
      else reject("E_DEVICE", "$label: device returned status ${rsp.status}")
    }
  }

  private fun summary(value: Any?): String {
    val text = value?.toString() ?: "null"
    return if (text.length > 300) text.take(300) + "…" else text
  }

  private fun sleepToMap(display: SleepDisplay?, newProtocol: Boolean): WritableMap =
    Arguments.createMap().apply {
      val segments = display?.list.orEmpty()
      putBoolean("found", segments.isNotEmpty())
      putBoolean("newProtocol", newProtocol)
      putDouble("sleepTime", (display?.sleepTime ?: 0).toDouble())
      putDouble("wakeTime", (display?.wakeTime ?: 0).toDouble())
      putArray("segments", Arguments.createArray().apply {
        segments.forEach { s ->
          pushMap(Arguments.createMap().apply {
            putDouble("start", s.sleepStart.toDouble())
            putDouble("end", s.sleepEnd.toDouble())
            putInt("type", s.type)
          })
        }
      })
    }

  private fun heartToMap(rsp: ReadHeartRateRsp): WritableMap = Arguments.createMap().apply {
    val values = rsp.getmHeartRateArray()?.map { it.toInt() and 0xff }.orEmpty()
    val nonZero = values.withIndex().filter { it.value > 0 }
    Log.i(TAG, "heart: utc=${rsp.getmUtcTime()} slots=${values.size} readings=${nonZero.size} " +
      nonZero.joinToString(limit = 60) { "${it.index * 5 / 60}:${"%02d".format(it.index * 5 % 60)}=${it.value}" })
    putDouble("utcTime", rsp.getmUtcTime().toDouble())
    putInt("intervalMinutes", 5)
    putArray("values", unsignedBytes(rsp.getmHeartRateArray()))
  }

  private fun stressToMap(rsp: PressureRsp): WritableMap = Arguments.createMap().apply {
    putInt("intervalMinutes", if (rsp.range > 0) rsp.range else 30)
    putArray("values", unsignedBytes(rsp.pressureArray))
  }

  private fun unsignedBytes(bytes: ByteArray?): WritableArray =
    Arguments.createArray().apply { bytes?.forEach { pushInt(it.toInt() and 0xff) } }

  private fun intArray(values: List<Int>?): WritableArray =
    Arguments.createArray().apply { values?.forEach { pushInt(it) } }

  companion object {
    private const val TAG = "QcWireless"
    private const val CMD_TIMEOUT = 15_000L
    private const val LARGE_DATA_TIMEOUT = 30_000L
    private const val MEASURE_TIMEOUT = 90_000L
  }
}
