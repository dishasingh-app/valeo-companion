import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  StyleSheet,
  View,
  useWindowDimensions,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import {
  BackButton,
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
import { getProvider, QC_PROVIDER_ID } from '../../devices';
import type { QcWirelessProvider } from '../../devices/providers/QcWirelessProvider';
import { useWatchStatus } from '../watch/useWatchData';
import { colors, radius, spacing } from '../../theme';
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

// Photos cropped from the slide 2 mockups.
const PORTRAIT = require('../../assets/onboarding/welcome-portrait.jpg');
const PORTRAIT_RATIO = 534 / 515; // width / height
const PORTRAIT_WALL = '#61695C'; // wall colour at the photo's top edge
const WEARABLES = require('../../assets/onboarding/wearables.jpg');
const FACE = require('../../assets/onboarding/face-scan.jpg');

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

/**
 * Slide 2's portrait behind the welcome copy: plain wall above it, then the
 * photo under the header. The fade into the wall and into black is baked
 * into the image (SVG gradients with opacity draw unreliably on Android).
 */
function WelcomeBackground() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const top = insets.top + 52;
  const height = width / PORTRAIT_RATIO;
  return (
    <View style={[StyleSheet.absoluteFill, s.welcomeBg]} pointerEvents="none">
      <View style={[s.wall, { height: top + 1 }]} />
      <Image
        source={PORTRAIT}
        style={[s.portrait, { top, width, height }]}
        resizeMode="cover"
        accessibilityIgnoresInvertColors
      />
    </View>
  );
}

// 1 · Welcome
export function WelcomeScreen({ navigation }: P<'Welcome'>) {
  return (
    <Screen edges={['top', 'bottom']} background={<WelcomeBackground />}>
      <View style={s.welcomeTop}>
        <View style={s.brand}>
          <View style={s.brandDot} />
          <T v="heading">Valeo</T>
        </View>
        <Chip label={`Sponsored by ${user.employer}`} />
      </View>

      {/* The photo carries the HRV and resting HR tags from the slide. */}
      <View style={s.welcomeHero} />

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
          onPress={() => navigation.navigate('AboutYou')}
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
    <Screen edges={['top', 'bottom']}>
      <StepHeader step={1} onBack={navigation.goBack} />
      <T v="title">Connect your wearables</T>
      <T color={colors.inkMuted} style={s.sub}>
        Your twin learns from every night of sleep and every heartbeat, with up
        to 90 days of history.
      </T>

      <Image
        source={WEARABLES}
        style={s.devicePhoto}
        resizeMode="cover"
        accessibilityLabel="Valeo Ring, a band and a sensor"
      />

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

      {backfillLabel(backfill) ? (
        <View style={s.backfillRow}>
          <ActivityIndicator size="small" color={colors.teal} />
          <T v="small" color={colors.inkMuted} style={s.flex}>
            {backfillLabel(backfill)}
          </T>
        </View>
      ) : backfill.phase === 'done' ? (
        <T v="small" color={colors.teal} style={s.backfillNote}>
          Your watch history is with Valeo.
        </T>
      ) : null}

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
    <Screen edges={['top', 'bottom']}>
      <StepHeader step={2} onBack={navigation.goBack} />
      <T v="title">A 30-second face scan</T>
      <T color={colors.inkMuted} style={s.sub}>
        Your camera reads heart rate and breathing from tiny colour changes in
        your skin. Nothing is recorded and the video never leaves your phone.
      </T>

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
              <Label>{k}</Label>
              <T v="heading">
                {v != null ? `${v.low ? '~' : ''}${Math.round(v.value)}` : '–'}
                <T v="small" color={colors.inkMuted}>{` ${u}`}</T>
              </T>
              {v?.low ? (
                <T v="small" color={colors.inkMuted}>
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
        <ProgressBar value={pct / 100} color={colors.ink} />
      </View>

      <Footer>
        {phase === 'done' && (clear || estimated) ? (
          <>
            <PrimaryButton
              label="Continue"
              onPress={() => navigation.navigate('Questionnaire')}
            />
            {estimated ? (
              <Pressable onPress={start} style={s.skip}>
                <T v="small" color={colors.inkMuted}>
                  Scan again
                </T>
              </Pressable>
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

// 4 · Questions mapped against wearable data. One screen steps through the
// whole set (src/data/questionnaire.ts); Back goes to the previous question.
export function QuestionnaireScreen({ navigation }: P<'Questionnaire'>) {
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
    <Screen edges={['top', 'bottom']}>
      <StepHeader
        step={3}
        extra={`Question ${index + 1} of ${questions.length}`}
        onBack={back}
      />
      <T v="title">{q.title}</T>
      {q.hint ? (
        <T color={colors.inkMuted} style={s.qHint}>
          {q.hint}
        </T>
      ) : null}

      {q.evidence ? <EvidenceCard e={q.evidence} /> : null}

      <View style={s.options}>
        {q.options.map(o => {
          const on = picked.includes(o);
          return (
            <Card
              key={o}
              highlighted={on}
              onPress={() => toggle(o)}
              style={s.option}
            >
              <T style={s.flex}>{o}</T>
              <View style={[q.multi ? s.check : s.radio, on && s.radioOn]}>
                {on &&
                  (q.multi ? (
                    <Icon name="check" size={12} color={colors.buttonInk} />
                  ) : (
                    <View style={s.radioDot} />
                  ))}
              </View>
            </Card>
          );
        })}
      </View>

      <Footer>
        {saveError ? (
          <>
            <T v="small" color={colors.danger} style={s.center}>
              {`Answers not saved: ${saveError}`}
            </T>
            <Pressable
              onPress={() => navigation.navigate('BuildTwin')}
              style={s.skip}
            >
              <T v="small" color={colors.inkMuted}>
                Continue without saving
              </T>
            </Pressable>
          </>
        ) : null}
        <PrimaryButton
          label={saving ? 'Saving…' : last ? 'Finish' : 'Continue'}
          onPress={saving ? () => {} : next}
          disabled={picked.length === 0}
        />
      </Footer>
    </Screen>
  );
}

/** What the wearables already show for this question. */
function EvidenceCard({ e }: { e: Evidence }) {
  const max = e.kind === 'bars' ? Math.max(...e.values, 1) : 1;
  return (
    <Card style={s.evidence}>
      <View style={s.between}>
        <T v="small" color={colors.inkMuted}>
          {e.label}
        </T>
        <T v="small" color={colors.teal}>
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
            <T v="small" color={colors.inkFaint} style={s.tiny}>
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
            {r.ok ? (
              <Icon name="check" size={16} color={colors.teal} />
            ) : (
              <T v="small" color={colors.inkFaint}>
                –
              </T>
            )}
          </View>
        ))}
        <View style={[s.listRow, s.divider]}>
          <Icon name="spark" size={18} color={colors.teal} />
          <View style={s.flex}>
            <T>{backfillLabel(backfill) ?? 'Modelling 6 body systems'}</T>
            <View style={s.modelBar}>
              <ProgressBar value={pct / 100} />
            </View>
          </View>
          {phase === 'built' ? (
            <Icon name="check" size={16} color={colors.teal} />
          ) : phase === 'building' ? (
            <ActivityIndicator size="small" color={colors.inkMuted} />
          ) : (
            <Icon name="close" size={16} color={colors.danger} />
          )}
        </View>
      </Card>
      {phase === 'noData' || phase === 'noWatch' || phase === 'failed' ? (
        <T v="small" color={colors.inkMuted} style={s.buildNote}>
          {phase === 'failed'
            ? `Could not build your BioTwin: ${message}`
            : `${message} You can also continue with a sample twin.`}
        </T>
      ) : null}
      <Footer>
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
            <Pressable
              onPress={() => navigation.navigate('Reveal')}
              style={s.skip}
            >
              <T v="small" color={colors.inkMuted}>
                Continue with a sample twin
              </T>
            </Pressable>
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
              <Pressable
                onPress={() => navigation.navigate('Reveal')}
                style={s.skip}
              >
                <T v="small" color={colors.inkMuted}>
                  Taking a while? Continue with a sample twin
                </T>
              </Pressable>
            ) : null}
          </>
        )}
      </Footer>
    </Screen>
  );
}

