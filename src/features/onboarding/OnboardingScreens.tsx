import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  ScrollView,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  Card,
  Chip,
  IconCircle,
  Label,
  PrimaryButton,
  ProgressBar,
  SmallButton,
  StepScreen,
  T,
  TextButton,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { Rings, VMark, Wordmark } from '../../components/marks';
import { PaceBar, TwinFigure } from '../../components/visuals';
import type { OnboardingStackParamList } from '../../navigation/types';
import { useAppState } from '../../state/AppState';
import { getProvider, QC_PROVIDER_ID } from '../../devices';
import type { QcWirelessProvider } from '../../devices/providers/QcWirelessProvider';
import { useWatchStatus } from '../watch/useWatchData';
import { makeStyles, overPhoto, spacing, useTheme } from '../../theme';
import { twin as sampleTwin, user, wearables } from '../../data/sample';
import {
  NONE_OF_THESE,
  questions as localQuestions,
  type Evidence,
  type Question,
} from '../../data/questionnaire';
import { api, ensureSession, errorMessage } from '../../api/client';
import {
  ensureWatchHistory,
  getBackfillState,
  onBackfillChange,
} from '../../api/watchSync';
import { backfillLabel, buildTwinFromWatch } from '../../api/buildTwin';
import type {
  Question as ServerQuestion,
  Twin,
} from '../../api/valeoBusinessApi';
import {
  FaceScan,
  FaceScanView,
  type QualityIssue,
  type ScanProgress,
  type ScanResult,
} from '@valeo/face-scan';

// Photos cropped from the slide 2 mockups; the portrait fades to navy.
const PORTRAIT = require('../../assets/onboarding/welcome-portrait-night.jpg');
const PORTRAIT_RATIO = 534 / 515; // width / height
const PORTRAIT_WALL = '#61695C'; // wall colour at the photo's top edge
const WEARABLES = require('../../assets/onboarding/wearables.jpg');
const FACE = require('../../assets/onboarding/face-scan.jpg');

type P<K extends keyof OnboardingStackParamList> = NativeStackScreenProps<
  OnboardingStackParamList,
  K
>;

// 1 · Welcome. The portrait under contour lines at night; the V mark by day.
export function WelcomeScreen({ navigation }: P<'Welcome'>) {
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const photoTop = insets.top + 52;

  const brand = (
    <View style={[s.welcomeTop, { paddingTop: insets.top + 12 }]}>
      <Wordmark height={17} />
      <Chip label={`Sponsored by ${user.employer}`} tone="header" />
    </View>
  );
  const title = (
    <T v="title" style={s.welcomeTitle}>
      Meet the living model of you.
    </T>
  );
  const about = (
    <T color={colors.inkMuted}>
      Your BioTwin learns from your wearables, a face scan and a few questions,
      then tells you what to do next. Every day.
    </T>
  );
  const go = (
    <View style={s.welcomeGo}>
      <PrimaryButton
        label="Build my BioTwin"
        hint="4 min"
        onPress={() => navigation.navigate('AboutYou')}
      />
      <T v="small" color={colors.inkMuted} style={s.center}>
        Your employer only sees anonymised group data.
      </T>
    </View>
  );
  const bottom = { paddingBottom: Math.max(insets.bottom, 12) + 8 };

  if (!isNight) {
    return (
      <View style={s.root}>
        <View style={s.welcomeBlock}>
          {brand}
          <View style={s.welcomeMark}>
            <VMark
              size={Math.min(width * 0.8, 320)}
              color={colors.motif}
              fill="#FFC933"
              lines={10}
            />
          </View>
        </View>
        <View style={[s.welcomeCopy, bottom]}>
          {title}
          {about}
          {go}
        </View>
      </View>
    );
  }
  return (
    <View style={s.root}>
      <View style={StyleSheet.absoluteFill} pointerEvents="none">
        <View style={[s.wall, { height: photoTop + 1 }]} />
        <Image
          source={PORTRAIT}
          style={{ width, height: width / PORTRAIT_RATIO }}
          resizeMode="cover"
          accessibilityIgnoresInvertColors
        />
        <View style={s.welcomeLines}>
          <VMark size={420} color={colors.accent} />
        </View>
      </View>
      {brand}
      <View style={s.flex} />
      <View style={[s.welcomeNightCopy, bottom]}>
        <Label color={colors.accentText}>AI BioTwin · Doctor-guided</Label>
        {title}
        {about}
        {go}
      </View>
    </View>
  );
}

