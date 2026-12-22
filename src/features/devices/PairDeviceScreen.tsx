import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Backdrop,
  IconCircle,
  PrimaryButton,
  SmallButton,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { colors, radius, spacing } from '../../theme';
import { useAppState } from '../../state/AppState';
import {
  getProvider,
  QC_PROVIDER_ID,
  type DiscoveredDevice,
  type WearableDevice,
} from '../../devices';
import { QcWirelessProvider } from '../../devices/providers/QcWirelessProvider';
import {
  connectedWatch,
  ensureWatchHistory,
  getBackfillState,
  linkWatch,
  onBackfillChange,
  type BackfillState,
} from '../../api/watchSync';

function backfillText(b: BackfillState): string | null {
  switch (b.phase) {
    case 'reading':
      return `Reading 7 days from your watch · ${b.step}…`;
    case 'uploading':
      return 'Sending your history to Valeo…';
    case 'done':
      return 'Your history is with Valeo.';
    case 'failed':
      return `History not sent: ${b.message}. Building your BioTwin tries again.`;
    default:
      return null;
  }
}

type Phase =
  | 'starting'
  | 'unsupported'
  | 'denied'
  | 'bluetoothOff'
  | 'scanning'
  | 'scanned'
  | 'connecting'
  | 'connected'
  | 'error';

