import React, { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import Svg, { Path, Rect } from 'react-native-svg';
import { Card, IconCircle, SmallButton, T } from '../../components/ui';
import { Icon, type IconName } from '../../components/Icon';
import { colors, radius, spacing } from '../../theme';
import type { SleepStage } from '../../devices';
import type { WatchState } from './useWatchData';
import { formatClock, formatDuration } from './summarize';

const STAGE_COLORS: Record<SleepStage, string> = {
  deep: '#5D6FE0',
  light: colors.sleep,
  rem: colors.teal,
  awake: colors.orange,
};

// Real data from the paired Bluetooth watch (QC Wireless SDK), on Today.
export function WatchSection({ w }: { w: WatchState }) {
  const navigation = useNavigation();

  if (!w.available) {
    return (
      <Card style={s.empty}>
        <IconCircle name="watch" size={36} />
        <T v="small" color={colors.inkMuted} style={s.flex}>
          Watch data needs the Android app on a phone. Bluetooth isn't available
          here.
        </T>
      </Card>
    );
  }

  const header = (
    <View style={s.head}>
      <T v="heading">From your watch</T>
      {w.syncing ? (
        <ActivityIndicator color={colors.teal} />
      ) : w.connection === 'connected' ? (
        <Pressable onPress={w.sync} hitSlop={8} style={s.syncBtn}>
          <Icon name="history" size={13} color={colors.inkMuted} />
          <T v="small" color={colors.inkMuted}>
            Sync
          </T>
        </Pressable>
      ) : null}
    </View>
  );

  if (!w.paired && w.connection !== 'connected') {
    return (
      <View style={s.wrap}>
        {header}
        <Card style={s.empty}>
          <IconCircle name="watch" size={36} />
          <View style={s.flex}>
            <T>Pair your watch</T>
            <T v="small" color={colors.inkFaint}>
              See your real steps, heart rate, sleep and SpO₂ here.
            </T>
          </View>
          <SmallButton
            label="Pair"
            onPress={() => navigation.navigate('PairDevice')}
          />
        </Card>
      </View>
    );
  }

  const d = w.data;
  const status =
    w.connection === 'connected'
      ? [
          w.paired?.name ?? 'Watch',
          d?.battery != null ? `${d.battery}% battery` : null,
          d ? `synced ${formatClock(d.syncedAt)}` : 'syncing…',
        ]
          .filter(Boolean)
          .join(' · ')
      : `${w.paired?.name ?? 'Watch'} · ${
          w.connection === 'connecting'
            ? 'connecting…'
            : 'not connected, keep it close'
        }`;

  return (
    <View style={s.wrap}>
      {header}
      <T
        v="small"
        color={w.error ? colors.danger : colors.inkFaint}
        style={s.status}
      >
        {w.error ? `Sync failed: ${w.error}` : status}
      </T>

      <View style={s.row}>
        <Metric
          icon="walk"
          tint={colors.orange}
          label="Steps today"
          value={d?.steps ? d.steps.total.toLocaleString() : '–'}
          sub={d?.steps ? peakHour(d.steps.hourly) : 'No steps yet'}
          chart={
            d?.steps && d.steps.total > 0
              ? { kind: 'bars', values: d.steps.hourly, color: colors.orange }
              : null
          }
        />
        <Metric
          icon="heart"
          tint={colors.danger}
          label="Heart rate"
          value={d?.heart?.latest ? `${d.heart.latest.bpm}` : '–'}
          unit={d?.heart?.latest ? 'bpm' : undefined}
          sub={
            d?.heart
              ? `${d.heart.min}–${d.heart.max} today · at ${formatClock(
                  d.heart.latest!.at,
                )}`
              : 'No readings today'
          }
          chart={
            d?.heart && d.heart.series.length > 1
              ? { kind: 'line', values: d.heart.series, color: colors.danger }
              : null
          }
        />
      </View>

      <Card style={s.sleep}>
        <View style={s.metricHead}>
          <Icon name="moon" size={15} color={colors.sleep} />
          <T v="small" color={colors.inkMuted}>
            Last night
          </T>
        </View>
        {d?.sleep ? (
          <>
            <View style={s.valueRow}>
              <T v="heading" style={s.value}>
                {formatDuration(d.sleep.asleepMin)}
              </T>
              <T v="small" color={colors.inkFaint}>
                asleep · {formatClock(d.sleep.start)}–{formatClock(d.sleep.end)}
              </T>
            </View>
            <StageBar segments={d.sleep.segments} />
            <View style={s.legend}>
              {(['deep', 'light', 'rem', 'awake'] as SleepStage[])
                .filter(k => d.sleep!.stages[k] > 0)
                .map(k => (
                  <View key={k} style={s.legendItem}>
                    <View
                      style={[s.dot, { backgroundColor: STAGE_COLORS[k] }]}
                    />
                    <T v="small" color={colors.inkMuted}>
                      {k === 'rem' ? 'REM' : k[0].toUpperCase() + k.slice(1)}{' '}
                      {formatDuration(d.sleep!.stages[k])}
                    </T>
                  </View>
                ))}
            </View>
          </>
        ) : (
          <T v="small" color={colors.inkFaint}>
            {d ? 'No sleep recorded. Wear the watch to bed tonight.' : '–'}
          </T>
        )}
      </Card>

      <View style={s.row}>
        <Metric
          icon="wave"
          tint={colors.teal}
          label="Blood oxygen"
          value={d?.spo2?.latest ? `${d.spo2.latest.value}` : '–'}
          unit={d?.spo2?.latest ? '%' : undefined}
          sub={
            d?.spo2
              ? `${d.spo2.min}–${d.spo2.max}% · last 24 h`
              : 'No readings in 24 h'
          }
          chart={
            d?.spo2 && d.spo2.series.length > 1
              ? { kind: 'line', values: d.spo2.series, color: colors.teal }
              : null
          }
        />
        <Metric
          icon="watch"
          tint={colors.inkMuted}
          label="Watch"
          value={d?.battery != null ? `${d.battery}` : '–'}
          unit={d?.battery != null ? '%' : undefined}
          sub={w.connection === 'connected' ? 'Connected' : 'Not connected'}
          chart={
            d?.battery != null
              ? { kind: 'battery', values: [d.battery], color: colors.teal }
              : null
          }
        />
      </View>
    </View>
  );
}

function peakHour(hourly: number[]) {
  const max = Math.max(...hourly);
  if (max <= 0) return 'No steps yet';
  const h = hourly.indexOf(max);
  return `Most active ${String(h).padStart(2, '0')}:00`;
}

function Metric({
  icon,
  tint,
  label,
  value,
  unit,
  sub,
  chart,
}: {
  icon: IconName;
  tint: string;
  label: string;
  value: string;
  unit?: string;
  sub: string;
  chart: ChartSpec | null;
}) {
  const [width, setWidth] = useState(0);
  return (
    <Card style={s.metric}>
      <View style={s.metricHead}>
        <Icon name={icon} size={15} color={tint} />
        <T v="small" color={colors.inkMuted}>
          {label}
        </T>
      </View>
      <View style={s.valueRow}>
        <T v="heading" style={s.value}>
          {value}
        </T>
        {unit ? (
          <T v="small" color={colors.inkFaint}>
            {unit}
          </T>
        ) : null}
      </View>
      <View
        style={s.chart}
        onLayout={e => setWidth(e.nativeEvent.layout.width)}
      >
        {width > 0 && chart && <Chart spec={chart} width={width} />}
      </View>
      <T v="small" color={colors.inkFaint} numberOfLines={2}>
        {sub}
      </T>
    </Card>
  );
}

const CHART_H = 34;

type ChartSpec = {
  kind: 'bars' | 'line' | 'battery';
  values: number[];
  color: string;
};

function Chart({ spec, width }: { spec: ChartSpec; width: number }) {
  if (spec.kind === 'bars')
    return <Bars values={spec.values} width={width} color={spec.color} />;
  if (spec.kind === 'line')
    return <Sparkline values={spec.values} width={width} color={spec.color} />;
  return <Battery level={spec.values[0]} width={width} />;
}

function Bars({
  values,
  width,
  color,
}: {
  values: number[];
  width: number;
  color: string;
}) {
  const max = Math.max(...values, 1);
  const gap = 2;
  const bw = (width - gap * (values.length - 1)) / values.length;
  return (
    <Svg width={width} height={CHART_H}>
      {values.map((v, i) => {
        const h = v > 0 ? Math.max(2, (v / max) * CHART_H) : 1;
        return (
          <Rect
            key={i}
            x={i * (bw + gap)}
            y={CHART_H - h}
            width={bw}
            height={h}
            rx={1}
            fill={v > 0 ? color : colors.border}
          />
        );
      })}
    </Svg>
  );
}

function Sparkline({
  values,
  width,
  color,
}: {
  values: number[];
  width: number;
  color: string;
}) {
  const min = Math.min(...values);
  const max = Math.max(...values);
  const span = Math.max(max - min, 1);
  const step = width / Math.max(values.length - 1, 1);
  const d = values
    .map((v, i) => {
      const x = i * step;
      const y = 3 + (1 - (v - min) / span) * (CHART_H - 6);
      return `${i ? 'L' : 'M'}${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  return (
    <Svg width={width} height={CHART_H}>
      <Path
        d={d}
        stroke={color}
        strokeWidth={1.6}
        fill="none"
        strokeLinejoin="round"
      />
    </Svg>
  );
}

function StageBar({
  segments,
}: {
  segments: { stage: SleepStage; startPct: number; widthPct: number }[];
}) {
  return (
    <View style={s.stageBar}>
      {segments.map((seg, i) => (
        <View
          key={i}
          style={[
            s.stage,
            {
              left: `${seg.startPct}%`,
              width: `${Math.max(seg.widthPct, 0.4)}%`,
              backgroundColor: STAGE_COLORS[seg.stage],
            },
          ]}
        />
      ))}
    </View>
  );
}

function Battery({ level, width }: { level: number; width: number }) {
  const w = Math.min(width, 72);
  const fill = Math.max(0, Math.min(100, level)) / 100;
  return (
    <Svg width={w + 6} height={CHART_H}>
      <Rect
        x={0.75}
        y={8}
        width={w}
        height={18}
        rx={5}
        stroke={colors.inkMuted}
        strokeWidth={1.5}
        fill="none"
      />
      <Rect
        x={w + 1.5}
        y={13}
        width={3}
        height={8}
        rx={1.5}
        fill={colors.inkMuted}
      />
      <Rect
        x={3.5}
        y={10.75}
        width={(w - 5.5) * fill}
        height={12.5}
        rx={3}
        fill={level <= 20 ? colors.danger : colors.teal}
      />
    </Svg>
  );
}

const s = StyleSheet.create({
  wrap: { gap: spacing.sm, marginTop: spacing.md },
  flex: { flex: 1 },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  syncBtn: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  status: { marginTop: -4 },
  row: { flexDirection: 'row', gap: spacing.sm },
  empty: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  metric: { flex: 1, gap: 6 },
  sleep: { gap: 8 },
  metricHead: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  valueRow: {
    flexDirection: 'row',
    alignItems: 'baseline',
    gap: 6,
    flexWrap: 'wrap',
  },
  value: { fontSize: 26, lineHeight: 30 },
  chart: { height: CHART_H, justifyContent: 'flex-end' },
  stageBar: {
    height: 14,
    borderRadius: radius.sm,
    backgroundColor: colors.surfaceRaised,
    overflow: 'hidden',
  },
  stage: { position: 'absolute', top: 0, bottom: 0 },
  legend: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  legendItem: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