// 2 · Connect wearables (uses the device layer)
export function ConnectDeviceScreen({ navigation }: P<'ConnectDevice'>) {
  const { colors } = useTheme();
  const s = useStyles();
  const { device } = useAppState();
  const watch = useWatchStatus();
  const watchOn = watch.connection === 'connected';
  const [backfill, setBackfill] = useState(getBackfillState);
  useEffect(() => onBackfillChange(setBackfill), []);

  // A watch paired before (the native side reconnects it at launch) never
  // goes through the pairing sheet: start its history upload from here.
  useEffect(() => {
    if (!watchOn) return;
    const provider = getProvider(QC_PROVIDER_ID) as
      | QcWirelessProvider
      | undefined;
    ensureWatchHistory(provider).catch(() => {});
  }, [watchOn]);
  const [state, setState] = useState<Record<string, 'idle' | 'busy' | 'on'>>({
    'valeo-ring': 'on',
  });

  // The Bluetooth watch pairs in a sheet (scan, pick, connect) and lands in
  // app state; it shows as connected once a device is set.
  const rowState = (id: string) =>
    id === 'smartwatch' ? (device || watchOn ? 'on' : 'idle') : state[id];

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
    <StepScreen
      step={1}
      label="Step 1 of 4"
      title="Connect your wearables"
      sub="Your twin learns from every night of sleep and every heartbeat, with up to 90 days of history."
      onBack={navigation.goBack}
      footer={
        <PrimaryButton
          label="Continue"
          onPress={() => navigation.navigate('FaceScan')}
        />
      }
    >
      <Image
        source={WEARABLES}
        style={s.devicePhoto}
        resizeMode="cover"
        accessibilityLabel="Valeo Ring, a band and a sensor"
      />

      <Card style={s.list}>
        {wearables.map((w, i) => (
          <View key={w.id} style={[s.listRow, i > 0 && s.divider]}>
            <IconCircle name={w.icon} />
            <View style={s.flex}>
              <T v="strong">{w.name}</T>
              <T v="small" color={colors.inkMuted}>
                {w.detail}
              </T>
            </View>
            {rowState(w.id) === 'on' ? (
              <View style={s.connected}>
                <Icon name="check" size={16} color={colors.positive} />
                <T v="label" color={colors.positive}>
                  Connected
                </T>
              </View>
            ) : rowState(w.id) === 'busy' ? (
              <ActivityIndicator color={colors.ink} />
            ) : (
              <SmallButton
                label="Connect"
                outline={!('pair' in w && w.pair)}
                onPress={() => connect(w.id, 'pair' in w && w.pair)}
              />
            )}
          </View>
        ))}
      </Card>

      {backfillLabel(backfill) ? (
        <View style={s.backfillRow}>
          <ActivityIndicator size="small" color={colors.icon} />
          <T v="small" color={colors.inkMuted} style={s.flex}>
            {backfillLabel(backfill)}
          </T>
        </View>
      ) : backfill.phase === 'done' ? (
        <T v="small" color={colors.positive}>
          Your watch history is with Valeo.
        </T>
      ) : null}
    </StepScreen>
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
  const { colors, isNight } = useTheme();
  const s = useStyles();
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
    const hr = r.heartRate?.value;
    if (hr != null && hr >= 40 && hr <= 180) {
      ensureSession()
        .then(() =>
          api.saveFaceScan({
            heartRate: Math.round(hr),
            respiratoryRate:
              r.respiratoryRate?.value != null
                ? Math.round(r.respiratoryRate.value)
                : undefined,
            quality: scanQuality(r),
            method: 'camera',
          }),
        )
        .catch(() => {});
    }
  };

  const pct = Math.round((progress?.pct ?? 0) * 100);
  // The checked reading, else the core's best estimate (labelled low
  // confidence). Final result once done; the live stream while scanning.
  const vital = (checked?: number, estimate?: number) =>
    checked != null
      ? { value: checked, low: false }
      : estimate != null
      ? { value: estimate, low: true }
      : null;
  const hrFinal = vital(
    result?.heartRate?.value,
    result?.estimates.heartRate?.value,
  );
  const live = phase === 'scanning' ? progress : null;
  const hr = hrFinal ?? vital(live?.heartRate, live?.estimates.heartRate);
  const rr =
    vital(
      result?.respiratoryRate?.value,
      result?.estimates.respiratoryRate?.value,
    ) ?? vital(live?.respiratoryRate, live?.estimates.respiratoryRate);
  const clear = phase === 'done' && result?.heartRate != null;
  const estimated = phase === 'done' && !clear && hrFinal != null;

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
        : estimated
        ? 'Low confidence. Brighter light gives a better reading'
        : 'No reading, try again in brighter light'
      : issue
      ? QUALITY_HINT[issue]
      : 'Hold still';

  return (
    <StepScreen
      step={2}
      label="Step 2 of 4"
      title="A 30-second face scan"
      sub="Your camera reads heart rate and breathing from tiny colour changes in your skin. Nothing is recorded and the video never leaves your phone."
      onBack={navigation.goBack}
      footer={
        phase === 'done' && (clear || estimated) ? (
          <>
            <PrimaryButton
              label="Continue"
              onPress={() => navigation.navigate('Questionnaire')}
            />
            {estimated ? (
              <TextButton label="Scan again" onPress={start} />
            ) : null}
          </>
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
            <TextButton
              label="Skip for now"
              onPress={() => navigation.navigate('Questionnaire')}
            />
          </>
        )
      }
    >
      <View style={s.scan}>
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
        {phase === 'scanning' ? (
          // Frame guide over the live camera.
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
        ) : phase === 'done' ? null : ( // done: the view keeps the user's last frame
          // Slide 2's example face (with its own frame) before the first scan.
          <Image
            source={FACE}
            style={StyleSheet.absoluteFill}
            resizeMode="cover"
            accessibilityLabel="Example of a face scan"
            pointerEvents="none"
          />
        )}
        <View style={s.scanStats} pointerEvents="none">
          {[
            ['Heart rate', hr, 'bpm'] as const,
            ['Breathing', rr, '/min'] as const,
          ].map(([k, v, u]) => (
            <View key={k} style={s.scanStat}>
              <Label color={overPhoto.inkMuted}>{k}</Label>
              <T v="heading" color={overPhoto.ink}>
                {v != null ? `${v.low ? '~' : ''}${Math.round(v.value)}` : '–'}
                <T v="small" color={overPhoto.inkMuted}>{` ${u}`}</T>
              </T>
              {v?.low ? (
                <T v="small" color={overPhoto.inkMuted}>
                  Low confidence
                </T>
              ) : null}
            </View>
          ))}
        </View>
      </View>

      <View style={s.scanProgress}>
        <View style={[s.between, s.statusRow]}>
          <T v="small" color={colors.inkMuted} style={s.status}>
            {status}
          </T>
          <T v="small" color={colors.inkMuted} style={s.pct}>
            {`${pct}%`}
          </T>
        </View>
        <ProgressBar
          value={pct / 100}
          color={isNight ? colors.accent : colors.ink}
          height={8}
        />
      </View>
    </StepScreen>
  );
}

