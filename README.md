# Valeo Companion

Bare React Native app (Android first) that reads data from a QC Wireless smartwatch through a native bridge. Tabs: Today, BioTwin, Menu.

## Before the first Android build: add the watch SDK

The vendor SDK is not in this repo. Copy `qc_sdk.aar` from the QC Wireless SDK package to:

```
android/app/libs/qc_sdk.aar
```

Gradle loads it with `implementation(files("libs/qc_sdk.aar"))`, so the Android build fails without it.

## BioTwin voice assistant (Gemini Live POC)

Realtime voice-to-voice with the BioTwin: **BioTwin tab → Talk to your BioTwin**. The screen is reached through the `Voice` route.

The app streams mic audio over a WebSocket to a separate backend, [`valeo-voice-server`](https://github.com/dishasingh-app/valeo-voice-server) (private). That server holds the Gemini key and runs the Gemini Live session. `src/modules/voice/config.ts` picks the server:

| Build | Voice server |
|---|---|
| Release | Deployed on Render: `wss://valeo-voice-server.onrender.com/voice` |
| Debug | Local: `ws://localhost:8787/voice` (set `USE_DEPLOYED = true` to use Render instead) |

### Release APK (no local server needed)

```sh
nvm use                        # Node 22
npm ci
cd android && ./gradlew assembleRelease
# -> android/app/build/outputs/apk/release/app-release.apk (all ABIs, installs on any phone)
```

To install straight onto a connected device or emulator: `npm run android -- --mode release`. Add `--active-arch-only` for a much smaller APK; it is needed on emulators that are short of storage (otherwise INSTALL_FAILED_INSUFFICIENT_STORAGE).

The release build is signed with the shared `debug.keystore`. That's fine for sideloading but not for the Play Store. The Render free plan sleeps after 15 minutes idle, so the first voice session after that takes about a minute; open `https://valeo-voice-server.onrender.com/health` to wake it.

### Debug build with a local server

Run the demo on an Android phone over USB:

```sh
# 1. backend (needs GEMINI_API_KEY in valeo-voice-server/.env)
cd ../valeo-voice-server && npm start
# 2. Metro
npx react-native start --port 8082
# 3. phone: forwards Metro (8082), Reactotron (9090) and the voice server (8787), then launches
npm run phone          # with two devices attached: ANDROID_SERIAL=<serial> npm run phone
```

For a phone on Wi-Fi instead of USB, set `VOICE_SERVER_URL` in `src/modules/voice/config.ts` to the LAN URL the server prints at startup.

Code lives in `src/modules/voice/`:

- `screens/VoiceScreen` is the screen.
- `components/` holds the orb, the controls and the transcript.
- `hooks/useVoiceSession` binds the session to React.
- `services/` holds:
  - `VoiceSessionManager`: connection, reconnect, mute, interrupt
  - `VoiceEventHandler`: pure turn/transcript/state logic, unit tested
  - `GeminiSocketClient`: the WebSocket
  - `AudioManager`: the facade over the native module

Native audio is an app-local TurboModule (spec `src/modules/voice/native/NativeVoiceAudio.ts`, Android implementation `android/.../voice/VoiceAudioModule.kt`). Capture uses AudioRecord on `VOICE_COMMUNICATION` (hardware echo cancellation, so barge-in works on speakerphone), 16 kHz PCM16. Playback uses a streaming AudioTrack at 24 kHz with a bounded queue and instant flush on interrupt. iOS is not implemented yet: `TurboModuleRegistry.get` returns null there, and the screen shows a clear error.

## Toolchain

- Node 22 (`.nvmrc`), JDK 17. Metro crashes on Node 20 (`Promise.withResolvers is not a function`), so run `nvm use` first.
- Metro runs on port 8082: `npx react-native start --port 8082`
- Phone over USB: `npm run phone` (sets up `adb reverse` for Metro and Reactotron, then restarts the app)

---

This is a new [**React Native**](https://reactnative.dev) project, bootstrapped using [`@react-native-community/cli`](https://github.com/react-native-community/cli).

# Getting Started

> **Note**: Make sure you have completed the [Set Up Your Environment](https://reactnative.dev/docs/set-up-your-environment) guide before proceeding.

## Step 1: Start Metro

First, you will need to run **Metro**, the JavaScript build tool for React Native.

To start the Metro dev server, run the following command from the root of your React Native project:

```sh
# Using npm
npm start

# OR using Yarn
yarn start
```

## Step 2: Build and run your app

With Metro running, open a new terminal window/pane from the root of your React Native project, and use one of the following commands to build and run your Android or iOS app:

### Android

```sh
# Using npm
npm run android

# OR using Yarn
yarn android
```

### iOS

New apps use Swift Package Manager (SPM) for iOS dependencies. `init` sets this up for you, so you do not need CocoaPods or `pod install`.

```sh
# Using npm
npm run ios

# OR using Yarn
yarn ios
```

When you add or remove a native library, the next iOS build picks up the change. To refresh the Swift Package Manager setup by hand, run:

```sh
npx react-native spm update
```

If `init` printed a warning that the Swift Package Manager setup failed, run this command in the project folder, then try again:

```sh
npx react-native spm add --deintegrate
```

#### Using CocoaPods instead

To create a new app with CocoaPods, add `--skip-spm` to the `init` command:

```sh
npx @react-native-community/cli@latest init MyApp --skip-spm
```

To switch an existing app from Swift Package Manager to CocoaPods, run:

```sh
npx react-native spm deinit
bundle install
cd ios && bundle exec pod install
```

With CocoaPods, run `bundle exec pod install` again each time you update your native dependencies. For more information, see the [CocoaPods Getting Started guide](https://guides.cocoapods.org/using/getting-started.html).

If everything is set up correctly, you should see your new app running in the Android Emulator, iOS Simulator, or your connected device.

This is one way to run your app — you can also build it directly from Android Studio or Xcode.

## Step 3: Modify your app

Now that you have successfully run the app, let's make changes!

Open `App.tsx` in your text editor of choice and make some changes. When you save, your app will automatically update and reflect these changes — this is powered by [Fast Refresh](https://reactnative.dev/docs/fast-refresh).

When you want to forcefully reload, for example to reset the state of your app, you can perform a full reload:

- **Android**: Press the <kbd>R</kbd> key twice or select **"Reload"** from the **Dev Menu**, accessed via <kbd>Ctrl</kbd> + <kbd>M</kbd> (Windows/Linux) or <kbd>Cmd ⌘</kbd> + <kbd>M</kbd> (macOS).
- **iOS**: Press <kbd>R</kbd> in iOS Simulator.

## Congratulations! :tada:

You've successfully run and modified your React Native App. :partying_face:

### Now what?

- If you want to add this new React Native code to an existing application, check out the [Integration guide](https://reactnative.dev/docs/integration-with-existing-apps).
- If you're curious to learn more about React Native, check out the [docs](https://reactnative.dev/docs/getting-started).

# Troubleshooting

If you're having issues getting the above steps to work, see the [Troubleshooting](https://reactnative.dev/docs/troubleshooting) page.

# Learn More

To learn more about React Native, take a look at the following resources:

- [React Native Website](https://reactnative.dev) - learn more about React Native.
- [Getting Started](https://reactnative.dev/docs/environment-setup) - an **overview** of React Native and how setup your environment.
- [Learn the Basics](https://reactnative.dev/docs/getting-started) - a **guided tour** of the React Native **basics**.
- [Blog](https://reactnative.dev/blog) - read the latest official React Native **Blog** posts.
- [`@facebook/react-native`](https://github.com/facebook/react-native) - the Open Source; GitHub **repository** for React Native.
