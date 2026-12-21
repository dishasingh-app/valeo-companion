package com.valeo.companion

import android.app.Application
import com.facebook.react.PackageList
import com.facebook.react.ReactApplication
import com.facebook.react.ReactHost
import com.facebook.react.ReactNativeApplicationEntryPoint.loadReactNative
import com.facebook.react.defaults.DefaultReactHost.getDefaultReactHost
import com.valeo.companion.qc.QcSdk
import com.valeo.companion.qc.QcWirelessPackage
import com.valeo.companion.voice.VoiceAudioPackage

class MainApplication : Application(), ReactApplication {

  override val reactHost: ReactHost by lazy {
    getDefaultReactHost(
      context = applicationContext,
      packageList =
        PackageList(this).packages.apply {
          // App-local native modules (not autolinked).
          add(QcWirelessPackage())
          add(VoiceAudioPackage())
        },
    )
  }

  override fun onCreate() {
    super.onCreate()
    // Start the wearable SDK early so reconnects work before JS is up.
    QcSdk.init(this)
    loadReactNative(this)
  }
}
