import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  Switch,
  View,
} from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {
  Card,
  Chip,
  IconButton,
  IconCircle,
  ProgressBar,
  SectionHeader,
  SmallButton,
  StatusStrip,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { VMark, Wordmark } from '../../components/marks';
import { ScoreGauge } from '../../components/visuals';
import { ServerChart } from '../../components/ServerChart';
import { makeStyles, spacing, useTheme, type Colors } from '../../theme';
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
import type {
  FocusCard,
  PlanStep,
  Status,
  Today,
  ValeoItem,
} from '../../api/valeoBusinessApi';

const BLANK = '–';

const SCORES: Record<ScoreKey, { label: string }> = {
  recovery: { label: 'Recovery' },
  sleep: { label: 'Sleep' },
  activity: { label: 'Activity' },
};

const statusColor = (colors: Colors, status: Status) =>
  ({
    good: colors.positive,
    watch: colors.warning,
    low: colors.danger,
    none: colors.inkMuted,
  }[status]);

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

type Step = DayStep & { next?: boolean };

function toDayStep(p: PlanStep): Step {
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
  const { colors, isNight } = useTheme();
  const s = useStyles();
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
  const plan = data?.plan.length ? data.plan : null;
  const steps: Step[] = plan ? plan.map(toDayStep) : EMPTY_STEPS;
  const openStepAt = (i: number) => {
    if (plan) openStep(plan[i]);
  };

  const hero: HeroProps = {
    data,
    active,
    onSelect: setActive,
    dateLabel,
    hint: statusHint(t.status, t.error),
    onProfile: () => navigation.navigate('Main', { screen: 'Menu' }),
    onProtocol: () => {
      if (data?.protocol) Alert.alert(data.protocol.name, data.protocol.why);
    },
    onTalk: () =>
      ask(
        score?.value != null
          ? `Why is my ${score.label.toLowerCase()} ${score.value} today?`
          : `How is my ${SCORES[active].label.toLowerCase()}?`,
      ),
  };

  return (
    <View style={s.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={
          <RefreshControl
            refreshing={w.syncing}
            onRefresh={refresh}
            tintColor={colors.icon}
            colors={[colors.icon]}
            progressBackgroundColor={colors.surface}
          />
        }
      >
        {isNight ? <NightHero {...hero} /> : <DayHero {...hero} />}

        <View style={s.body}>
          {t.status === 'noTwin' && (
            <Card style={s.buildCard}>
              <T v="strong">Build your BioTwin</T>
              <T v="small" color={colors.inkMuted}>
                {building
                  ? backfillLabel(backfill) ?? 'Building your BioTwin…'
                  : buildError ??
                    'Your scores, plan and insights come from your watch. Build your twin to see them.'}
              </T>
              {building ? (
                <ActivityIndicator color={colors.icon} />
              ) : (
                <SmallButton label="Build my BioTwin" onPress={buildTwin} />
              )}
            </Card>
          )}
          <WatchSection w={w} />
          {w.connection === 'connected' && (
            <Card style={s.liveRow}>
              <IconCircle name="heart" />
              <View style={s.flex}>
                <T v="strong">Live heart rate</T>
                <T v="small" color={colors.inkMuted}>
                  {w.liveHeart
                    ? 'Measuring on your wrist, about every minute'
                    : 'Turn on during a workout'}
                </T>
              </View>
              <Switch
                value={w.liveHeart}
                onValueChange={w.setLiveHeart}
                trackColor={{ true: colors.accent, false: colors.border }}
                thumbColor={colors.plain}
              />
            </Card>
          )}

          <SectionHeader title="Your day" />
          {isNight ? (
            steps.map((st, i) => (
              <TimelineRow
                key={st.id}
                step={st}
                first={i === 0}
                last={i === steps.length - 1}
                onPress={() => openStepAt(i)}
              />
            ))
          ) : (
            <Checklist steps={steps} onStep={openStepAt} />
          )}

          <SectionHeader title="For you" />
          <Card style={s.insight}>
            <View style={s.insightHead}>
              <IconCircle name={toIcon(insight?.icon, 'heart')} />
              <View style={s.flex}>
                <T v="strong">{insight?.title ?? BLANK}</T>
                <T v="small" color={colors.inkMuted}>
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
              />
            ) : (
              <View style={s.chartBlank} />
            )}
            <T v="small" color={colors.inkMuted}>
              {insight?.body ?? ' '}
            </T>
            <View style={s.actions}>
              <SmallButton
                label="Ask why"
                onPress={() => ask(insight?.ask ?? 'What are my insights?')}
              />
              {recommend ? (
                <SmallButton
                  outline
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
              <View style={s.recs}>
                {t.items.map(item => (
                  <Recommendation
                    key={item.id}
                    item={item}
                    onPress={() => openValeoItem(item.id, 'today', item.url)}
                  />
                ))}
              </View>
            </>
          ) : null}

          {data?.simulated === false && (
            <T v="small" color={colors.inkMuted} style={s.note}>
              From your Valeo watch. Scores are a guide, not a diagnosis.
            </T>
          )}
        </View>
      </ScrollView>
      <StatusStrip />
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

type HeroProps = {
  data: Today | null;
  active: ScoreKey;
  onSelect: (k: ScoreKey) => void;
  dateLabel: string;
  /** Shown instead of the story while there is no score. */
  hint: string;
  onProfile: () => void;
  onProtocol: () => void;
  onTalk: () => void;
};

const KEYS = Object.keys(SCORES) as ScoreKey[];
const shown = (v: number | null | undefined) => (v != null ? String(v) : BLANK);

function StatusLine({ data, active }: Pick<HeroProps, 'data' | 'active'>) {
  const { colors } = useTheme();
  const s = useStyles();
  const score = data?.scores[active];
  if (!score || score.status === 'none') return null;
  return (
    <View style={s.statusRow}>
      <View
        style={[
          s.statusDot,
          { backgroundColor: statusColor(colors, score.status) },
        ]}
      />
      <T v="small" color={colors.inkMuted}>
        {score.statusLabel}
      </T>
    </View>
  );
}

function TalkButton({ onPress }: { onPress: () => void }) {
  const s = useStyles();
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={s.talk}>
      <Icon name="spark" size={16} />
      <T v="label">Talk it through</T>
    </Pressable>
  );
}

/** Contour Night: score tabs over one large gauge. */
function NightHero(p: HeroProps) {
  const { colors } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { data, active } = p;
  const score = data?.scores[active];
  return (
    <View style={[s.hero, { paddingTop: insets.top + 8 }]}>
      <View style={s.heroMotif} pointerEvents="none">
        <VMark size={500} color={colors.motif} lines={12} step={0.08} />
      </View>
      <View style={s.top}>
        <IconButton name="person" label="Profile" onPress={p.onProfile} />
        <T v="label">{p.dateLabel}</T>
        <Chip
          label={data ? String(data.streak) : BLANK}
          icon="flame"
          tone="header"
        />
      </View>
      {data?.protocol ? (
        <Pressable onPress={p.onProtocol} hitSlop={8} style={s.protocol}>
          <T v="small" color={colors.inkMuted}>
            {data.protocol.label}
          </T>
          <Icon name="info" size={13} color={colors.inkMuted} />
        </Pressable>
      ) : null}
      <View style={s.pills}>
        {KEYS.map(k => (
          <Pressable
            key={k}
            onPress={() => p.onSelect(k)}
            accessibilityRole="tab"
            accessibilityState={{ selected: k === active }}
            style={[s.pill, k === active && s.pillOn]}
          >
            <T v="heading" style={s.pillValue}>
              {shown(data?.scores[k].value)}
            </T>
            <T v="small" color={colors.inkMuted}>
              {SCORES[k].label}
            </T>
          </Pressable>
        ))}
      </View>
      <View style={s.gauge}>
        <ScoreGauge
          value={score?.value ?? 0}
          text={shown(score?.value)}
          label={SCORES[active].label}
          size={226}
        />
      </View>
      <View style={s.nightStory}>
        <T v="title" style={s.headline}>
          {score?.headline ?? BLANK}
        </T>
        <StatusLine data={data} active={active} />
        <T color={colors.inkMuted} style={s.center}>
          {score?.story ?? p.hint}
        </T>
        <TalkButton onPress={p.onTalk} />
      </View>
    </View>
  );
}

/** Daybreak: a yellow header with one tile per score, then the story. */
function DayHero(p: HeroProps) {
  const { colors } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const { data, active } = p;
  const score = data?.scores[active];
  return (
    <>
      <View style={[s.dayHead, { paddingTop: insets.top + 8 }]}>
        <View style={s.dayTop}>
          <Wordmark height={15} />
          <View style={s.dayTopRight}>
            <Chip
              label={
                data
                  ? `${data.streak} ${data.streak === 1 ? 'day' : 'days'}`
                  : BLANK
              }
              icon="flame"
              tone="header"
            />
            <IconButton
              name="person"
              label="Profile"
              onPress={p.onProfile}
              solid
            />
          </View>
        </View>
        <View>
          <Pressable
            onPress={p.onProtocol}
            disabled={!data?.protocol}
            hitSlop={8}
            style={s.dayMeta}
          >
            <T v="small" style={s.shrink}>
              {data?.protocol
                ? `${p.dateLabel} · ${data.protocol.label}`
                : p.dateLabel}
            </T>
            {data?.protocol ? <Icon name="info" size={13} /> : null}
          </Pressable>
          <T v="title">{score?.headline ?? BLANK}</T>
        </View>
        <View style={s.tiles}>
          {KEYS.map(k => {
            const v = data?.scores[k].value;
            const on = k === active;
            return (
              <Pressable
                key={k}
                onPress={() => p.onSelect(k)}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={[s.tile, on && s.tileOn]}
              >
                <ScoreGauge
                  value={v ?? 0}
                  text={shown(v)}
                  size={66}
                  stroke={7}
                  fontSize={19}
                  color={on ? colors.ink : colors.motif}
                />
                <T v="label">{SCORES[k].label}</T>
              </Pressable>
            );
          })}
        </View>
      </View>
      <View style={s.dayStory}>
        <StatusLine data={data} active={active} />
        <T>{score?.story ?? p.hint}</T>
        <TalkButton onPress={p.onTalk} />
      </View>
    </>
  );
}

/** Daybreak's plan: a list to tick off. */
function Checklist({
  steps,
  onStep,
}: {
  steps: Step[];
  onStep: (i: number) => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  const done = steps.filter(st => st.done).length;
  const next = steps.find(st => st.next && st.time);
  return (
    <Card plain>
      <View style={s.between}>
        <T v="label">{`${done} of ${steps.length} done`}</T>
        {next ? (
          <T v="label" color={colors.accentText}>{`Next: ${next.time}`}</T>
        ) : null}
      </View>
      <View style={s.checkBar}>
        <ProgressBar value={done / Math.max(1, steps.length)} height={8} />
      </View>
      {steps.map((st, i) => (
        <Pressable
          key={st.id}
          onPress={() => onStep(i)}
          accessibilityRole="checkbox"
          accessibilityState={{ checked: !!st.done }}
          accessibilityLabel={st.title}
          style={({ pressed }) => [
            s.checkRow,
            i > 0 && s.checkLine,
            pressed && s.pressed,
          ]}
        >
          <View style={[s.box, st.done && s.boxOn]}>
            {st.done ? (
              <Icon name="check" size={15} color={colors.plain} />
            ) : null}
          </View>
          <View style={s.flex}>
            <T v="strong">{st.title}</T>
            {st.detail ? (
              <T v="small" color={colors.inkMuted}>
                {st.detail}
              </T>
            ) : null}
          </View>
          <T v="label" color={colors.inkMuted}>
            {st.time}
          </T>
        </Pressable>
      ))}
    </Card>
  );
}

/** A Valeo coach session or test: a row at night, a tile by day. */
function Recommendation({
  item,
  onPress,
}: {
  item: ValeoItem;
  onPress: () => void;
}) {
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const why = item.why ?? item.detail;
  if (!isNight) {
    return (
      <Card plain style={s.recTile} onPress={onPress}>
        <IconCircle name={toIcon(item.icon, 'flask')} size={42} />
        <T v="label" color={colors.accentText}>
          {item.kicker}
        </T>
        <T v="strong">{item.title}</T>
        <T v="small" color={colors.inkMuted}>
          {why}
        </T>
        <T v="label" style={s.recPrice}>
          {item.priceLabel}
        </T>
      </Card>
    );
  }
  return (
    <Card style={s.rec} onPress={onPress}>
      <IconCircle name={toIcon(item.icon, 'flask')} size={42} />
      <View style={s.flex}>
        <T v="label" color={colors.accentText}>
          {item.kicker}
        </T>
        <T v="strong">{item.title}</T>
        <T v="small" color={colors.inkMuted}>
          {[item.priceLabel, why].filter(Boolean).join(' · ')}
        </T>
      </View>
      <Icon name="chevron" size={16} color={colors.inkMuted} />
    </Card>
  );
}

function FocusRow({ card, onPress }: { card: FocusCard; onPress: () => void }) {
  const { colors } = useTheme();
  const s = useStyles();
  const color = statusColor(colors, card.status);
  return (
    <Card plain onPress={onPress} style={s.focus}>
      <View style={s.between}>
        <T v="strong">{card.name}</T>
        <Chip label={card.statusLabel} tone={STATUS_TONE[card.status]} />
      </View>
      {card.kind === 'marker' ? (
        <>
          <T v="heading">
            {card.display}
            <T v="small" color={colors.inkMuted}>{` ${card.unit}`}</T>
          </T>
          <RangeBar value={card.value} range={card.range} color={color} />
          <T v="small" color={colors.inkMuted}>
            {`Usual ${card.rangeLabel} · ${card.sub}`}
          </T>
        </>
      ) : (
        <>
          <T v="heading">{card.value != null ? String(card.value) : BLANK}</T>
          <ProgressBar value={(card.value ?? 0) / 100} color={color} />
          <T v="small" color={colors.inkMuted}>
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
  const s = useStyles();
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
  step: Step;
  first: boolean;
  last: boolean;
  onPress: () => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.tlRow}>
      <T v="small" color={colors.inkMuted} style={s.tlTime}>
        {step.time}
      </T>
      <View style={s.tlRail}>
        <View
          style={[s.tlLine, first && s.tlLineFirst, last && s.tlLineLast]}
        />
        <View
          style={[s.tlDot, step.next && s.tlDotNext, step.done && s.tlDotDone]}
        >
          {step.done ? (
            <Icon name="check" size={12} color={colors.onAccent} />
          ) : null}
        </View>
      </View>
      <Card onPress={onPress} style={s.tlCard}>
        <Icon name={step.icon} size={20} color={colors.icon} />
        <View style={s.flex}>
          <T v="strong">{step.title}</T>
          <T v="small" color={colors.inkMuted}>
            {step.detail}
          </T>
          {step.progress !== undefined && !step.done && (
            <View style={s.tlProgress}>
              <ProgressBar value={step.progress} />
            </View>
          )}
        </View>
        {step.loggable && !step.done ? (
          <SmallButton label="Log" onPress={onPress} />
        ) : null}
      </Card>
    </View>
  );
}

const useStyles = makeStyles(({ colors, radius }) => ({
  chartBlank: {
    height: 110,
    borderRadius: radius.sm,
    backgroundColor: colors.track,
    opacity: 0.5,
  },
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: 130 },
  flex: { flex: 1 },
  shrink: { flexShrink: 1 },
  center: { textAlign: 'center' },
  pressed: { opacity: 0.75 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  body: { paddingHorizontal: 20 },

  // Contour Night
  hero: { paddingHorizontal: 20 },
  heroMotif: { position: 'absolute', left: -54, top: 70 },
  top: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  protocol: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    marginTop: 12,
  },
  pills: { flexDirection: 'row', gap: 10, marginTop: spacing.md },
  pill: {
    flex: 1,
    minHeight: 70,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  pillOn: { borderColor: colors.accent },
  pillValue: { fontSize: 22, lineHeight: 28 },
  gauge: { alignItems: 'center', marginTop: spacing.lg },
  nightStory: { alignItems: 'center', gap: 6, marginTop: -20 },
  headline: { fontSize: 22, lineHeight: 29, textAlign: 'center' },

  // Daybreak
  dayHead: {
    paddingHorizontal: 20,
    paddingBottom: 20,
    gap: spacing.md,
    backgroundColor: colors.header,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  dayTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  dayTopRight: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  dayMeta: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  tiles: { flexDirection: 'row', gap: 10 },
  tile: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    paddingVertical: 12,
    borderRadius: radius.md,
    backgroundColor: colors.plain,
    borderWidth: 2,
    borderColor: colors.plain,
  },
  tileOn: { borderColor: colors.ink },
  dayStory: {
    paddingHorizontal: 20,
    paddingTop: 18,
    gap: 6,
    alignItems: 'flex-start',
  },
  checkBar: { marginTop: 10, marginBottom: 4 },
  checkRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    minHeight: 60,
    paddingVertical: 8,
  },
  checkLine: { borderTopWidth: 1, borderTopColor: colors.border },
  box: {
    width: 24,
    height: 24,
    borderRadius: 7,
    borderWidth: 2,
    borderColor: colors.inkMuted,
    alignItems: 'center',
    justifyContent: 'center',
  },
  boxOn: { backgroundColor: colors.ink, borderColor: colors.ink },

  statusRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  statusDot: { width: 8, height: 8, borderRadius: 4 },
  talk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 44,
    marginTop: 8,
    paddingHorizontal: 16,
    borderRadius: radius.button,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.background,
  },
  liveRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 10,
  },
  tlRow: { flexDirection: 'row', alignItems: 'stretch', gap: 10 },
  tlTime: { width: 40, alignSelf: 'center' },
  tlRail: { width: 20, alignItems: 'center', justifyContent: 'center' },
  tlLine: {
    position: 'absolute',
    top: 0,
    bottom: 0,
    width: 2,
    backgroundColor: colors.border,
  },
  tlLineFirst: { top: '50%' },
  tlLineLast: { bottom: '50%' },
  tlDot: {
    width: 20,
    height: 20,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.background,
    borderWidth: 2,
    borderColor: colors.border,
  },
  tlDotNext: { borderColor: colors.accent },
  tlDotDone: { backgroundColor: colors.accent, borderColor: colors.accent },
  tlCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginVertical: 5,
    paddingVertical: 13,
    paddingHorizontal: 14,
  },
  tlProgress: { marginTop: 8 },
  insight: { gap: 12 },
  buildCard: { gap: spacing.sm, alignItems: 'flex-start', marginTop: 18 },
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  actions: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  focus: { gap: 8, marginBottom: 10 },
  rangeTrack: {
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.track,
    justifyContent: 'center',
  },
  rangeBand: {
    position: 'absolute',
    left: '33.3%',
    width: '33.3%',
    height: 8,
    backgroundColor: colors.positive,
    opacity: 0.35,
  },
  rangeMark: {
    position: 'absolute',
    width: 12,
    height: 12,
    marginLeft: -6,
    borderRadius: 6,
  },
  recs: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  rec: { width: '100%', flexDirection: 'row', alignItems: 'center', gap: 12 },
  recTile: { width: '48.5%', gap: 6 },
  recPrice: { marginTop: 'auto', paddingTop: 4 },
  note: { textAlign: 'center', marginTop: spacing.md },
}));
