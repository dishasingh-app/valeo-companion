import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import Svg, { Path } from 'react-native-svg';
import {
  BackButton,
  Backdrop,
  Card,
  Chip,
  IconCircle,
  Label,
  PrimaryButton,
  ProgressBar,
  Screen,
  SmallButton,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { PaceBar, TwinFigure } from '../../components/visuals';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useAppState } from '../../state/AppState';
import { getProvider } from '../../devices';
import { colors, radius, spacing } from '../../theme';
import { sleepQuestion, twin, user, wearables } from '../../data/sample';
import {
  FaceScan,
  FaceScanView,
  type QualityIssue,
  type ScanProgress,
  type ScanResult,
} from '@valeo/face-scan';

type P<K extends keyof OnboardingStackParamList> = NativeStackScreenProps<
  OnboardingStackParamList,
  K
>;

// Back button, 4-segment progress and step label shared by steps 1–4.
function StepHeader({
  step,
  extra,
  onBack,
}: {
  step: number;
  extra?: string;
  onBack?: () => void;
}) {
  return (
    <View style={s.header}>
      <View style={s.headerRow}>
        {onBack ? (
          <BackButton onPress={onBack} />
        ) : (
          <View style={s.backSpacer} />
        )}
        <View style={s.segments}>
          {[1, 2, 3, 4].map(i => (
            <View
              key={i}
              style={[s.segment, i <= step && { backgroundColor: colors.ink }]}
            />
          ))}
        </View>
      </View>
      <Label>{`Step ${step} of 4${extra ? ` · ${extra}` : ''}`}</Label>
    </View>
  );
}

function Footer({ children }: { children: React.ReactNode }) {
  return <View style={s.footer}>{children}</View>;
}

// 1 · Welcome
export function WelcomeScreen({ navigation }: P<'Welcome'>) {
  return (
    <Screen
      edges={['top', 'bottom']}
      background={
        <Backdrop
          id="welcome"
          stops={['#4E5A4F', '#2C342E', '#0B0D0C', '#050607']}
        />
      }
    >
      <View style={s.welcomeTop}>
        <View style={s.brand}>
          <View style={s.brandDot} />
          <T v="heading">Valeo</T>
        </View>
        <Chip label={`Sponsored by ${user.employer}`} />
      </View>

      <View style={s.welcomeHero}>
        <View style={s.dataTag}>
          <Icon name="ring" size={10} color={colors.ink} />
          <T v="label" color={colors.ink}>
            {'HRV\n41 MS'}
          </T>
        </View>
        <TwinFigure height={280} id="welcome-twin" />
        <View style={[s.dataTag, s.dataTagLow]}>
          <T v="label" color={colors.ink}>
            {'RESTING HR\n64 BPM'}
          </T>
        </View>
      </View>

      <Label>AI BioTwin · Doctor-guided</Label>
      <T v="title" style={s.welcomeTitle}>
        Meet the living model of you.
      </T>
      <T color={colors.inkMuted}>
        Your BioTwin learns from your wearables, a face scan and a few
        questions, then tells you what to do next. Every day.
      </T>

      <Footer>
        <PrimaryButton
          label="Build my BioTwin"
          hint="4 min"
          onPress={() => navigation.navigate('ConnectDevice')}
        />
        <T v="small" color={colors.inkFaint} style={s.center}>
          Your employer only sees anonymised group data.
        </T>
      </Footer>
    </Screen>
  );
}

