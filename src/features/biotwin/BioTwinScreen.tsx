import React, { useCallback, useState } from 'react';
import { Alert, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation } from '@react-navigation/native';
import {
  Card,
  Chip,
  IconCircle,
  ProgressBar,
  SectionHeader,
  StatusStrip,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { Rings, VMark } from '../../components/marks';
import { PaceBar, TwinFigure } from '../../components/visuals';
import { makeStyles, spacing, useTheme } from '../../theme';
import { bodySystems, twin as sampleTwin } from '../../data/sample';
import { useAppState } from '../../state/AppState';
import { api, hasSession } from '../../api/client';
import { toIcon } from '../../api/icons';
import { openValeoItem } from '../../api/valeoLinks';

function clock(iso: string | undefined): string {
  return iso && iso.length >= 16 ? iso.slice(11, 16) : '–';
}

// Slide 3, part 4: biological age, pace of aging and six body systems. From
// the server's BioTwin (GET /api/twin) once built; the labelled sample before.
export function BioTwinScreen() {
  const [w, setW] = useState(0);
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const insets = useSafeAreaInsets();
  const navigation = useNavigation();
  const { twin: server, setTwin } = useAppState();

  useFocusEffect(
    useCallback(() => {
      if (hasSession()) {
        api
          .twin()
          .then(setTwin)
          .catch(() => {});
      }
    }, [setTwin]),
  );

  const twin = server
    ? {
        biologicalAge: server.bioAge,
        yearsYounger: server.yearsYounger,
        paceOfAging: server.paceOfAging,
        score: server.score,
        accuracy: server.accuracy,
        syncedAt: clock(server.syncedAt),
      }
    : sampleTwin;
  const systems = server?.systems.length
    ? server.systems.map(sys => ({
        id: sys.id,
        name: sys.name,
        score: sys.score,
        icon: bodySystems.find(b => b.id === sys.id)?.icon ?? toIcon(sys.icon),
      }))
    : bodySystems;

  const openSystem = async (id: string, name: string) => {
    if (!server) return;
    try {
      const d = await api.system(id);
      const lines = [
        d.summary,
        '',
        ...d.drivers.map(x => `${x.label}: ${x.value}`),
      ].join('\n');
      Alert.alert(d.name, lines, [
        { text: 'Close', style: 'cancel' },
        {
          text: 'Ask Valeo',
          onPress: () => navigation.navigate('Chat', { prompt: d.ask }),
        },
        ...(d.valeo
          ? [
              {
                text: d.valeo.cta || 'Open on Valeo',
                onPress: () => openValeoItem(d.valeo.id, 'system', d.valeo.url),
              },
            ]
          : []),
      ]);
    } catch {
      navigation.navigate('Chat', {
        prompt: `How is my ${name.toLowerCase()}?`,
      });
    }
  };

  const calendar = `${Math.abs(twin.yearsYounger)} years ${
    twin.yearsYounger >= 0 ? 'younger' : 'older'
  } than your calendar age`;
  const synced = server ? `Synced ${twin.syncedAt}` : 'Sample twin';

  return (
    <View style={s.root}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={s.scroll}
      >
        {isNight ? (
          <View style={[s.nightHead, { paddingTop: insets.top + 12 }]}>
            <View style={s.between}>
              <T v="title">BioTwin</T>
              <Chip label={synced} dot={!!server} />
            </View>
            <Card style={s.hero}>
              <View style={s.heroRings} pointerEvents="none">
                <Rings size={330} color={colors.border} lines={9} width={1.1} />
              </View>
              <View style={s.heroFigure} pointerEvents="none">
                <TwinFigure height={280} />
              </View>
              <View style={s.heroText}>
                <T v="label" color={colors.inkMuted}>
                  Biological age
                </T>
                <T v="display">{twin.biologicalAge.toFixed(1)}</T>
                <T v="small" color={colors.accentText} style={s.calendar}>
                  {calendar}
                </T>
                <View style={s.paceBlock}>
                  <View style={s.between}>
                    <T v="label">Pace of aging</T>
                    <T v="label">{`${twin.paceOfAging}×`}</T>
                  </View>
                  <View
                    style={s.paceBar}
                    onLayout={e => setW(e.nativeEvent.layout.width)}
                  >
                    {w > 0 && <PaceBar value={twin.paceOfAging} width={w} />}
                  </View>
                </View>
                <View style={s.mini}>
                  <Stat label="Score" value={String(twin.score)} />
                  <Stat label="Accuracy" value={`${twin.accuracy}%`} />
                </View>
              </View>
            </Card>
          </View>
        ) : (
          <View style={[s.dayHead, { paddingTop: insets.top + 12 }]}>
            <View style={s.between}>
              <T v="title">BioTwin</T>
              <T v="small">{synced}</T>
            </View>
            <View style={s.dayHero}>
              <View style={s.flex}>
                <T v="display">{twin.biologicalAge.toFixed(1)}</T>
                <T v="strong">Biological age</T>
                <T>{calendar}</T>
              </View>
              <TwinFigure height={214} />
            </View>
            <View style={s.dayStats}>
              {[
                ['Pace of aging', `${twin.paceOfAging}×`],
                ['Score', String(twin.score)],
                ['Accuracy', `${twin.accuracy}%`],
              ].map(([k, v]) => (
                <View key={k} style={s.dayStat}>
                  <T v="heading">{v}</T>
                  <T v="small">{k}</T>
                </View>
              ))}
            </View>
          </View>
        )}

        <View style={s.body}>
          <Card style={s.talk} onPress={() => navigation.navigate('Voice')}>
            <VMark
              size={40}
              color={isNight ? colors.onAccent : colors.accent}
              lines={5}
              step={0.17}
            />
            <View style={s.flex}>
              <T v="strong" color={isNight ? colors.onAccent : colors.plain}>
                Talk to your BioTwin
              </T>
              <T v="small" color={isNight ? colors.onAccent : '#D5E0E9'}>
                Ask about your sleep, activity or heart rate
              </T>
            </View>
            <Icon
              name="mic"
              size={22}
              color={isNight ? colors.onAccent : colors.accent}
            />
          </Card>

          <Card
            style={s.complete}
            onPress={() => openValeoItem('full_body', 'twin')}
          >
            <IconCircle name="flask" size={40} />
            <View style={s.flex}>
              <T v="strong">Complete your twin</T>
              <T v="small" color={colors.inkMuted}>
                A blood panel takes accuracy to 95%
              </T>
            </View>
            <Icon name="chevron" size={16} color={colors.inkMuted} />
          </Card>

          <SectionHeader title="Body systems" note="vs your age" />
          {isNight ? (
            <View style={s.grid}>
              {systems.map(b => (
                <Card
                  key={b.id}
                  style={s.system}
                  onPress={() => openSystem(b.id, b.name)}
                >
                  <View style={s.between}>
                    <Icon name={b.icon} size={24} color={colors.icon} />
                    <Icon name="chevron" size={14} color={colors.inkMuted} />
                  </View>
                  <T v="title" style={s.systemScore}>
                    {String(b.score)}
                  </T>
                  <T v="small" color={colors.inkMuted}>
                    {b.name}
                  </T>
                </Card>
              ))}
            </View>
          ) : (
            <Card plain style={s.list}>
              {systems.map((b, i) => (
                <Pressable
                  key={b.id}
                  accessibilityRole="button"
                  accessibilityLabel={`${b.name}, ${b.score}`}
                  onPress={() => openSystem(b.id, b.name)}
                  style={({ pressed }) => [
                    s.listRow,
                    i > 0 && s.listLine,
                    pressed && s.pressed,
                  ]}
                >
                  <IconCircle name={b.icon} />
                  <View style={s.listText}>
                    <View style={s.between}>
                      <T v="strong">{b.name}</T>
                      <T v="heading">{String(b.score)}</T>
                    </View>
                    <ProgressBar value={b.score / 100} height={7} />
                  </View>
                </Pressable>
              ))}
            </Card>
          )}
        </View>
      </ScrollView>
      <StatusStrip />
    </View>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  const { colors } = useTheme();
  return (
    <View>
      <T v="small" color={colors.inkMuted}>
        {label}
      </T>
      <T v="heading">{value}</T>
    </View>
  );
}

const useStyles = makeStyles(({ colors, isNight }) => ({
  root: { flex: 1, backgroundColor: colors.background },
  scroll: { paddingBottom: 130 },
  flex: { flex: 1 },
  pressed: { opacity: 0.75 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  body: { paddingHorizontal: 20, paddingTop: isNight ? 12 : 18 },

  nightHead: { paddingHorizontal: 20, gap: 14 },
  hero: { minHeight: 322, overflow: 'hidden', borderRadius: 26, padding: 20 },
  heroRings: { position: 'absolute', right: -110, top: 0 },
  heroFigure: { position: 'absolute', right: 10, top: 20 },
  heroText: { width: '55%', gap: 4 },
  calendar: { maxWidth: 150 },
  paceBlock: { marginTop: spacing.lg, gap: 6 },
  paceBar: { height: 16 },
  mini: { flexDirection: 'row', gap: spacing.lg, marginTop: 12 },

  dayHead: {
    paddingHorizontal: 20,
    paddingBottom: 22,
    backgroundColor: colors.header,
    borderBottomLeftRadius: 30,
    borderBottomRightRadius: 30,
  },
  dayHero: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 8,
    paddingRight: 10,
  },
  dayStats: { flexDirection: 'row', gap: 8, marginTop: 14 },
  dayStat: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 12,
    borderRadius: 14,
    backgroundColor: colors.onHeaderPanel,
  },

  talk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    backgroundColor: isNight ? colors.accent : colors.ink,
    borderColor: isNight ? colors.accent : colors.ink,
  },
  complete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    justifyContent: 'space-between',
    rowGap: 10,
  },
  system: { width: '48.5%' },
  systemScore: { fontSize: 30, lineHeight: 38, marginTop: 12 },
  list: { paddingVertical: 4 },
  listRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
  },
  listLine: { borderTopWidth: 1, borderTopColor: colors.border },
  listText: { flex: 1, gap: 4 },
}));
