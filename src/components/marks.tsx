import React from 'react';
import Svg, { Ellipse, G, Path } from 'react-native-svg';
import { useTheme } from '../theme';
import { BODY_LINES, V_MARK, WORDMARK } from './markPaths';

// Brand drawings shared by both themes: the Valeo wordmark, the V mark as
// contour lines, rings (around the orb and the watch), and the BioTwin figure.

export function Wordmark({
  height = 16,
  color,
}: {
  height?: number;
  color?: string;
}) {
  const { colors, isNight } = useTheme();
  return (
    <Svg
      width={height * (141.6 / 27.2)}
      height={height}
      viewBox="0 0 141.6 27.2"
      accessibilityLabel="Valeo"
    >
      {WORDMARK.map(([d, x, y]) => (
        <Path
          key={x}
          d={d}
          x={x}
          y={y}
          fill={color ?? (isNight ? '#FFCC66' : colors.ink)}
        />
      ))}
    </Svg>
  );
}

/** The V mark's outline, repeated inwards. */
export function VMark({
  size,
  color,
  lines = 9,
  step = 0.105,
  width = 1.3,
  fill = 'none',
}: {
  size: number;
  color: string;
  lines?: number;
  step?: number;
  width?: number;
  fill?: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="-2 -3 61 61">
      {Array.from({ length: lines }, (_, i) => {
        const k = 1 - i * step;
        return (
          <G
            key={i}
            transform={`translate(${28.5 - 29 * k} ${27 - 28 * k}) scale(${k})`}
          >
            <Path
              d={V_MARK}
              fill={i === 0 ? fill : 'none'}
              stroke={color}
              // Same line weight at every size.
              strokeWidth={(width * 61) / (size * k)}
            />
          </G>
        );
      })}
    </Svg>
  );
}

/** Uneven rings, like the contour lines of a hill. */
export function Rings({
  size,
  color,
  lines = 10,
  width = 1.4,
  fill = 'none',
}: {
  size: number;
  color: string;
  lines?: number;
  width?: number;
  fill?: string;
}) {
  const gap = 44 / lines;
  return (
    <Svg width={size} height={size} viewBox="0 0 100 100">
      {Array.from({ length: lines }, (_, i) => {
        const r = 48 - i * gap;
        return (
          <Ellipse
            key={i}
            cx={50}
            cy={50}
            rx={r}
            ry={r * Math.min(1, 0.9 + 0.012 * i)}
            transform={`rotate(${i * 13} 50 50)`}
            fill={i === 0 ? fill : 'none'}
            stroke={color}
            strokeWidth={(width * 100) / size}
          />
        );
      })}
    </Svg>
  );
}

/** The BioTwin: a body drawn as contour lines. */
export function TwinFigure({
  height = 260,
  color,
}: {
  height?: number;
  color?: string;
}) {
  const { colors } = useTheme();
  const c = color ?? colors.figure;
  return (
    <Svg
      width={height * 0.44}
      height={height}
      viewBox="5 0 110 250"
      accessibilityLabel="BioTwin figure"
    >
      {/* A wide faint pass fills the body; the thin one draws the lines. */}
      <Path
        d={BODY_LINES}
        stroke={c}
        strokeWidth={5.2}
        strokeOpacity={0.16}
        fill="none"
      />
      <Path d={BODY_LINES} stroke={c} strokeWidth={1.8} fill="none" />
    </Svg>
  );
}
