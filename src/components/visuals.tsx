import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Rect } from 'react-native-svg';
import { useTheme } from '../theme';
import { T } from './ui';

export { TwinFigure } from './marks';

// Open arc gauge for a 0-100 score, with the number in the middle.
export function ScoreGauge({
  value,
  text,
  label,
  size,
  stroke = 13,
  fontSize = size * 0.35,
  color,
}: {
  value: number;
  /** Shown as the number, e.g. '–' when there is no score yet. */
  text: string;
  label?: string;
  size: number;
  stroke?: number;
  fontSize?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const r = (size - stroke) / 2;
  const round = 2 * Math.PI * r;
  const arc = (pct: number) => `${round * 0.75 * pct} ${round}`;
  const ring = {
    cx: size / 2,
    cy: size / 2,
    r,
    fill: 'none',
    strokeWidth: stroke,
    strokeLinecap: 'round' as const,
  };
  return (
    <View style={{ width: size, height: size }}>
      {/* 270°, open at the bottom. */}
      <View style={g.turned}>
        <Svg width={size} height={size}>
          <Circle {...ring} stroke={colors.track} strokeDasharray={arc(1)} />
          {value > 0 && (
            <Circle
              {...ring}
              stroke={color ?? colors.accent}
              strokeDasharray={arc(Math.min(100, value) / 100)}
            />
          )}
        </Svg>
      </View>
      <View style={[StyleSheet.absoluteFill, g.middle]}>
        <T
          v={label ? 'display' : 'heading'}
          style={{ fontSize, lineHeight: fontSize * 1.2 }}
        >
          {text}
        </T>
        {label ? (
          <T v="label" color={colors.inkMuted}>
            {label}
          </T>
        ) : null}
      </View>
    </View>
  );
}

// Pace-of-aging scale: slower ← 1.0× → faster, with a marker.
export function PaceBar({ value, width }: { value: number; width: number }) {
  const { colors } = useTheme();
  const t = Math.max(0, Math.min(1, (value - 0.6) / 0.8));
  const x = 3 + t * (width - 6);
  return (
    <Svg width={width} height={16}>
      <Rect y={4} width={width} height={8} rx={4} fill={colors.track} />
      <Rect x={x - 3} width={6} height={16} rx={3} fill={colors.icon} />
    </Svg>
  );
}

const g = StyleSheet.create({
  turned: { transform: [{ rotate: '135deg' }] },
  middle: { alignItems: 'center', justifyContent: 'center' },
});