// 2 · Connect wearables (uses the device layer)
export function ConnectDeviceScreen({ navigation }: P<'ConnectDevice'>) {
  const { device } = useAppState();
  const [state, setState] = useState<Record<string, 'idle' | 'busy' | 'on'>>({
    'valeo-ring': 'on',
  });

  // The Bluetooth watch pairs in a sheet (scan, pick, connect) and lands in
  // app state; it shows as connected once a device is set.
  const rowState = (id: string) =>
    id === 'smartwatch' ? (device ? 'on' : 'idle') : state[id];

  // Apple Health, Oura and the rest are not integrated yet: they run through
  // the mock provider so the flow can be demoed.
  const connect = async (id: string, pair?: boolean) => {
    if (pair) return navigation.navigate('PairDevice');
    setState(v => ({ ...v, [id]: 'busy' }));
    const provider = getProvider('mock');
    if (
      provider &&
      (await provider.requestPermissions(['heartRate', 'sleep']))
    ) {
      await provider.connect();
      setState(v => ({ ...v, [id]: 'on' }));
    } else {
      setState(v => ({ ...v, [id]: 'idle' }));
    }
  };

  return (
    <Screen edges={['top', 'bottom']}>
      <StepHeader step={1} onBack={navigation.goBack} />
      <T v="title">Connect your wearables</T>
      <T color={colors.inkMuted} style={s.sub}>
        Your twin learns from every night of sleep and every heartbeat, with up
        to 90 days of history.
      </T>

      <View style={s.devicePhoto}>
        <Backdrop id="ring-photo" stops={['#3A3F44', '#1C2023', '#101214']} />
        <IconCircle name="ring" size={64} bg="rgba(0,0,0,0.35)" />
      </View>

      <Card style={s.list}>
        {wearables.map((w, i) => (
          <View key={w.id} style={[s.listRow, i > 0 && s.divider]}>
            <IconCircle name={w.icon} size={32} />
            <View style={s.flex}>
              <T>{w.name}</T>
              <T v="small" color={colors.inkFaint}>
                {w.detail}
              </T>
            </View>
            {rowState(w.id) === 'on' ? (
              <View style={s.connected}>
                <Icon name="check" size={13} color={colors.teal} />
                <T v="small" color={colors.teal}>
                  Connected
                </T>
              </View>
            ) : rowState(w.id) === 'busy' ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <SmallButton
                label="Connect"
                onPress={() => connect(w.id, 'pair' in w && w.pair)}
              />
            )}
          </View>
        ))}
      </Card>

      <Footer>
        <PrimaryButton
          label="Continue"
          onPress={() => navigation.navigate('FaceScan')}
        />
      </Footer>
    </Screen>
  );
}

// 3 · Face scan: front camera, on-device only (@valeo/face-scan).
const QUALITY_HINT: Record<QualityIssue, string> = {
  noFace: 'Centre your face in the frame',
  tooDark: 'Move to brighter light',
  moving: 'Hold still',
  lowSignal: 'Hold still in good light',
};

type ScanPhase = 'ready' | 'scanning' | 'done' | 'denied' | 'failed';

