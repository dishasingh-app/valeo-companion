package com.valeo.facescan

import com.facebook.react.module.annotations.ReactModule
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.ViewManagerDelegate
import com.facebook.react.viewmanagers.FaceScanViewManagerDelegate
import com.facebook.react.viewmanagers.FaceScanViewManagerInterface

/** Fabric view manager for <FaceScanView>; props come from the codegen spec. */
@ReactModule(name = FaceScanViewManager.NAME)
class FaceScanViewManager :
  SimpleViewManager<FaceScanView>(), FaceScanViewManagerInterface<FaceScanView> {

  private val delegate = FaceScanViewManagerDelegate(this)

  override fun getDelegate(): ViewManagerDelegate<FaceScanView> = delegate

  override fun getName() = NAME

  override fun createViewInstance(context: ThemedReactContext) = FaceScanView(context)

  override fun setActive(view: FaceScanView, value: Boolean) = view.setActive(value)

  override fun setDurationSec(view: FaceScanView, value: Int) = view.setDurationSec(value)

  override fun setDebugOverlay(view: FaceScanView, value: Boolean) = view.setDebugOverlay(value)

  override fun onAfterUpdateTransaction(view: FaceScanView) {
    super.onAfterUpdateTransaction(view)
    view.applyProps()
  }

  override fun onDropViewInstance(view: FaceScanView) {
    view.release()
    super.onDropViewInstance(view)
  }

  override fun getExportedCustomDirectEventTypeConstants(): Map<String, Any> = mapOf(
    "topScanProgress" to mapOf("registrationName" to "onScanProgress"),
    "topScanQuality" to mapOf("registrationName" to "onScanQuality"),
    "topScanResult" to mapOf("registrationName" to "onScanResult"),
    "topScanError" to mapOf("registrationName" to "onScanError"),
  )

  companion object {
    const val NAME = "FaceScanView"
  }
}
