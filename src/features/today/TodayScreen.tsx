import React, { useState } from 'react';
import {
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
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
import { colors, radius, spacing } from '../../theme';
import { today, type DayStep, type ScoreKey } from '../../data/sample';
import { useWatchData } from '../watch/useWatchData';
import { WatchSection } from '../watch/WatchSection';

const BACKDROPS: Record<ScoreKey, string[]> = {
  recovery: ['#7A6A58', '#4A3C33', '#1A1513', '#050607'],
  sleep: ['#2E3A5E', '#1C2440', '#0B0E18', '#050607'],
  activity: ['#7A5A3A', '#4A3524', '#18110C', '#050607'],
};

const BLANK = '–';

// The layout from slide 3, with no sample values: each slot stays in place and
// shows a dash until real data exists for it. Only the watch section is live.
const SCORES: Record<ScoreKey, { label: string }> = {
  recovery: { label: 'Recovery' },
  sleep: { label: 'Sleep' },
  activity: { label: 'Activity' },
};

// Same four slots as the sample day (icon and colour only), with empty text.
const EMPTY_STEPS: DayStep[] = today.steps.map(st => ({
  id: st.id,
  time: '',
  title: BLANK,
  detail: '',
  icon: st.icon,
  tint: st.tint,
}));

// Slide 3: a score and its story, the day's plan, and one insight.
export function TodayScreen() {
  const navigation = useNavigation();
  const w = useWatchData();
  const [active, setActive] = useState<ScoreKey>('recovery');
  const score = SCORES[active];
  const dateLabel = new Date().toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });

  const ask = (prompt: string) => navigation.navigate('Chat', { prompt });

  return (
    <View style={s.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
        refreshControl={
          <RefreshControl
            refreshing={w.syncing}
            onRefresh={w.sync}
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
              <Chip label={BLANK} icon="flame" tone="orange" />
            </View>

            <View style={s.pills}>
              {(Object.keys(SCORES) as ScoreKey[]).map(k => (
                <Pressable
                  key={k}
                  onPress={() => setActive(k)}
                  accessibilityRole="tab"
                  accessibilityState={{ selected: k === active }}
                  style={[s.pill, k === active && s.pillOn]}
                >
                  <T v="heading" style={s.pillValue}>
                    {BLANK}
                  </T>
                  <T v="small" color={colors.inkMuted} style={s.pillLabel}>
                    {SCORES[k].label}
                  </T>
                </Pressable>
              ))}
            </View>

            <View style={s.gauge}>
              <ScoreGauge
                value={0}
                text={BLANK}
                label={score.label}
                size={210}
              />
              <T v="heading" style={s.headline}>
                {BLANK}
              </T>
              <T v="small" color="rgba(255,255,255,0.75)" style={s.story}>
                {' '}
              </T>
              <Pressable onPress={() => ask(score.label)} style={s.talk}>
                <Icon name="wave" size={12} />
                <T v="small">Talk it through</T>
              </Pressable>
            </View>
          </SafeAreaView>
        </View>

        <View style={s.body}>
          <WatchSection w={w} />

          <SectionHeader title="Your day" />
          {EMPTY_STEPS.map((st, i) => (
            <TimelineRow
              key={st.id}
              step={st}
              first={i === 0}
              last={i === EMPTY_STEPS.length - 1}
              onPress={() => {}}
            />
          ))}

          <SectionHeader title="For you" action="See all" />
          <Card style={s.insight}>
            <View style={s.insightHead}>
              <IconCircle name="heart" size={28} color={colors.orange} />
              <View style={s.flex}>
                <T>{BLANK}</T>
                <T v="small" color={colors.inkFaint}>
                  {' '}
                </T>
              </View>
            </View>
            <View style={s.chartBlank} />
            <T v="small" color={colors.inkMuted}>
              {' '}
            </T>
            <View style={s.actions}>
              <View style={s.flex}>
                <SmallButton label="Book a 10-min check" />
              </View>
              <SmallButton
                label="Ask why"
                dark
                onPress={() => ask('my insights')}
              />
            </View>
          </Card>
        </View>
      </ScrollView>
    </View>
  );
}

function TimelineRow({
  step,
  first,
  last,
  onPress,
}: {
  step: DayStep;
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
        <View style={[s.tlDot, step.done && s.tlDotDone]} />
      </View>
      <Card onPress={onPress} style={s.tlCard}>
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
  headline: { fontSize: 22, marginTop: -6 },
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
  insightHead: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  actions: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