// 4 · Questions mapped against wearable data. One screen steps through the
// whole set (src/data/questionnaire.ts); Back goes to the previous question.
export function QuestionnaireScreen({ navigation }: P<'Questionnaire'>) {
  const { colors } = useTheme();
  const s = useStyles();
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string[]>>({});
  const [questions, setQuestions] = useState<Question[]>(localQuestions);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const q = questions[index];

  // Same questions and option texts as the local file, but the evidence charts
  // come from the member's own watch data on the server.
  useEffect(() => {
    let alive = true;
    ensureSession()
      .then(() => api.questionnaire())
      .then(res => {
        if (alive && res.questions.length) {
          setQuestions(res.questions.map(fromServerQuestion));
        }
      })
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, []);
  const picked = answers[q.id] ?? [];
  const last = index === questions.length - 1;

  const toggle = (option: string) =>
    setAnswers(a => {
      if (!q.multi) return { ...a, [q.id]: [option] };
      const cur = a[q.id] ?? [];
      // "None of these" clears the rest, and picking anything clears it.
      const next =
        option === NONE_OF_THESE
          ? [NONE_OF_THESE]
          : cur.includes(option)
          ? cur.filter(o => o !== option)
          : [...cur.filter(o => o !== NONE_OF_THESE), option];
      return { ...a, [q.id]: next };
    });

  const back = () => (index > 0 ? setIndex(index - 1) : navigation.goBack());
  const finish = async () => {
    setSaving(true);
    setSaveError(null);
    try {
      await ensureSession();
      await api.saveAnswers(answers);
      navigation.navigate('BuildTwin');
    } catch (e) {
      setSaveError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };
  const next = () => (last ? finish() : setIndex(index + 1));

  return (
    <StepScreen
      // A new question starts at the top again.
      key={q.id}
      step={3}
      label={`Step 3 of 4 · Question ${index + 1} of ${questions.length}`}
      title={q.title}
      sub={q.hint}
      onBack={back}
      footer={
        <>
          {saveError ? (
            <>
              <T v="small" color={colors.danger} style={s.center}>
                {`Answers not saved: ${saveError}`}
              </T>
              <TextButton
                label="Continue without saving"
                onPress={() => navigation.navigate('BuildTwin')}
              />
            </>
          ) : null}
          <PrimaryButton
            label={saving ? 'Saving…' : last ? 'Finish' : 'Continue'}
            onPress={saving ? () => {} : next}
            disabled={picked.length === 0}
          />
        </>
      }
    >
      {q.evidence ? <EvidenceCard e={q.evidence} /> : null}

      <View style={s.options}>
        {q.options.map(o => {
          const on = picked.includes(o);
          return (
            <Card
              key={o}
              plain
              highlighted={on}
              onPress={() => toggle(o)}
              style={s.option}
            >
              <T style={s.flex}>{o}</T>
              <View style={[q.multi ? s.check : s.radio, on && s.picked]}>
                {on ? (
                  <Icon name="check" size={13} color={colors.onAccent} />
                ) : null}
              </View>
            </Card>
          );
        })}
      </View>
    </StepScreen>
  );
}

/** What the wearables already show for this question. */
function EvidenceCard({ e }: { e: Evidence }) {
  const { colors } = useTheme();
  const s = useStyles();
  const max = e.kind === 'bars' ? Math.max(...e.values, 1) : 1;
  return (
    <Card style={s.evidence}>
      <View style={s.between}>
        <T v="label" style={s.flex}>
          {e.label}
        </T>
        <T v="label" color={colors.accentText}>
          {e.value}
        </T>
      </View>
      <View style={s.wakeRow}>
        {e.days.map((day, i) => (
          <View key={`${day}${i}`} style={s.wakeCol}>
            {e.kind === 'dots' ? (
              <View style={s.wakeDots}>
                {Array.from({ length: e.counts[i] ?? 0 }).map((_, j) => (
                  <View key={j} style={s.wakeDot} />
                ))}
              </View>
            ) : (
              <View style={s.barTrack}>
                <View
                  style={[
                    s.barFill,
                    { height: `${Math.max(6, (e.values[i] / max) * 100)}%` },
                  ]}
                />
              </View>
            )}
            <T v="small" color={colors.inkMuted}>
              {day}
            </T>
          </View>
        ))}
      </View>
    </Card>
  );
}

// 5 · Build twin
type BuildPhase = 'building' | 'built' | 'noWatch' | 'noData' | 'failed';

export function BuildTwinScreen({ navigation }: P<'BuildTwin'>) {
  const { setTwin, lastScan } = useAppState();
  const { colors } = useTheme();
  const s = useStyles();
  const [pct, setPct] = useState(0);
  const [phase, setPhase] = useState<BuildPhase>('building');
  const [built, setBuilt] = useState<Twin | null>(null);
  const [message, setMessage] = useState('');
  const [attempt, setAttempt] = useState(0);
  const [backfill, setBackfill] = useState(getBackfillState);
  useEffect(() => onBackfillChange(setBackfill), []);

  // A slow or silent watch must never trap the user here: after a while,
  // offer the sample twin while the build carries on.
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    setSlow(false);
    if (phase !== 'building') return;
    const t = setTimeout(() => setSlow(true), 20_000);
    return () => clearTimeout(t);
  }, [phase, attempt]);

  // The bar creeps to 90% while the server works, then completes.
  useEffect(() => {
    const t = setInterval(
      () => setPct(p => (phase === 'building' ? Math.min(90, p + 2) : 100)),
      100,
    );
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => {
    let alive = true;
    setPhase('building');
    setPct(0);
    (async () => {
      const res = await buildTwinFromWatch();
      if (!alive) return;
      if (res.ok) {
        setBuilt(res.twin);
        setTwin(res.twin);
        setPhase('built');
      } else {
        setMessage(res.message);
        setPhase(res.reason);
      }
    })();
    return () => {
      alive = false;
    };
  }, [attempt, setTwin]);

  const nights = built?.nights;
  const rows = [
    {
      icon: 'ring' as const,
      label:
        nights != null
          ? `Wearables · ${nights} ${nights === 1 ? 'night' : 'nights'}`
          : 'Wearables',
      ok: phase !== 'noData' && phase !== 'noWatch',
    },
    {
      icon: 'scan' as const,
      label: lastScan?.heartRate
        ? 'Face scan · heart and breathing'
        : 'Face scan · skipped',
      ok: !!lastScan?.heartRate,
    },
    { icon: 'list' as const, label: 'Lifestyle questions', ok: true },
  ];
  return (
    <StepScreen
      step={4}
      label="Step 4 of 4"
      title="Building your BioTwin"
      footer={
        <>
          {phase === 'noWatch' ? (
            <SmallButton
              label="Pair a watch"
              onPress={() => navigation.navigate('PairDevice')}
            />
          ) : null}
          {phase === 'noData' || phase === 'noWatch' || phase === 'failed' ? (
            <>
              <PrimaryButton
                label="Try again"
                onPress={() => setAttempt(a => a + 1)}
              />
              <TextButton
                label="Continue with a sample twin"
                onPress={() => navigation.navigate('Reveal')}
              />
            </>
          ) : (
            <>
              <PrimaryButton
                label={phase === 'built' ? 'See my BioTwin' : 'Building…'}
                onPress={
                  phase === 'built'
                    ? () => navigation.navigate('Reveal')
                    : () => {}
                }
              />
              {phase === 'building' && slow ? (
                <TextButton
                  label="Taking a while? Continue with a sample twin"
                  onPress={() => navigation.navigate('Reveal')}
                />
              ) : null}
            </>
          )}
        </>
      }
    >
      <View style={s.figure}>
        <View style={s.figureRings}>
          <Rings size={270} color={colors.rings} lines={8} width={1.1} />
        </View>
        <TwinFigure height={236} />
      </View>
      <Card style={s.list}>
        {rows.map((r, i) => (
          <View key={r.label} style={[s.listRow, i > 0 && s.divider]}>
            <Icon name={r.icon} size={18} color={colors.inkMuted} />
            <T style={s.flex}>{r.label}</T>
            {r.ok ? (
              <Icon name="check" size={18} color={colors.positive} />
            ) : (
              <T v="small" color={colors.inkMuted}>
                –
              </T>
            )}
          </View>
        ))}
        <View style={[s.listRow, s.divider]}>
          <Icon name="spark" size={18} color={colors.accentText} />
          <View style={s.flex}>
            <T v="strong">
              {backfillLabel(backfill) ?? 'Modelling 6 body systems'}
            </T>
            <View style={s.modelBar}>
              <ProgressBar value={pct / 100} height={8} />
            </View>
          </View>
          {phase === 'built' ? (
            <Icon name="check" size={18} color={colors.positive} />
          ) : phase === 'building' ? (
            <ActivityIndicator size="small" color={colors.inkMuted} />
          ) : (
            <Icon name="close" size={16} color={colors.danger} />
          )}
        </View>
      </Card>
      {phase === 'noData' || phase === 'noWatch' || phase === 'failed' ? (
        <T v="small" color={colors.inkMuted}>
          {phase === 'failed'
            ? `Could not build your BioTwin: ${message}`
            : `${message} You can also continue with a sample twin.`}
        </T>
      ) : null}
    </StepScreen>
  );
}

// 6 · The reveal
export function RevealScreen() {
  const { completeOnboarding, twin: serverTwin } = useAppState();
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const [w, setW] = useState(0);
  // The server's twin when it was built; otherwise the labelled sample.
  const twin = serverTwin
    ? {
        biologicalAge: serverTwin.bioAge,
        yearsYounger: serverTwin.yearsYounger,
        paceOfAging: serverTwin.paceOfAging,
        score: serverTwin.score,
        accuracy: serverTwin.accuracy,
        systemsModelled: serverTwin.systemsModelled,
      }
    : sampleTwin;
  const younger = twin.yearsYounger >= 0;
  const difference = `${Math.abs(twin.yearsYounger)} years ${
    younger ? 'younger' : 'older'
  }`;
  const stats = (
    <View style={s.statsRow}>
      {[
        ['Score', `${twin.score}/100`],
        ['Accuracy', `${twin.accuracy}%`],
        ['Systems', `${twin.systemsModelled} modelled`],
      ].map(([k, v]) => (
        <View key={k} style={s.flex}>
          <T v="small" color={isNight ? colors.inkMuted : colors.ink}>
            {k}
          </T>
          <T v="strong">{v}</T>
        </View>
      ))}
    </View>
  );
  const sample = serverTwin ? null : (
    <Chip label="Sample twin · not your data" tone="header" />
  );

  return (
    <View style={s.root}>
      {isNight ? (
        <View style={s.revealRings} pointerEvents="none">
          <Rings size={520} color={colors.border} lines={11} width={1.1} />
        </View>
      ) : null}
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[s.reveal, { paddingTop: insets.top + 16 }]}
      >
        {isNight ? (
          <>
            <View style={s.centerCol}>
              <View style={s.chipCenter}>
                <Chip label="Your BioTwin is live" tone="accent" />
              </View>
              <TwinFigure height={240} />
              <Label>Biological age</Label>
              <T v="display" style={s.revealAge}>
                {twin.biologicalAge.toFixed(1)}
              </T>
              <T style={s.center}>
                <T
                  v="strong"
                  color={younger ? colors.accentText : colors.warning}
                >
                  {difference}
                </T>
                {' than your calendar age'}
              </T>
              {sample}
            </View>
            {stats}
          </>
        ) : (
          <>
            <View style={s.between}>
              <Wordmark height={15} />
              <Chip label="Your BioTwin is live" />
            </View>
            <View style={s.revealCard}>
              <View style={s.revealRow}>
                <View style={s.revealText}>
                  <T v="label">Biological age</T>
                  <T v="display">{twin.biologicalAge.toFixed(1)}</T>
                  <T>{`${difference} than your calendar age`}</T>
                  {sample}
                </View>
                <TwinFigure height={226} />
              </View>
              <View style={s.revealLine} />
              {stats}
            </View>
          </>
        )}

        <Card style={s.pace}>
          <View style={s.between}>
            <T v="label">Pace of aging</T>
            <T v="label">{`${twin.paceOfAging}×`}</T>
          </View>
          <View
            onLayout={e => setW(e.nativeEvent.layout.width)}
            style={s.paceBar}
          >
            {w > 0 && <PaceBar value={twin.paceOfAging} width={w} />}
          </View>
          <View style={s.between}>
            {['Slower', '1.0×', 'Faster'].map(l => (
              <T key={l} v="small" color={colors.inkMuted}>
                {l}
              </T>
            ))}
          </View>
        </Card>

        {serverTwin?.protocol ? (
          <Card plain style={s.protocolCard}>
            <Label color={colors.accentText}>
              {`Your plan · ${serverTwin.protocol.weeks} weeks`}
            </Label>
            <T v="heading">{serverTwin.protocol.name}</T>
            <T color={colors.inkMuted}>{serverTwin.protocol.why}</T>
          </Card>
        ) : null}
      </ScrollView>
      <View
        style={[s.revealFooter, { paddingBottom: Math.max(insets.bottom, 12) }]}
      >
        <PrimaryButton label="Enter Valeo" onPress={completeOnboarding} />
        <T v="small" color={colors.inkMuted} style={s.center}>
          Add a blood panel for 95% accuracy
        </T>
      </View>
    </View>
  );
}

