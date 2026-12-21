package com.valeo.facescan

import com.facebook.react.BaseReactPackage
import com.facebook.react.bridge.ModuleSpec
import com.facebook.react.bridge.NativeModule
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.module.model.ReactModuleInfo
import com.facebook.react.module.model.ReactModuleInfoProvider

/** Registered by autolinking (see react-native.config.js): the FaceScan module and the FaceScanView component. */
class FaceScanPackage : BaseReactPackage() {
  override fun getModule(name: String, reactContext: ReactApplicationContext): NativeModule? =
    if (name == NativeFaceScanSpec.NAME) FaceScanModule(reactContext) else null

  override fun getViewManagers(reactContext: ReactApplicationContext): List<ModuleSpec> =
    listOf(ModuleSpec.viewManagerSpec { FaceScanViewManager() })

  override fun getReactModuleInfoProvider() = ReactModuleInfoProvider {
    mapOf(
      NativeFaceScanSpec.NAME to ReactModuleInfo(
        name = NativeFaceScanSpec.NAME,
        className = NativeFaceScanSpec.NAME,
        canOverrideExistingModule = false,
        needsEagerInit = false,
        isCxxModule = false,
        isTurboModule = true,
      ),
    )
  }
}
