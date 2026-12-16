package com.valeo.companion.qc

import android.app.Application
import android.bluetooth.BluetoothAdapter
import android.bluetooth.BluetoothDevice
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.SharedPreferences
import android.content.pm.PackageManager
import android.os.Build
import android.util.Log
import androidx.localbroadcastmanager.content.LocalBroadcastManager
import com.oudmon.ble.base.bluetooth.BleAction
import com.oudmon.ble.base.bluetooth.BleOperateManager
import com.oudmon.ble.base.bluetooth.DeviceManager
import com.oudmon.ble.base.bluetooth.QCBluetoothCallbackCloneReceiver
import com.oudmon.ble.base.communication.Constants
import com.oudmon.ble.base.communication.LargeDataHandler
import java.util.concurrent.CopyOnWriteArraySet

/**
 * Process-wide owner of the QC Wireless SDK.
 *
 * The SDK is a singleton that reports GATT events through LocalBroadcastManager,
 * so it is initialised once from MainApplication (as the vendor sample does),
 * independent of whether React Native is running. The RN module subscribes
 * here for connection events.
 */
object QcSdk {
  private const val TAG = "QcWireless"

  fun interface Listener {
    fun onConnection(state: String, mac: String)
  }

  private val listeners = CopyOnWriteArraySet<Listener>()
  private var initialised = false

  /** True after onServiceDiscovered: only then may commands be sent. */
  @Volatile var ready = false
    private set

  /** Set from SetTimeRsp; decides which sleep sync API to use. */
  @Volatile var newSleepProtocol = false

  @Volatile var firmwareVersion = ""
    private set
  @Volatile var hardwareVersion = ""
    private set

  private var prefs: SharedPreferences? = null

  /** Last watch that reached "ready"; reconnected automatically on launch. */
  val savedMac: String get() = prefs?.getString(KEY_MAC, "") ?: ""
  val savedName: String get() = prefs?.getString(KEY_NAME, "") ?: ""

  fun forget() {
    Log.i(TAG, "forget saved watch")
    prefs?.edit()?.clear()?.apply()
  }

  private fun save(mac: String) {
    val name = DeviceManager.getInstance().deviceName ?: ""
    Log.i(TAG, "save watch mac=$mac name=$name")
    prefs?.edit()?.putString(KEY_MAC, mac)?.putString(KEY_NAME, name)?.apply()
  }

  private const val KEY_MAC = "mac"
  private const val KEY_NAME = "name"

  val currentMac: String
    get() = DeviceManager.getInstance().deviceAddress ?: ""

  fun addListener(l: Listener) = listeners.add(l)
  fun removeListener(l: Listener) = listeners.remove(l)

  private fun emit(state: String, mac: String) {
    listeners.forEach { it.onConnection(state, mac) }
  }

  @Synchronized
  fun init(app: Application) {
    if (initialised) return
    initialised = true
    Log.i(TAG, "init")
    prefs = app.getSharedPreferences("qc_wireless", Context.MODE_PRIVATE)
    try {
      BleOperateManager.getInstance(app)
      BleOperateManager.getInstance().init()
      LocalBroadcastManager.getInstance(app)
        .registerReceiver(GattReceiver(), BleAction.getIntentFilter())
      val adapterFilter = BleAction.getDeviceIntentFilter()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
        // System broadcasts still reach a not-exported receiver.
        app.registerReceiver(AdapterReceiver(), adapterFilter, Context.RECEIVER_NOT_EXPORTED)
      } else {
        app.registerReceiver(AdapterReceiver(), adapterFilter)
      }
      reconnectSaved(app)
    } catch (t: Throwable) {
      // Never take the app down because the wearable stack failed to start.
      Log.e(TAG, "QC SDK init failed", t)
    }
  }

  private fun reconnectSaved(app: Application) {
    val mac = savedMac
    if (mac.isEmpty()) return
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
      app.checkSelfPermission(android.Manifest.permission.BLUETOOTH_CONNECT) !=
      PackageManager.PERMISSION_GRANTED
    ) {
      Log.w(TAG, "saved watch $mac: no BLUETOOTH_CONNECT yet, not reconnecting")
      return
    }
    Log.i(TAG, "reconnecting saved watch $mac")
    DeviceManager.getInstance().deviceAddress = mac
    if (savedName.isNotEmpty()) DeviceManager.getInstance().deviceName = savedName
    BleOperateManager.getInstance().setNeedConnect(true)
    BleOperateManager.getInstance().connectDirectly(mac)
  }

  /** GATT-level callbacks from the SDK. */
  private class GattReceiver : QCBluetoothCallbackCloneReceiver() {
    override fun connectStatue(device: BluetoothDevice?, connected: Boolean) {
      val mac = device?.address ?: currentMac
      Log.i(TAG, "gatt: connectStatue connected=$connected mac=$mac")
      if (device != null && connected) {
        try {
          device.name?.let { DeviceManager.getInstance().deviceName = it }
        } catch (_: SecurityException) {
          // BLUETOOTH_CONNECT revoked mid-session; the name is cosmetic.
        }
        emit("connected", mac)
      } else {
        ready = false
        emit("disconnected", mac)
      }
    }

    override fun onServiceDiscovered() {
      // Required by the SDK before any large-data sync (sleep, SpO2, ...).
      Log.i(TAG, "gatt: services discovered, initEnable(), ready")
      LargeDataHandler.getInstance().initEnable()
      ready = true
      save(currentMac)
      emit("ready", currentMac)
    }

    override fun onCharacteristicRead(uuid: String?, data: ByteArray?) {
      if (uuid == null || data == null) return
      val value = String(data, Charsets.UTF_8)
      Log.i(TAG, "gatt: read $uuid = $value")
      when (uuid) {
        Constants.CHAR_FIRMWARE_REVISION.toString() -> firmwareVersion = value
        Constants.CHAR_HW_REVISION.toString() -> hardwareVersion = value
      }
    }
  }

  /** Phone Bluetooth switched off/on: mirror the vendor sample's reconnect logic. */
  private class AdapterReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
      if (intent.action != BluetoothAdapter.ACTION_STATE_CHANGED) return
      val manager = BleOperateManager.getInstance()
      Log.i(TAG, "adapter: state=${intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1)}")
      when (intent.getIntExtra(BluetoothAdapter.EXTRA_STATE, -1)) {
        BluetoothAdapter.STATE_OFF -> {
          manager.setBluetoothTurnOff(false)
          manager.disconnect()
          ready = false
          emit("bluetoothOff", currentMac)
        }
        BluetoothAdapter.STATE_ON -> {
          manager.setBluetoothTurnOff(true)
          val mac = currentMac
          if (mac.isNotEmpty()) {
            emit("connecting", mac)
            manager.connectDirectly(mac)
          }
        }
      }
    }
  }
}
