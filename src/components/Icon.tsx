import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { useTheme } from '../theme';

export type IconName =
  | 'home'
  | 'person'
  | 'path'
  | 'back'
  | 'chevron'
  | 'check'
  | 'sun'
  | 'walk'
  | 'pill'
  | 'moon'
  | 'heart'
  | 'mic'
  | 'wave'
  | 'plus'
  | 'history'
  | 'ring'
  | 'phone'
  | 'scan'
  | 'list'
  | 'spark'
  | 'flask'
  | 'close'
  | 'captions'
  | 'video'
  | 'bed'
  | 'gift'
  | 'flame'
  | 'watch'
  | 'bluetooth'
  | 'menu'
  | 'shield'
  | 'doc'
  | 'info'
  | 'bell'
  | 'help'
  | 'logout';

interface Props {
  name: IconName;
  size?: number;
  color?: string;
}

// Line icons drawn on a 24×24 grid, stroke only, to match the slides.
export function Icon({ name, size = 20, color: tint }: Props) {
  const { colors } = useTheme();
  const color = tint ?? colors.ink;
  const p = {
    stroke: color,
    strokeWidth: 1.7,
    fill: 'none',
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };
  const body = (() => {
    switch (name) {
      case 'home':
        return (
          <Path
            {...p}
            d="M4 11l8-7 8 7v8a1 1 0 0 1-1 1h-4v-6H9v6H5a1 1 0 0 1-1-1z"
          />
        );
      case 'person':
        return (
          <>
            <Circle cx={12} cy={8} r={4} {...p} />
            <Path d="M4.5 20.5c.8-4 3.8-6 7.5-6s6.7 2 7.5 6" {...p} />
          </>
        );
      case 'path':
        return (
          <>
            <Circle {...p} cx={6} cy={18} r={2} />
            <Circle {...p} cx={18} cy={6} r={2} />
            <Path {...p} d="M8 18h7a3 3 0 0 0 0-6H9a3 3 0 0 1 0-6h7" />
          </>
        );
      case 'back':
        return <Path {...p} d="M15 5l-7 7 7 7" />;
      case 'chevron':
        return <Path {...p} d="M9 5l7 7-7 7" />;
      case 'check':
        return <Path {...p} d="M5 12.5l4.5 4.5L19 7.5" />;
      case 'sun':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={4} />
            <Path
              {...p}
              d="M12 2v2M12 20v2M2 12h2M20 12h2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"
            />
          </>
        );
      case 'walk':
        return (
          <>
            <Circle {...p} cx={13} cy={4} r={1.8} />
            <Path {...p} d="M10 21l2-6 3 3v3M12 15l-1-5 4 1 2 3M11 10l-3 2v3" />
          </>
        );
      case 'pill':
        return (
          <>
            <Rect
              {...p}
              x={3}
              y={8.5}
              width={18}
              height={7}
              rx={3.5}
              transform="rotate(-45 12 12)"
            />
            <Path {...p} d="M9.5 9.5l5 5" />
          </>
        );
      case 'moon':
        return (
          <Path {...p} d="M20 14.5A8 8 0 1 1 9.5 4a6.5 6.5 0 0 0 10.5 10.5z" />
        );
      case 'heart':
        return (
          <Path
            {...p}
            d="M12 20s-7-4.4-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 10c0 5.6-7 10-7 10z"
          />
        );
      case 'mic':
        return (
          <>
            <Rect {...p} x={9} y={3} width={6} height={11} rx={3} />
            <Path {...p} d="M5 11a7 7 0 0 0 14 0M12 18v3" />
          </>
        );
      case 'wave':
        return <Path {...p} d="M4 10v4M8 7v10M12 4v16M16 7v10M20 10v4" />;
      case 'plus':
        return <Path {...p} d="M12 5v14M5 12h14" />;
      case 'history':
        return (
          <>
            <Path {...p} d="M4 12a8 8 0 1 0 2.3-5.7L4 8.5M4 4v4.5h4.5" />
            <Path {...p} d="M12 8v4l3 2" />
          </>
        );
      case 'ring':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={7} />
            <Circle {...p} cx={12} cy={12} r={3.5} />
          </>
        );
      case 'watch':
        return (
          <>
            <Rect {...p} x={6.5} y={6.5} width={11} height={11} rx={3} />
            <Path
              {...p}
              d="M9 6.5L9.6 3h4.8l.6 3.5M9 17.5l.6 3.5h4.8l.6-3.5M12 10v2.2l1.4 1"
            />
          </>
        );
      case 'bluetooth':
        return <Path {...p} d="M7 7.5l10 9L12 21V3l5 4.5-10 9" />;
      case 'phone':
        return (
          <>
            <Rect {...p} x={7} y={3} width={10} height={18} rx={2.5} />
            <Path {...p} d="M11 18h2" />
          </>
        );
      case 'scan':
        return (
          <>
            <Path
              {...p}
              d="M4 8V5a1 1 0 0 1 1-1h3M16 4h3a1 1 0 0 1 1 1v3M20 16v3a1 1 0 0 1-1 1h-3M8 20H5a1 1 0 0 1-1-1v-3"
            />
            <Path {...p} d="M9 10h.01M15 10h.01M9.5 15a3.5 3.5 0 0 0 5 0" />
          </>
        );
      case 'list':
        return (
          <>
            <Rect {...p} x={5} y={3} width={14} height={18} rx={2} />
            <Path {...p} d="M9 8h6M9 12h6M9 16h4" />
          </>
        );
      case 'spark':
        return (
          <Path
            {...p}
            d="M12 3v6M12 15v6M3 12h6M15 12h6M7 7l2.5 2.5M14.5 14.5L17 17M7 17l2.5-2.5M14.5 9.5L17 7"
          />
        );
      case 'flask':
        return (
          <Path
            {...p}
            d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.8 3h10.4A2 2 0 0 0 19 18l-5-9V3M7.5 15h9"
          />
        );
      case 'menu':
        return <Path {...p} d="M4 7h16M4 12h16M4 17h10" />;
      case 'shield':
        return (
          <Path
            {...p}
            d="M12 3l7 3v5c0 4.5-3 8.2-7 10-4-1.8-7-5.5-7-10V6z M9 12l2 2 4-4"
          />
        );
      case 'doc':
        return (
          <Path
            {...p}
            d="M7 3h7l4 4v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z M14 3v4h4 M9 12h6 M9 16h6"
          />
        );
      case 'info':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={9} />
            <Path {...p} d="M12 11v5 M12 8h.01" />
          </>
        );
      case 'bell':
        return (
          <Path
            {...p}
            d="M6 16V11a6 6 0 0 1 12 0v5l1.5 2h-15z M10 20a2 2 0 0 0 4 0"
          />
        );
      case 'help':
        return (
          <>
            <Circle {...p} cx={12} cy={12} r={9} />
            <Path
              {...p}
              d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6v.4 M12 17h.01"
            />
          </>
        );
      case 'logout':
        return (
          <Path
            {...p}
            d="M14 4h4a1 1 0 0 1 1 1v14a1 1 0 0 1-1 1h-4 M10 8l-4 4 4 4 M6 12h10"
          />
        );
      case 'close':
        return <Path {...p} d="M6 6l12 12M18 6L6 18" />;
      case 'captions':
        return (
          <>
            <Rect {...p} x={3} y={6} width={18} height={12} rx={3} />
            <Path {...p} d="M10 10.5a2 2 0 1 0 0 3M16 10.5a2 2 0 1 0 0 3" />
          </>
        );
      case 'video':
        return (
          <>
            <Rect {...p} x={3} y={7} width={13} height={10} rx={2} />
            <Path {...p} d="M16 10.5l5-3v9l-5-3" />
          </>
        );
      case 'bed':
        return (
          <Path
            {...p}
            d="M3 18V6M3 14h18v4M21 14v-2a3 3 0 0 0-3-3h-7v5M7 11.5h.01"
          />
        );
      case 'gift':
        return (
          <>
            <Rect {...p} x={4} y={9} width={16} height={11} rx={1.5} />
            <Path
              {...p}
              d="M3 9h18M12 9v11M12 9c-2-4-6-4-6-1.5S9 9 12 9c3 0 6 0 6-1.5S14 5 12 9"
            />
          </>
        );
      case 'flame':
        return (
          <Path
            {...p}
            fill={color}
            d="M12 21c-4 0-6.5-2.6-6.5-6 0-3.2 2.5-5 3.5-8 1.6 1.2 2.4 2.7 2.5 4.3C12.8 10 13.6 8.5 14 7c2.3 2 4.5 4.6 4.5 8 0 3.4-2.5 6-6.5 6z"
          />
        );
    }
  })();
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {body}
    </Svg>
  );
}