export function FaceScanScreen({ navigation }: P<'FaceScan'>) {
  const { setLastScan } = useAppState();
  const [phase, setPhase] = useState<ScanPhase>('ready');
  const [progress, setProgress] = useState<ScanProgress | null>(null);
  const [issue, setIssue] = useState<QualityIssue | null>(null);
  const [result, setResult] = useState<ScanResult | null>(null);

  // Leaving the screen stops the camera.
  useEffect(
    () =>
      navigation.addListener('blur', () =>
        setPhase(p => (p === 'scanning' ? 'ready' : p)),
      ),
    [navigation],
  );

  const start = async () => {
    const ok = await FaceScan.requestCameraPermission();
    if (!ok) {
      setPhase('denied');
      return;
    }
    setProgress(null);
    setIssue(null);
    setResult(null);
    setPhase('scanning');
  };

  const onResult = (r: ScanResult) => {
    setResult(r);
    setLastScan(r);
    setPhase('done');
  };

  const pct = Math.round((progress?.pct ?? 0) * 100);
  const hr = result?.heartRate?.value ?? progress?.heartRate;
  const rr = result?.respiratoryRate?.value;
  const clear = phase === 'done' && result?.heartRate != null;

  const status =
    phase === 'ready'
      ? 'Sit still, face the camera, in good light'
      : phase === 'denied'
      ? 'Camera access is needed for the scan'
      : phase === 'failed'
      ? 'The camera could not start'
      : phase === 'done'
      ? clear
        ? 'Scan complete'
        : 'No clear reading, try again in better light'
      : issue
      ? QUALITY_HINT[issue]
      : 'Hold still';

  return (
    <Screen edges={['top', 'bottom']}>
      <StepHeader step={2} onBack={navigation.goBack} />
      <T v="title">A 30-second face scan</T>
      <T color={colors.inkMuted} style={s.sub}>
        Your camera reads heart rate and breathing from tiny colour changes in
        your skin. Nothing is recorded and the video never leaves your phone.
      </T>

      <View style={s.scan}>
        <Backdrop id="scan-bg" stops={['#2A2622', '#1A1715', '#0C0B0A']} />
        <FaceScanView
          style={StyleSheet.absoluteFill}
          active={phase === 'scanning'}
          durationSec={30}
          debugOverlay={__DEV__}
          onProgress={setProgress}
          onQuality={setIssue}
          onResult={onResult}
          onError={() => setPhase('failed')}
        />
        <Svg
          width="70%"
          height="70%"
          viewBox="0 0 100 100"
          pointerEvents="none"
        >
          {[
            'M5 22 V5 H22',
            'M78 5 H95 V22',
            'M95 78 V95 H78',
            'M22 95 H5 V78',
          ].map(d => (
            <Path
              key={d}
              d={d}
              stroke="#FFFFFF"
              strokeWidth={1.2}
              fill="none"
            />
          ))}
        </Svg>
        <View style={s.scanStats} pointerEvents="none">
          {[
            ['Heart rate', hr, 'bpm'] as const,
            ['Breathing', rr, '/min'] as const,
          ].map(([k, v, u]) => (
            <View key={k} style={s.scanStat}>
              <Label>{k}</Label>
              <T v="heading">
                {v != null ? Math.round(v) : '–'}
                <T v="small" color={colors.inkMuted}>{` ${u}`}</T>
              </T>
            </View>
          ))}
        </View>
      </View>

      <View style={s.scanProgress}>
        <View style={s.between}>
          <T v="small" color={colors.inkMuted}>
            {status}
          </T>
          <T v="small" color={colors.inkMuted}>{`${pct}%`}</T>
        </View>
        <ProgressBar value={pct / 100} color={colors.ink} />
      </View>

      <Footer>
        {phase === 'done' && clear ? (
          <PrimaryButton
            label="Continue"
            onPress={() => navigation.navigate('Questionnaire')}
          />
        ) : (
          <>
            <PrimaryButton
              label={
                phase === 'scanning'
                  ? 'Scanning…'
                  : phase === 'ready'
                  ? 'Start scan'
                  : 'Try again'
              }
              onPress={phase === 'scanning' ? () => {} : start}
            />
            <Pressable
              onPress={() => navigation.navigate('Questionnaire')}
              style={s.skip}
            >
              <T v="small" color={colors.inkMuted}>
                Skip for now
              </T>
            </Pressable>
          </>
        )}
      </Footer>
    </Screen>
  );
}

