import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  Backdrop,
  Card,
  Chip,
  IconCircle,
  ProgressBar,
  SectionHeader,
  SmallButton,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { ScoreGauge } from '../../components/visuals';
import { ServerChart } from '../../components/ServerChart';
import { colors, radius, spacing } from '../../theme';
import {
  today as sampleDay,
  type DayStep,
  type ScoreKey,
} from '../../data/sample';
import { useWatchData } from '../watch/useWatchData';
import { WatchSection } from '../watch/WatchSection';
import { useToday } from '../../api/useToday';
import { toIcon } from '../../api/icons';
import { openValeoItem } from '../../api/valeoLinks';
import { backfillLabel, buildTwinFromWatch } from '../../api/buildTwin';
import { getBackfillState, onBackfillChange } from '../../api/watchSync';
import { useAppState } from '../../state/AppState';
import type { FocusCard, PlanStep, Status } from '../../api/valeoBusinessApi';

const BACKDROPS: Record<ScoreKey, string[]> = {
  recovery: ['#7A6A58', '#4A3C33', '#1A1513', '#050607'],
  sleep: ['#2E3A5E', '#1C2440', '#0B0E18', '#050607'],
  activity: ['#7A5A3A', '#4A3524', '#18110C', '#050607'],
};

const BLANK = '–';

const SCORES: Record<ScoreKey, { label: string }> = {
  recovery: { label: 'Recovery' },
  sleep: { label: 'Sleep' },
  activity: { label: 'Activity' },
};

const STATUS_COLOR: Record<Status, string> = {
  good: colors.teal,
  watch: colors.orange,
  low: colors.danger,
  none: colors.inkFaint,
};

const STATUS_TONE: Record<Status, 'orange' | 'teal' | undefined> = {
  good: 'teal',
  watch: 'orange',
  low: 'orange',
  none: undefined,
};

// Four empty slots (icon and colour only) until the server sends a plan.
const EMPTY_STEPS: DayStep[] = sampleDay.steps.map(st => ({
  id: st.id,
  time: '',
  title: BLANK,
  detail: '',
  icon: st.icon,
  tint: st.tint,
}));

const VALEO_LABEL: Record<string, string> = {
  coach: 'Talk to a coach',
  cardiac: 'Cardiac test',
  vitamins: 'Vitamins test',
  full_body: 'Full body checkup',
};

function toDayStep(p: PlanStep): DayStep & { next?: boolean } {
  return {
    id: p.id,
    time: p.time,
    title: p.title,
    detail: p.done && p.doneLabel ? p.doneLabel : p.detail,
    icon: toIcon(p.icon),
    tint: p.tint,
    done: p.done,
    progress: p.progress,
    loggable: p.loggable,
    next: p.next,
  };
}

