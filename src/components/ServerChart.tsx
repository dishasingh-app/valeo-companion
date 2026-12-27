import React, { useState } from 'react';
import { View } from 'react-native';
import Svg, { Circle, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { font, useTheme, type Colors } from '../theme';

// The chart shape the Valeo Business server uses everywhere (Today's insight,
// chat replies): x labels, values that may contain null (no reading), and an
// optional usual band. kind 'line' or 'bars'. Sizes itself to its container.
export function ServerChart({
  kind,
  labels,
  values,
  range,
  color: tint,
  height = 124,
}: {
  kind: 'line' | 'bars';
  labels: string[];
  values: (number | null)[];
  range?: [number, number] | null;
  color?: string;
  height?: number;
}) {
  const { colors } = useTheme();
  const color = tint ?? colors.chart;
  const [width, setWidth] = useState(0);
  const band = range && range[1] > range[0] ? range : null;
  const nums = values.filter((v): v is number => v != null);
  return (
    <View
      onLayout={e => setWidth(e.nativeEvent.layout.width)}
      style={{ height }}
    >
      {width > 0 && nums.length > 0 && (
        <Svg width={width} height={height}>
          {kind === 'bars'
            ? bars(values, labels, width, height, color, colors)
            : line(values, labels, band, width, height, color, colors)}
        </Svg>
      )}
    </View>
  );
}

// Show at most ~7 x labels, always including the last.
function labelEvery(n: number) {
  return Math.max(1, Math.ceil(n / 7));
}

function xLabels(
  labels: string[],
  x: (i: number) => number,
  height: number,
  colors: Colors,
) {
  const every = labelEvery(labels.length);
  return labels.map((l, i) =>
    i % every === 0 || i === labels.length - 1 ? (
      <SvgText
        key={`l${i}`}
        x={x(i)}
        y={height - 4}
        fill={colors.inkMuted}
        fontSize={11}
        {...font('regular')}
        textAnchor="middle"
      >
        {l}
      </SvgText>
    ) : null,
  );
}

function line(
  values: (number | null)[],
  labels: string[],
  band: [number, number] | null,
  width: number,
  height: number,
  color: string,
  colors: Colors,
) {
  const nums = values.filter((v): v is number => v != null);
  const pad = 14;
  const lo = Math.min(...nums, band ? band[0] : Infinity);
  const hi = Math.max(...nums, band ? band[1] : -Infinity);
  const span = Math.max(1, hi - lo);
  const min = lo - span * 0.1;
  const max = hi + span * 0.1;
  const plotH = height - 26;
  const n = Math.max(2, values.length);
  const x = (i: number) => pad + (i * (width - pad * 2)) / (n - 1);
  const y = (v: number) => 20 + (plotH - 20) * (1 - (v - min) / (max - min));
  // Split at gaps so a missing day doesn't draw a fake line across it.
  const runs: string[][] = [[]];
  values.forEach((v, i) => {
    if (v == null) runs.push([]);
    else runs[runs.length - 1].push(`${x(i)},${y(v)}`);
  });
  let last = -1;
  values.forEach((v, i) => {
    if (v != null) last = i;
  });
  return (
    <>
      {band && (
        <Rect
          x={0}
          y={y(band[1])}
          width={width}
          height={Math.max(1, y(band[0]) - y(band[1]))}
          rx={6}
          fill={colors.chartBand}
        />
      )}
      {runs
        .filter(r => r.length > 1)
        .map((r, i) => (
          <Polyline
            key={`r${i}`}
            points={r.join(' ')}
            fill="none"
            stroke={color}
            strokeWidth={2.5}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        ))}
      {values.map((v, i) =>
        v == null ? null : (
          <Circle
            key={`p${i}`}
            cx={x(i)}
            cy={y(v)}
            r={i === last ? 4 : 2.5}
            fill={color}
          />
        ),
      )}
      {last >= 0 && (
        <SvgText
          x={x(last)}
          y={y(values[last] as number) - 9}
          fill={colors.ink}
          fontSize={13}
          {...font('semibold')}
          textAnchor="middle"
        >
          {String(Math.round(values[last] as number))}
        </SvgText>
      )}
      {xLabels(labels, x, height, colors)}
    </>
  );
}

function bars(
  values: (number | null)[],
  labels: string[],
  width: number,
  height: number,
  color: string,
  colors: Colors,
) {
  const max = Math.max(1, ...values.map(v => v ?? 0));
  const plotH = height - 24;
  const gap = values.length > 12 ? 3 : 8;
  const bw = (width - gap * (values.length - 1)) / values.length;
  const x = (i: number) => i * (bw + gap) + bw / 2;
  return (
    <>
      {values.map((v, i) => {
        const h = v == null ? 3 : Math.max(4, (v / max) * plotH);
        return (
          <Rect
            key={`b${i}`}
            x={i * (bw + gap)}
            y={plotH - h}
            width={bw}
            height={h}
            rx={Math.min(4, bw / 2)}
            fill={v == null ? colors.border : color}
            fillOpacity={
              v == null ? 1 : 0.4 + 0.55 * (i / Math.max(1, values.length - 1))
            }
          />
        );
      })}
      {xLabels(labels, x, height, colors)}
    </>
  );
}
