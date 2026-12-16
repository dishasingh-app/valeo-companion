import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, {
  Circle,
  Defs,
  Ellipse,
  Line,
  Path,
  Polyline,
  RadialGradient,
  Rect,
  Stop,
  Text as SvgText,
} from 'react-native-svg';
import { colors } from '../theme';

// Holographic body used for the BioTwin (onboarding, reveal, BioTwin tab).
// A stand-in for the 3D render in the slides.
const BODY =
  'M44 31 L56 31 L58 37 L72 42 Q76 44 77 50 L80 100 L74 101 L70 57 L66 61 L64 100 L62 190 L53 190 L50 116 L47 190 L38 190 L36 100 L34 61 L30 57 L26 101 L20 100 L23 50 Q24 44 28 42 L42 37 Z';

const DOTS: [number, number][] = [
  [50, 46],
  [44, 55],
  [56, 55],
  [50, 64],
  [41, 72],
  [59, 72],
  [50, 82],
  [45, 92],
  [55, 92],
  [42, 125],
  [58, 125],
  [43, 155],
  [57, 155],
  [30, 70],
  [70, 70],
  [25, 90],
  [75, 90],
  [50, 20],
  [47, 105],
  [53, 105],
];

export function TwinFigure({
  height = 260,
  ring = true,
  id = 'twin',
}: {
  height?: number;
  ring?: boolean;
  id?: string;
}) {
  const width = height * (160 / 220);
  return (
    <Svg width={width} height={height} viewBox="-30 -20 160 220">
      <Defs>
        <RadialGradient id={`${id}-glow`} cx="50%" cy="40%" r="50%">
          <Stop offset="0" stopColor={colors.teal} stopOpacity={0.35} />
          <Stop offset="1" stopColor={colors.teal} stopOpacity={0} />
        </RadialGradient>
      </Defs>
      <Ellipse cx={50} cy={80} rx={70} ry={90} fill={`url(#${id}-glow)`} />
      <Circle
        cx={50}
        cy={20}
        r={11}
        fill={colors.teal}
        fillOpacity={0.12}
        stroke={colors.teal}
        strokeWidth={0.8}
      />
      <Path
        d={BODY}
        fill={colors.teal}
        fillOpacity={0.1}
        stroke={colors.teal}
        strokeWidth={0.8}
      />
      {DOTS.map(([x, y], i) => (
        <Circle
          key={i}
          cx={x}
          cy={y}
          r={i % 3 === 0 ? 1.6 : 1}
          fill="#DFFBF8"
          opacity={0.9}
        />
      ))}
      <Circle cx={50} cy={60} r={3.5} fill="#FFFFFF" />
      {ring && (
        <Ellipse
          cx={50}
          cy={100}
          rx={58}
          ry={10}
          fill="none"
          stroke={colors.teal}
          strokeWidth={1}
          strokeOpacity={0.7}
        />
      )}
    </Svg>
  );
}

// Open arc gauge for the Today score (slide 3).
export function ScoreGauge({
  value,
  label,
  size = 200,
  text,
}: {
  value: number;
  label: string;
  size?: number;
  // Shown in place of the number, e.g. '–' when there is no score yet.
  text?: string;
}) {
  const r = size / 2 - 8;
  const cx = size / 2;
  const cy = size / 2;
  const start = 200;
  const sweep = 220;
  const pt = (deg: number) => {
    const a = (deg * Math.PI) / 180;
    return [cx + r * Math.cos(a), cy - r * Math.sin(a)];
  };
  const arc = (from: number, to: number) => {
    const [x1, y1] = pt(from);
    const [x2, y2] = pt(to);
    const large = from - to > 180 ? 1 : 0;
    return `M${x1} ${y1} A${r} ${r} 0 ${large} 1 ${x2} ${y2}`;
  };
  const end = start - (sweep * value) / 100;
  return (
    <View style={[gaugeStyle.wrap, { width: size, height: size * 0.78 }]}>
      <Svg width={size} height={size * 0.78}>
        <Path
          d={arc(start, start - sweep)}
          stroke="rgba(255,255,255,0.18)"
          strokeWidth={3}
          fill="none"
          strokeLinecap="round"
        />
        {value > 0 && (
          <Path
            d={arc(start, end)}
            stroke="#FFFFFF"
            strokeWidth={3}
            fill="none"
            strokeLinecap="round"
          />
        )}
        <SvgText
          x={cx}
          y={cy + 12}
          fill="#FFFFFF"
          fontSize={size * 0.27}
          fontWeight="300"
          textAnchor="middle"
        >
          {text ?? String(value)}
        </SvgText>
        <SvgText
          x={cx}
          y={cy + 36}
          fill="rgba(255,255,255,0.75)"
          fontSize={10}
          letterSpacing={1.5}
          textAnchor="middle"
        >
          {label.toUpperCase()}
        </SvgText>
      </Svg>
    </View>
  );
}