// Slide 3: a score and its story, the day's plan, and one insight. Every value
// comes from the Valeo Business server (GET /api/today), computed from the
// watch data this app uploads. Slots show a dash until data exists.
export function TodayScreen() {
  const navigation = useNavigation();
  const w = useWatchData();
  const t = useToday();
  const [active, setActive] = useState<ScoreKey>('recovery');
  const { setTwin } = useAppState();
  const [building, setBuilding] = useState(false);
  const [buildError, setBuildError] = useState<string | null>(null);
  const [backfill, setBackfill] = useState(getBackfillState);
  useEffect(() => onBackfillChange(setBackfill), []);

  // No twin yet (onboarding ended on the sample twin): build it from here.
  const buildTwin = async () => {
    setBuilding(true);
    setBuildError(null);
    const res = await buildTwinFromWatch();
    setBuilding(false);
    if (res.ok) {
      setTwin(res.twin);
      t.refresh();
    } else {
      setBuildError(res.message);
    }
  };
  const data = t.today;
  const score = data?.scores[active];
  const dateLabel =
    data?.dateLabel ??
    new Date().toLocaleDateString(undefined, {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
    });

  const ask = (prompt: string) => navigation.navigate('Chat', { prompt });

  const refresh = async () => {
    await w.sync(); // uploads, which triggers a Today refresh
    await t.refresh();
  };

  const openStep = (p: PlanStep) => {
    const buttons: { text: string; style?: 'cancel'; onPress?: () => void }[] =
      [{ text: 'Close', style: 'cancel' }];
    if (!p.done) {
      buttons.push({
        text: p.loggable ? 'Log' : 'Mark done',
        onPress: async () => {
          const err = await t.completeStep(p);
          if (err) Alert.alert('Not saved', err);
        },
      });
    }
    Alert.alert(p.title, p.why || p.detail, buttons);
  };

  const insight = data?.insight;
  const recommend = insight?.recommend;
  const recommendItem = t.items.find(i => i.id === recommend);
  const steps = data?.plan.length ? data.plan : null;

  return (
    <View style={s.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={
          <RefreshControl
            refreshing={w.syncing}
            onRefresh={refresh}
            tintColor={colors.teal}
            colors={[colors.teal]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        <View style={s.hero}>
          <Backdrop id={`today-${active}`} stops={BACKDROPS[active]} />
          <SafeAreaView edges={['top']}>
            <View style={s.top}>
              <View style={s.avatar}>
                <T v="small"> </T>
              </View>
              <T v="small">{dateLabel}</T>
              <Chip
                label={data ? String(data.streak) : BLANK}
                icon="flame"
                tone="orange"
              />
            </View>

            {data?.protocol ? (
              <Pressable
                onPress={() =>
                  Alert.alert(data.protocol.name, data.protocol.why)
                }
                style={s.protocol}
              >
                <T v="small" color="rgba(255,255,255,0.8)">
                  {data.protocol.label}
                </T>
                <Icon name="info" size={12} color="rgba(255,255,255,0.6)" />
              </Pressable>
            ) : null}

            <View style={s.pills}>
              {(Object.keys(SCORES) as ScoreKey[]).map(k => {
                const v = data?.scores[k].value;
                return (
                  <Pressable
                    key={k}
                    onPress={() => setActive(k)}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: k === active }}
                    style={[s.pill, k === active && s.pillOn]}
                  >
                    <T v="heading" style={s.pillValue}>
                      {v != null ? String(v) : BLANK}
                    </T>
                    <T v="small" color={colors.inkMuted} style={s.pillLabel}>
                      {SCORES[k].label}
                    </T>
                  </Pressable>
                );
              })}
            </View>

            <View style={s.gauge}>
              <ScoreGauge
                value={score?.value ?? 0}
                text={score?.value != null ? String(score.value) : BLANK}
                label={SCORES[active].label}
                size={210}
              />
              <T v="heading" style={s.headline}>
                {score?.headline ?? BLANK}
              </T>
              {score && score.status !== 'none' ? (
                <View style={s.statusRow}>
                  <View
                    style={[
                      s.statusDot,
                      { backgroundColor: STATUS_COLOR[score.status] },
                    ]}
                  />
                  <T v="small" color="rgba(255,255,255,0.75)">
                    {score.statusLabel}
                  </T>
                </View>
              ) : null}
              <T v="small" color="rgba(255,255,255,0.75)" style={s.story}>
                {score?.story ?? statusHint(t.status, t.error)}
              </T>
              <Pressable
                onPress={() =>
                  ask(
                    score?.value != null
                      ? `Why is my ${score.label.toLowerCase()} ${
                          score.value
                        } today?`
                      : `How is my ${SCORES[active].label.toLowerCase()}?`,
                  )
                }
                style={s.talk}
              >
                <Icon name="wave" size={12} />
                <T v="small">Talk it through</T>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={s.body}>
          {t.status === 'noTwin' && (
            <Card style={s.buildCard}>
              <T>Build your BioTwin</T>
              <T v="small" color={colors.inkMuted}>
                {building
                  ? backfillLabel(backfill) ?? 'Building your BioTwin…'
                  : buildError ??
                    'Your scores, plan and insights come from your watch. Build your twin to see them.'}
              </T>
              {building ? (
                <ActivityIndicator color={colors.teal} />
              ) : (
                <SmallButton label="Build my BioTwin" onPress={buildTwin} />
              )}
            </Card>
          )}
          <WatchSection w={w} />
          {w.connection === 'connected' && (
            <Card style={s.liveRow}>
              <IconCircle name="heart" size={32} color={colors.orange} />
              <View style={s.flex}>
                <T>Live heart rate</T>
                <T v="small" color={colors.inkFaint}>
                  {w.liveHeart
                    ? 'Measuring on your wrist, about every minute'
                    : 'Turn on during a workout'}
                </T>
              </View>
              <Switch
                value={w.liveHeart}
                onValueChange={w.setLiveHeart}
                trackColor={{ true: colors.teal, false: colors.border }}
              />
            </Card>
          )}

          <SectionHeader title="Your day" />
          {(steps ?? []).map((p, i, all) => (
            <TimelineRow
              key={p.id}
              step={toDayStep(p)}
              first={i === 0}
              last={i === all.length - 1}
              onPress={() => openStep(p)}
            />
          ))}
          {!steps &&
            EMPTY_STEPS.map((st, i) => (
              <TimelineRow
                key={st.id}
                step={st}
                first={i === 0}
                last={i === EMPTY_STEPS.length - 1}
                onPress={() => {}}
              />
            ))}

          <SectionHeader title="For you" />
          <Card style={s.insight}>
            <View style={s.insightHead}>
              <IconCircle
                name={toIcon(insight?.icon, 'heart')}
                size={28}
                color={insight?.tint ?? colors.orange}
              />
              <View style={s.flex}>
                <T>{insight?.title ?? BLANK}</T>
                <T v="small" color={colors.inkFaint}>
                  {insight?.sub ?? ' '}
                </T>
              </View>
              {insight?.badge ? (
                <Chip label={insight.badge} tone={STATUS_TONE[insight.tone]} />
              ) : null}
            </View>
            {insight && insight.values.some(v => v != null) ? (
              <ServerChart
                kind={insight.kind}
                labels={insight.days}
                values={insight.values}
                range={insight.range}
                color={insight.tint}
              />
            ) : (
              <View style={s.chartBlank} />
            )}
            <T v="small" color={colors.inkMuted}>
              {insight?.body ?? ' '}
            </T>
            <View style={s.actions}>
              <View style={s.flex}>
                {recommend ? (
                  <SmallButton
                    label={
                      recommendItem?.cta ??
                      VALEO_LABEL[recommend] ??
                      'Open on Valeo'
                    }
                    onPress={() =>
                      openValeoItem(recommend, 'insight', recommendItem?.url)
                    }
                  />
                ) : null}
              </View>
              <SmallButton
                label="Ask why"
                dark
                onPress={() => ask(insight?.ask ?? 'What are my insights?')}
              />
            </View>
          </Card>

          {data?.focus.length ? (
            <>
              <SectionHeader title="Focus areas" />
              {data.focus.map(f => (
                <FocusRow key={f.id} card={f} onPress={() => ask(f.ask)} />
              ))}
            </>
          ) : null}

          {t.items.length ? (
            <>
              <SectionHeader title="Recommended for you" />
              {t.items.map(item => (
                <Card
                  key={item.id}
                  style={s.rec}
                  onPress={() => openValeoItem(item.id, 'today', item.url)}
                >
                  <IconCircle
                    name={toIcon(item.icon, 'flask')}
                    size={40}
                    color={colors.teal}
                  />
                  <View style={s.flex}>
                    <T v="small" color={colors.teal}>
                      {item.kicker}
                    </T>
                    <T>{item.title}</T>
                    <T v="small" color={colors.inkFaint}>
                      {item.why ?? item.detail}
                    </T>
                  </View>
                  <T v="small" color={colors.inkMuted}>
                    {item.priceLabel}
                  </T>
                </Card>
              ))}
            </>
          ) : null}

          {data?.simulated === false && (
            <T v="small" color={colors.inkFaint} style={s.note}>
              From your Valeo watch. Scores are a guide, not a diagnosis.
            </T>
          )}
        </View>
      </ScrollView>
    </View>
  );
}

function statusHint(status: string, error: string | null): string {
  switch (status) {
    case 'noSession':
      return 'Not connected to Valeo yet. Finish onboarding to see your scores.';
    case 'noTwin':
      return 'Your BioTwin is not built yet.';
    case 'error':
      return error ?? 'Could not reach Valeo.';
    default:
      return ' ';
  }
}

function FocusRow({ card, onPress }: { card: FocusCard; onPress: () => void }) {
  const color = STATUS_COLOR[card.status];
  return (
    <Card onPress={onPress} style={s.focus}>
      <View style={s.between}>
        <T>{card.name}</T>
        <Chip label={card.statusLabel} tone={STATUS_TONE[card.status]} />
      </View>
      {card.kind === 'marker' ? (
        <>
          <T v="heading">
            {card.display}
            <T v="small" color={colors.inkMuted}>{` ${card.unit}`}</T>
          </T>
          <RangeBar value={card.value} range={card.range} color={color} />
          <T v="small" color={colors.inkFaint}>
            {`Usual ${card.rangeLabel} · ${card.sub}`}
          </T>
        </>
      ) : (
        <>
          <T v="heading">{card.value != null ? String(card.value) : BLANK}</T>
          <ProgressBar value={(card.value ?? 0) / 100} color={card.color} />
          <T v="small" color={colors.inkFaint}>
            {card.sub}
          </T>
        </>
      )}
    </Card>
  );
}

/** A value against the usual band (the middle third of the bar). */
function RangeBar({
  value,
  range,
  color,
}: {
  value: number;
  range: [number, number];
  color: string;
}) {
  const span = Math.max(1, range[1] - range[0]);
  const lo = range[0] - span;
  const pos = Math.max(0, Math.min(1, (value - lo) / (span * 3)));
  return (
    <View style={s.rangeTrack}>
      <View style={s.rangeBand} />
      <View
        style={[s.rangeMark, { left: `${pos * 100}%`, backgroundColor: color }]}
      />
    </View>
  );
}

function TimelineRow({
  step,
  first,
  last,
  onPress,
}: {
  step: DayStep & { next?: boolean };
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  return (
    <View style={s.tlRow}>
      <T v="small" color={colors.inkFaint} style={s.tlTime}>
        {step.time}
      </T>
      <View style={s.tlRail}>
        <View
          style={[s.tlLine, first && s.tlLineFirst, last && s.tlLineLast]}
        />
        <View
          style={[s.tlDot, step.next && s.tlDotNext, step.done && s.tlDotDone]}
        />
      </View>
      <Card onPress={onPress} style={s.tlCard} highlighted={step.next}>
        <IconCircle name={step.icon} size={32} color={step.tint} />
        <View style={s.flex}>
          <T>{step.title}</T>
          <T v="small" color={colors.inkFaint}>
            {step.detail}
          </T>
          {step.progress !== undefined && !step.done && (
            <View style={s.tlProgress}>
              <ProgressBar value={step.progress} color={step.tint} />
            </View>
          )}
        </View>
        {step.done ? (
          <View style={s.doneMark}>
            <Icon name="check" size={12} color={colors.teal} />
          </View>
        ) : step.loggable ? (
          <SmallButton label="Log" onPress={onPress} />
        ) : (
          <Icon name="chevron" size={14} color={colors.inkFaint} />
        )}
      </Card>
    </View>
  );
}

const s = StyleSheet.create({
  chartBlank: {
    height: 110,
    borderRadius: radius.sm,
    backgroundColor: 'rgba(255,255,255,0.04)',
  },
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: 120 },
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  hero: { paddingBottom: spacing.lg },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingTop: spacing.sm,
  },
  avatar: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  protocol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: spacing.sm,
  },
  pills: {
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 10,
    marginTop: spacing.md,
  },
  pill: {
    width: 64,
    paddingVertical: 8,
    borderRadius: radius.sm,
    alignItems: 'center',
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.1)',
  },
  pillOn: {
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderColor: 'rgba(255,255,255,0.4)',
  },
  pillValue: { lineHeight: 22 },
  pillLabel: { fontSize: 10 },
  gauge: {
    alignItems: 'center',
    marginTop: spacing.lg,
    paddingHorizontal: spacing.lg,
  },
  headline: { fontSize: 22, marginTop: -6, textAlign: 'center' },
  statusRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 6,
  },
  statusDot: { width: 7, height: 7, borderRadius: 4 },
  story: { textAlign: 'center', marginTop: 6 },
  talk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.md,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  body: { paddingHorizontal: spacing.md },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: spacing.sm,
  },
  tlRow: { flexDirection: 'row', alignItems: 'stretch', gap: 8 },
  tlTime: { width: 34, textAlign: 'right', marginTop: 18 },
  tlRail: { width: 12, alignItems: 'center' },
  tlLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 1.5,
    backgroundColor: colors.border,
  },
  tlLineFirst: { top: 22 },
  tlLineLast: { bottom: '70%' },
  tlDot: {
    marginTop: 20,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.background,
    borderWidth: 1.5,
    borderColor: colors.inkMuted,
  },
  tlDotNext: { borderColor: colors.ink },
  tlDotDone: { backgroundColor: colors.teal, borderColor: colors.teal },
  tlCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: 8,
    paddingVertical: 12,
  },
  tlProgress: { marginTop: 6, width: '70%' },
  doneMark: {
    width: 22,
    height: 22,
    borderRadius: 11,
    backgroundColor: 'rgba(127,216,208,0.15)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  insight: { gap: spacing.md },
  buildCard: {
    gap: spacing.sm,
    alignItems: 'flex-start',
    marginTop: spacing.md,
  },
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  focus: { gap: 8, marginBottom: spacing.sm },
  rangeTrack: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceRaised,
    justifyContent: 'center',
  },
  rangeBand: {
    position: 'absolute',
    left: '33.3%',
    width: '33.3%',
    height: 6,
    backgroundColor: 'rgba(127,216,208,0.35)',
  },
  rangeMark: {
    position: 'absolute',
    width: 10,
    height: 10,
    marginLeft: -5,
    borderRadius: 5,
  },
  rec: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginBottom: spacing.sm,
  },
  note: { textAlign: 'center', marginTop: spacing.md },
});