// 4 · Questions mapped against wearable data
export function QuestionnaireScreen({ navigation }: P<'Questionnaire'>) {
  const [pick, setPick] = useState(1);
  const q = sleepQuestion;
  return (
    <Screen edges={['top', 'bottom']}>
      <StepHeader
        step={3}
        extra="Question 4 of 10"
        onBack={navigation.goBack}
      />
      <T v="title">{q.title}</T>

      <Card style={s.evidence}>
        <View style={s.between}>
          <T v="small" color={colors.inkMuted}>
            {q.evidence.label}
          </T>
          <T v="small" color={colors.teal}>
            {q.evidence.value}
          </T>
        </View>
        <View style={s.wakeRow}>
          {q.wakeUps.map((n, i) => (
            <View key={q.days[i]} style={s.wakeCol}>
              <View style={s.wakeDots}>
                {Array.from({ length: n }).map((_, j) => (
                  <View key={j} style={s.wakeDot} />
                ))}
              </View>
              <T v="small" color={colors.inkFaint} style={s.tiny}>
                {q.days[i]}
              </T>
            </View>
          ))}
        </View>
      </Card>

      <View style={s.options}>
        {q.options.map((o, i) => (
          <Card
            key={o}
            highlighted={pick === i}
            onPress={() => setPick(i)}
            style={s.option}
          >
            <T>{o}</T>
            <View style={[s.radio, pick === i && s.radioOn]}>
              {pick === i && <View style={s.radioDot} />}
            </View>
          </Card>
        ))}
      </View>

      <Footer>
        <PrimaryButton
          label="Continue"
          onPress={() => navigation.navigate('BuildTwin')}
        />
      </Footer>
    </Screen>
  );
}

// 5 · Build twin
export function BuildTwinScreen({ navigation }: P<'BuildTwin'>) {
  const [pct, setPct] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPct(p => (p >= 100 ? 100 : p + 4)), 100);
    return () => clearInterval(t);
  }, []);
  const rows = [
    { icon: 'ring' as const, label: `Wearables · ${twin.nights} nights` },
    { icon: 'scan' as const, label: 'Face scan · heart and skin' },
    { icon: 'list' as const, label: 'Lifestyle questions' },
  ];
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={s.header}>
        <View style={s.segments}>
          {[1, 2, 3, 4].map(i => (
            <View
              key={i}
              style={[s.segment, { backgroundColor: colors.ink }]}
            />
          ))}
        </View>
        <Label>Step 4 of 4</Label>
      </View>
      <T v="title">Building your BioTwin</T>
      <View style={s.figure}>
        <TwinFigure height={250} id="build-twin" />
      </View>
      <Card style={s.list}>
        {rows.map((r, i) => (
          <View key={r.label} style={[s.listRow, i > 0 && s.divider]}>
            <Icon name={r.icon} size={18} color={colors.inkMuted} />
            <T style={s.flex}>{r.label}</T>
            <Icon name="check" size={16} color={colors.teal} />
          </View>
        ))}
        <View style={[s.listRow, s.divider]}>
          <Icon name="spark" size={18} color={colors.teal} />
          <View style={s.flex}>
            <T>Modelling 6 body systems</T>
            <View style={s.modelBar}>
              <ProgressBar value={pct / 100} />
            </View>
          </View>
          {pct >= 100 ? (
            <Icon name="check" size={16} color={colors.teal} />
          ) : (
            <ActivityIndicator size="small" color={colors.inkMuted} />
          )}
        </View>
      </Card>
      <Footer>
        <PrimaryButton
          label="See my BioTwin"
          onPress={() => navigation.navigate('Reveal')}
        />
      </Footer>
    </Screen>
  );
}