// 7-day line with a shaded normal range (slide 3, "For you").
export function TrendChart({
  values,
  labels,
  range,
  width,
  height = 110,
}: {
  values: number[];
  labels: string[];
  range: [number, number];
  width: number;
  height?: number;
}) {
  const pad = 14;
  const min = Math.min(range[0], ...values) - 2;
  const max = Math.max(range[1], ...values) + 2;
  const plotH = height - 22;
  const x = (i: number) => pad + (i * (width - pad * 2)) / (values.length - 1);
  const y = (v: number) => 6 + (plotH - 6) * (1 - (v - min) / (max - min));
  const last = values.length - 1;
  return (
    <Svg width={width} height={height}>
      <Rect
        x={0}
        y={y(range[1])}
        width={width}
        height={y(range[0]) - y(range[1])}
        fill="rgba(255,255,255,0.05)"
      />
      <Polyline
        points={values.map((v, i) => `${x(i)},${y(v)}`).join(' ')}
        fill="none"
        stroke={colors.orange}
        strokeWidth={1.6}
      />
      {values.map((v, i) => (
        <Circle
          key={i}
          cx={x(i)}
          cy={y(v)}
          r={i === last ? 4 : 3}
          fill={v > range[1] ? colors.background : colors.background}
          stroke={v > range[1] ? colors.orange : colors.inkMuted}
          strokeWidth={1.4}
        />
      ))}
      <SvgText
        x={x(last)}
        y={y(values[last]) - 9}
        fill={colors.ink}
        fontSize={10}
        textAnchor="middle"
      >
        {String(values[last])}
      </SvgText>
      {labels.map((l, i) => (
        <SvgText
          key={l}
          x={x(i)}
          y={height - 4}
          fill={colors.inkFaint}
          fontSize={9}
          textAnchor="middle"
        >
          {l}
        </SvgText>
      ))}
    </Svg>
  );
}

// Pace-of-aging scale: slower ← 1.0× → faster, with a marker.
export function PaceBar({ value, width }: { value: number; width: number }) {
  const t = Math.max(0, Math.min(1, (value - 0.6) / 0.8));
  const mx = 4 + t * (width - 8);
  return (
    <Svg width={width} height={16}>
      <Line
        x1={4}
        y1={8}
        x2={width / 2}
        y2={8}
        stroke={colors.teal}
        strokeWidth={2}
        strokeLinecap="round"
      />
      <Line
        x1={width / 2}
        y1={8}
        x2={width - 4}
        y2={8}
        stroke={colors.danger}
        strokeWidth={2}
        strokeLinecap="round"
        strokeOpacity={0.8}
      />
      <Rect x={mx - 1.5} y={1} width={3} height={14} rx={1.5} fill="#FFFFFF" />
    </Svg>
  );
}

// Week of bars (deep sleep, slide 4).
export function WeekBars({
  values,
  width,
  height = 44,
}: {
  values: number[];
  width: number;
  height?: number;
}) {
  const gap = 8;
  const bw = (width - gap * (values.length - 1)) / values.length;
  return (
    <Svg width={width} height={height}>
      {values.map((v, i) => {
        const h = Math.max(6, v * height);
        return (
          <Rect
            key={i}
            x={i * (bw + gap)}
            y={height - h}
            width={bw}
            height={h}
            rx={4}
            fill={colors.teal}
            fillOpacity={0.35 + 0.6 * (i / (values.length - 1))}
          />
        );
      })}
    </Svg>
  );
}

const gaugeStyle = StyleSheet.create({ wrap: { alignItems: 'center' } });