// Bottom sheet that scans for a Bluetooth watch (QC Wireless SDK) and pairs it.
// Works only in the Android app on a real phone: emulators have no BLE radio.
export function PairDeviceScreen() {
  const navigation = useNavigation();
  const { setDevice } = useAppState();
  const provider = getProvider(QC_PROVIDER_ID) as QcWirelessProvider;
  const [phase, setPhase] = useState<Phase>('starting');
  const [found, setFound] = useState<DiscoveredDevice[]>([]);
  const [paired, setPaired] = useState<WearableDevice | null>(null);
  const [message, setMessage] = useState('');
  const stopScan = useRef<(() => void) | null>(null);
  const [backfill, setBackfill] = useState(getBackfillState);
  useEffect(() => onBackfillChange(setBackfill), []);

  const start = useCallback(async () => {
    stopScan.current?.();
    setFound([]);
    setPhase('starting');
    if (!(await provider.isAvailable())) return setPhase('unsupported');
    // Already connected (the native side reconnects a saved watch at launch):
    // a connected watch doesn't advertise, so a scan would never find it.
    const current = connectedWatch(provider);
    if (current) {
      setDevice(current);
      setPaired(current);
      setPhase('connected');
      ensureWatchHistory(provider).catch(() => {});
      return;
    }
    if (!(await provider.requestPermissions())) return setPhase('denied');
    if (!provider.isBluetoothOn()) return setPhase('bluetoothOff');
    setPhase('scanning');
    stopScan.current = provider.scan({
      timeoutMs: 15_000,
      onDevice: d => setFound(list => [...list, d].sort(byNameThenSignal)),
      onStop: () => setPhase(p => (p === 'scanning' ? 'scanned' : p)),
    });
  }, [provider, setDevice]);

  useEffect(() => {
    start();
    return () => stopScan.current?.();
  }, [start]);

  const pair = async (d: DiscoveredDevice) => {
    stopScan.current?.();
    setPhase('connecting');
    setMessage(d.name);
    try {
      const device = await provider.connect(d.id);
      setDevice(device);
      setPaired(device);
      setPhase('connected');
      // In the background: closing the sheet doesn't stop it.
      linkWatch(provider, device);
    } catch (e) {
      setMessage((e as Error).message);
      setPhase('error');
    }
  };

  const useDemo = async () => {
    const mock = getProvider('mock');
    if (mock) setDevice(await mock.connect());
    navigation.goBack();
  };

  return (
    <View style={s.root}>
      <Backdrop id="pair" stops={['#14262A', '#0B1416', '#050607']} />
      <Pressable
        style={s.flex}
        onPress={navigation.goBack}
        accessibilityLabel="Close"
      />
      <View style={s.sheet}>
        <View style={s.between}>
          <T v="heading">Pair your watch</T>
          <Pressable onPress={navigation.goBack} hitSlop={10} style={s.close}>
            <Icon name="close" size={14} color={colors.inkMuted} />
          </Pressable>
        </View>

        {phase === 'starting' && (
          <Status spinner text="Getting Bluetooth ready…" />
        )}

        {phase === 'unsupported' && (
          <>
            <Status
              icon="bluetooth"
              text="Bluetooth pairing runs in the Android app on a phone. Emulators and iOS use the demo watch for now."
            />
            <PrimaryButton label="Use the demo watch" onPress={useDemo} />
          </>
        )}

        {phase === 'denied' && (
          <>
            <Status
              icon="bluetooth"
              text="Valeo needs the Nearby devices permission to find your watch. Nothing else on your phone is read."
            />
            <PrimaryButton label="Try again" onPress={start} />
          </>
        )}

        {phase === 'bluetoothOff' && (
          <>
            <Status
              icon="bluetooth"
              text="Turn on Bluetooth, keep the watch close, then try again."
            />
            <PrimaryButton label="Try again" onPress={start} />
          </>
        )}

        {(phase === 'scanning' || phase === 'scanned') && (
          <>
            <View style={s.scanHead}>
              {phase === 'scanning' ? (
                <ActivityIndicator color={colors.teal} />
              ) : (
                <Icon name="bluetooth" size={16} color={colors.inkMuted} />
              )}
              <T v="small" color={colors.inkMuted} style={s.flex}>
                {phase === 'scanning'
                  ? 'Looking for watches nearby. Wake the screen on your watch.'
                  : found.length
                  ? 'Tap your watch to pair.'
                  : 'No watches found. Is it charged and close by?'}
              </T>
            </View>
            {found.slice(0, 10).map(d => (
              <Pressable key={d.id} style={s.row} onPress={() => pair(d)}>
                <IconCircle name="watch" size={32} />
                <View style={s.flex}>
                  <T>{d.name || 'Unnamed device'}</T>
                  <T v="small" color={colors.inkFaint}>
                    {d.id} · {signalLabel(d.signal)}
                  </T>
                </View>
                <Icon name="chevron" size={12} color={colors.inkFaint} />
              </Pressable>
            ))}
            {phase === 'scanned' && (
              <SmallButton label="Scan again" onPress={start} />
            )}
          </>
        )}

        {phase === 'connecting' && (
          <Status
            spinner
            text={`Pairing with ${message}. Keep the watch next to your phone…`}
          />
        )}

        {phase === 'connected' && paired && (
          <>
            <Status
              icon="check"
              tone={colors.teal}
              text={`${paired.name} is paired${
                paired.batteryLevel != null
                  ? ` · battery ${paired.batteryLevel}%`
                  : ''
              }.`}
            />
            {backfillText(backfill) ? (
              <Status
                spinner={
                  backfill.phase === 'reading' || backfill.phase === 'uploading'
                }
                text={backfillText(backfill) as string}
              />
            ) : null}
            <PrimaryButton label="Done" onPress={navigation.goBack} />
          </>
        )}

        {phase === 'error' && (
          <>
            <Status
              icon="close"
              tone={colors.danger}
              text={`Couldn't pair: ${message}`}
            />
            <PrimaryButton label="Scan again" onPress={start} />
          </>
        )}
      </View>
    </View>
  );
}

// Named devices first (a watch usually advertises its model), then strongest signal.
function byNameThenSignal(a: DiscoveredDevice, b: DiscoveredDevice) {
  if (!!a.name !== !!b.name) return a.name ? -1 : 1;
  return (b.signal ?? -999) - (a.signal ?? -999);
}

function signalLabel(rssi?: number) {
  if (rssi == null) return 'signal unknown';
  if (rssi > -60) return 'very close';
  if (rssi > -75) return 'nearby';
  return 'far';
}

function Status({
  text,
  spinner,
  icon,
  tone = colors.inkMuted,
}: {
  text: string;
  spinner?: boolean;
  icon?: 'bluetooth' | 'check' | 'close';
  tone?: string;
}) {
  return (
    <View style={s.status}>
      {spinner ? (
        <ActivityIndicator color={colors.teal} />
      ) : icon ? (
        <Icon name={icon} size={18} color={tone} />
      ) : null}
      <T color={tone} style={s.flex}>
        {text}
      </T>
    </View>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    padding: spacing.lg,
    paddingBottom: spacing.xl,
    gap: spacing.md,
  },
  close: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceRaised,
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  status: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 52,
  },
});