/** The server's questionnaire in the shape the local screen draws. */
function fromServerQuestion(q: ServerQuestion): Question {
  const e = q.evidence;
  let evidence: Evidence | undefined;
  if (e && e.kind === 'dots') {
    evidence = {
      kind: 'dots',
      label: e.label,
      value: e.value,
      days: e.days,
      counts: e.counts ?? [],
    };
  } else if (e && e.kind === 'bars') {
    evidence = {
      kind: 'bars',
      label: e.label,
      value: e.value,
      days: e.days,
      values: (e.values ?? []).map(v => v ?? 0),
    };
  }
  return {
    id: q.id,
    title: q.title,
    hint: q.hint,
    options: q.options,
    multi: q.multi,
    evidence,
  };
}

/** 0-1 quality for the server: the heart-rate reading's confidence. */
function scanQuality(r: ScanResult): number | undefined {
  const c = r.heartRate?.confidence;
  return c != null ? Math.max(0, Math.min(1, c)) : undefined;
}

const useStyles = makeStyles(({ colors, radius, isNight }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },

  welcomeTop: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  wall: { backgroundColor: PORTRAIT_WALL },
  welcomeLines: { position: 'absolute', left: 120, top: 270, opacity: 0.5 },
  welcomeNightCopy: { paddingHorizontal: 20, gap: 12 },
  welcomeTitle: isNight
    ? { fontSize: 37, lineHeight: 42, letterSpacing: -1 }
    : { fontSize: 30, lineHeight: 36, letterSpacing: -0.7 },
  welcomeBlock: {
    flex: 1,
    overflow: 'hidden',
    backgroundColor: colors.header,
    borderBottomLeftRadius: 36,
    borderBottomRightRadius: 36,
  },
  welcomeMark: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  welcomeCopy: { paddingHorizontal: 20, paddingTop: 26, gap: 12 },
  welcomeGo: { gap: 10, marginTop: 12 },

  devicePhoto: {
    width: '100%',
    height: undefined,
    aspectRatio: 460 / 162,
    borderRadius: radius.md,
  },
  list: { paddingVertical: 4 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  divider: { borderTopWidth: 1, borderTopColor: colors.border },
  connected: { flexDirection: 'row', alignItems: 'center', gap: 5 },

  // Fills the free height between the copy and the footer (portrait, like
  // the front camera), but never shorter than the old wide box on small
  // screens.
  scan: {
    flex: 1,
    minHeight: 280,
    width: '100%',
    borderRadius: radius.md,
    borderWidth: isNight ? 1 : 3,
    borderColor: colors.accent,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  scanStats: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    right: 10,
    flexDirection: 'row',
    gap: 8,
  },
  scanStat: {
    flex: 1,
    backgroundColor: overPhoto.panel,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 9,
    gap: 1,
  },
  // The status may wrap to two lines; the percentage keeps its place.
  statusRow: { gap: spacing.sm },
  status: { flex: 1 },
  // Fixed width: Android measures the text once ("0%") and would let
  // "100%" spill past the edge.
  pct: { width: 52, textAlign: 'right' },
  scanProgress: { gap: 8 },

  evidence: { gap: 12 },
  wakeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  wakeCol: { alignItems: 'center', gap: 6 },
  wakeDots: {
    height: 48,
    width: 26,
    alignItems: 'center',
    justifyContent: 'flex-end',
    gap: 4,
  },
  wakeDot: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.icon,
  },
  barTrack: {
    width: 14,
    height: 48,
    borderRadius: 5,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: colors.track,
  },
  barFill: { width: '100%', borderRadius: 5, backgroundColor: colors.icon },
  options: { gap: 9 },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    minHeight: 52,
    paddingVertical: 12,
  },
  check: {
    width: 22,
    height: 22,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  picked: { borderColor: colors.accent, backgroundColor: colors.accent },

  figure: {
    height: 270,
    alignItems: 'center',
    justifyContent: 'center',
  },
  figureRings: { position: 'absolute' },
  backfillRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  modelBar: { marginTop: 8 },

  reveal: { paddingHorizontal: 20, paddingBottom: spacing.md, gap: 16 },
  revealRings: { position: 'absolute', alignSelf: 'center', top: -20 },
  revealFooter: { paddingHorizontal: 20, paddingTop: 8, gap: 10 },
  revealCard: {
    backgroundColor: colors.accent,
    borderRadius: 28,
    paddingHorizontal: 20,
    paddingVertical: 22,
  },
  revealRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  revealText: { flex: 1, gap: 8 },
  revealLine: {
    height: 1.5,
    backgroundColor: colors.motif,
    marginTop: 16,
    marginBottom: 14,
  },
  centerCol: { alignItems: 'center', gap: 6 },
  chipCenter: { alignItems: 'center', marginBottom: 8 },
  revealAge: { fontSize: 82, lineHeight: 92, letterSpacing: -4 },
  protocolCard: { gap: 4 },
  pace: { gap: 9 },
  paceBar: { height: 16 },
  statsRow: { flexDirection: 'row', gap: 10 },
}));