// 6 · The reveal
export function RevealScreen() {
  const { completeOnboarding } = useAppState();
  const [w, setW] = useState(0);
  return (
    <Screen edges={['top', 'bottom']}>
      <View style={s.centerCol}>
        <View style={s.chipCenter}>
          <Chip label="Your BioTwin is live" dot />
        </View>
        <TwinFigure height={230} id="reveal-twin" />
        <Label>Biological age</Label>
        <T v="display" style={s.revealAge}>
          {twin.biologicalAge.toFixed(1)}
        </T>
        <T v="small" color={colors.inkMuted}>
          <T
            v="small"
            color={colors.teal}
          >{`${twin.yearsYounger} years younger`}</T>
          {' than your calendar age'}
        </T>
      </View>

      <Card style={s.pace}>
        <View style={s.between}>
          <T v="small" color={colors.inkMuted}>
            Pace of aging
          </T>
          <T v="small">{`${twin.paceOfAging}×`}</T>
        </View>
        <View
          onLayout={e => setW(e.nativeEvent.layout.width)}
          style={s.paceBar}
        >
          {w > 0 && <PaceBar value={twin.paceOfAging} width={w} />}
        </View>
        <View style={s.between}>
          {['Slower', '1.0×', 'Faster'].map(l => (
            <T key={l} v="small" color={colors.inkFaint} style={s.tiny}>
              {l}
            </T>
          ))}
        </View>
      </Card>

      <View style={s.statsRow}>
        {[
          ['Score', `${twin.score}/100`],
          ['Accuracy', `${twin.accuracy}%`],
          ['Systems', `${twin.systemsModelled} modelled`],
        ].map(([k, v], i) => (
          <View key={k} style={[s.stat, i > 0 && s.statBorder]}>
            <T v="small" color={colors.inkFaint}>
              {k}
            </T>
            <T>{v}</T>
          </View>
        ))}
      </View>

      <Footer>
        <PrimaryButton label="Enter Valeo" onPress={completeOnboarding} />
        <Pressable hitSlop={8}>
          <T v="small" color={colors.inkFaint} style={s.center}>
            Add a blood panel for 95% accuracy ›
          </T>
        </Pressable>
      </Footer>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  tiny: { fontSize: 10 },
  sub: { marginTop: spacing.sm, marginBottom: spacing.md },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  header: { gap: spacing.md, marginTop: spacing.sm, marginBottom: spacing.md },
  headerRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  backSpacer: { width: 32 },
  segments: { flex: 1, flexDirection: 'row', gap: 6 },
  segment: {
    flex: 1,
    height: 2,
    borderRadius: 1,
    backgroundColor: colors.border,
  },
  footer: {
    marginTop: 'auto',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    paddingTop: spacing.md,
  },

  welcomeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  brandDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.teal,
  },
  welcomeHero: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  dataTag: {
    position: 'absolute',
    left: 0,
    top: '18%',
    flexDirection: 'row',
    gap: 6,
    alignItems: 'flex-start',
  },
  dataTagLow: { top: '72%' },
  welcomeTitle: {
    fontSize: 34,
    lineHeight: 38,
    marginTop: spacing.sm,
    marginBottom: spacing.sm,
  },

  devicePhoto: {
    height: 120,
    borderRadius: radius.md,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  list: { paddingVertical: 4 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  divider: {
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  connected: { flexDirection: 'row', alignItems: 'center', gap: 4 },

  scan: {
    flex: 1,
    maxHeight: 380,
    borderRadius: radius.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanStats: {
    position: 'absolute',
    bottom: 12,
    left: 12,
    right: 12,
    flexDirection: 'row',
    gap: 8,
  },
  scanStat: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.45)',
    borderRadius: radius.sm,
    padding: 10,
    gap: 2,
  },
  scanProgress: { gap: 8, marginTop: spacing.md },
  skip: { alignSelf: 'center', paddingVertical: 10 },

  evidence: { marginTop: spacing.md, gap: spacing.md },
  wakeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  wakeCol: { alignItems: 'center', gap: 6 },
  wakeDots: { height: 30, justifyContent: 'center', gap: 4 },
  wakeDot: {
    width: 4,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.teal,
  },
  options: { gap: spacing.sm, marginTop: spacing.md },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 14,
  },
  radio: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 1.5,
    borderColor: colors.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioOn: { borderColor: colors.ink },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.ink,
  },

  figure: { alignItems: 'center', marginVertical: spacing.sm },
  modelBar: { marginTop: 8 },

  centerCol: { alignItems: 'center', gap: 6, marginTop: spacing.md },
  chipCenter: { alignItems: 'center' },
  revealAge: { marginTop: -4 },
  pace: { marginTop: spacing.lg, gap: 8 },
  paceBar: { height: 16 },
  statsRow: { flexDirection: 'row', marginTop: spacing.md },
  stat: { flex: 1, alignItems: 'center', gap: 2 },
  statBorder: {
    borderLeftWidth: StyleSheet.hairlineWidth,
    borderLeftColor: colors.border,
  },
});