// 6 · The reveal
export function RevealScreen() {
  const { completeOnboarding, twin: serverTwin } = useAppState();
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
          <T v="small" color={younger ? colors.teal : colors.orange}>
            {`${Math.abs(twin.yearsYounger)} years ${
              younger ? 'younger' : 'older'
            }`}
          </T>
          {' than your calendar age'}
        </T>
        {!serverTwin ? <Chip label="Sample twin · not your data" /> : null}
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

      {serverTwin?.protocol ? (
        <Card style={s.protocolCard}>
          <Label>{`Your plan · ${serverTwin.protocol.weeks} weeks`}</Label>
          <T>{serverTwin.protocol.name}</T>
          <T v="small" color={colors.inkMuted}>
            {serverTwin.protocol.why}
          </T>
        </Card>
      ) : null}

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
  welcomeHero: { flex: 1 },
  welcomeBg: { backgroundColor: colors.background },
  wall: { backgroundColor: PORTRAIT_WALL },
  portrait: { position: 'absolute' },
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
    width: '100%',
    height: undefined,
    aspectRatio: 460 / 162,
    borderRadius: radius.md,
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

  // Fills the free height between the copy and the footer (portrait, like
  // the front camera), but never shorter than the old wide box on small
  // screens.
  scan: {
    flex: 1,
    minHeight: 260,
    width: '100%',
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
  // The status may wrap to two lines; the percentage keeps its place.
  statusRow: { gap: spacing.sm },
  status: { flex: 1 },
  // Fixed width: Android measures the text once ("0%") and would let
  // "100%" spill past the edge.
  pct: { width: 48, textAlign: 'right' },
  scanProgress: { gap: 8, marginTop: spacing.md },
  skip: { alignSelf: 'center', paddingVertical: 10 },

  evidence: { marginTop: spacing.md, gap: spacing.md },
  wakeRow: { flexDirection: 'row', justifyContent: 'space-between' },
  wakeCol: { alignItems: 'center', gap: 6 },
  wakeDots: {
    minHeight: 44,
    width: 26,
    paddingVertical: 8,
    borderRadius: 6,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    backgroundColor: colors.surfaceRaised,
  },
  wakeDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.teal,
  },
  qHint: { marginTop: spacing.sm },
  barTrack: {
    width: 14,
    height: 44,
    borderRadius: 4,
    justifyContent: 'flex-end',
    overflow: 'hidden',
    backgroundColor: colors.surfaceRaised,
  },
  barFill: { width: '100%', borderRadius: 4, backgroundColor: colors.teal },
  check: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.inkFaint,
    alignItems: 'center',
    justifyContent: 'center',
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
  radioOn: { borderColor: colors.ink, backgroundColor: colors.ink },
  radioDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.buttonInk,
  },

  figure: { alignItems: 'center', marginVertical: spacing.sm },
  buildNote: { marginTop: spacing.md },
  backfillRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: spacing.md,
  },
  backfillNote: { marginTop: spacing.md },
  protocolCard: { marginTop: spacing.md, gap: 4 },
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
