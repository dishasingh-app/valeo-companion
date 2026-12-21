import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import {
  Card,
  Chip,
  IconCircle,
  Label,
  Orb,
  Screen,
  SectionHeader,
  T,
} from '../../components/ui';
import { Icon } from '../../components/Icon';
import { PaceBar, TwinFigure } from '../../components/visuals';
import { colors, radius, spacing } from '../../theme';
import { bodySystems, twin } from '../../data/sample';

// Slide 3, part 4: biological age, pace of aging and six body systems.
export function BioTwinScreen() {
  const [w, setW] = useState(0);
  const navigation = useNavigation();
  return (
    <Screen scroll>
      <View style={s.head}>
        <T v="title" style={s.title}>
          BioTwin
        </T>
        <Chip label={`Synced ${twin.syncedAt}`} dot />
      </View>

      <Card style={s.hero}>
        <View style={s.heroText}>
          <Label>Biological age</Label>
          <T v="display" style={s.age}>
            {twin.biologicalAge.toFixed(1)}
          </T>
          <T v="small" color={colors.inkMuted}>
            {`${twin.yearsYounger} years younger\nthan your calendar age`}
          </T>
          <View style={s.paceBlock}>
            <View style={s.between}>
              <T v="small" color={colors.inkMuted}>
                Pace of aging
              </T>
              <T v="small">{`${twin.paceOfAging}×`}</T>
            </View>
            <View
              style={s.paceBar}
              onLayout={e => setW(e.nativeEvent.layout.width)}
            >
              {w > 0 && <PaceBar value={twin.paceOfAging} width={w} />}
            </View>
          </View>
          <View style={s.mini}>
            <View>
              <T v="small" color={colors.inkFaint}>
                Score
              </T>
              <T>{String(twin.score)}</T>
            </View>
            <View>
              <T v="small" color={colors.inkFaint}>
                Accuracy
              </T>
              <T>{`${twin.accuracy}%`}</T>
            </View>
          </View>
        </View>
        <View style={s.heroFigure} pointerEvents="none">
          <TwinFigure height={250} id="tab-twin" />
        </View>
      </Card>

      <Card style={s.talk} onPress={() => navigation.navigate('Voice')}>
        <Orb size={40} id="talk-orb" />
        <View style={s.flex}>
          <T>Talk to your BioTwin</T>
          <T v="small" color={colors.inkFaint}>
            Ask about your sleep, activity or heart rate
          </T>
        </View>
        <Icon name="mic" size={18} color={colors.teal} />
      </Card>

      <Card style={s.complete} onPress={() => {}}>
        <IconCircle name="flask" size={32} color={colors.inkMuted} />
        <View style={s.flex}>
          <T>Complete your twin</T>
          <T v="small" color={colors.inkFaint}>
            A blood panel takes accuracy to 95%
          </T>
        </View>
        <Icon name="chevron" size={14} color={colors.inkFaint} />
      </Card>

      <SectionHeader title="Body systems" action="vs your age" />
      <View style={s.grid}>
        {bodySystems.map(b => (
          <Card key={b.id} style={s.system} onPress={() => {}}>
            <View style={[s.systemArt, { backgroundColor: `${b.tint}22` }]}>
              <Icon name={b.icon} size={44} color={b.tint} />
            </View>
            <View style={s.between}>
              <T v="small">{b.name}</T>
              <Icon name="chevron" size={12} color={colors.inkFaint} />
            </View>
            <T v="title" style={s.systemScore}>
              {String(b.score)}
            </T>
          </Card>
        ))}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  flex: { flex: 1 },
  between: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  head: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
  title: { fontSize: 24 },
  hero: { minHeight: 280, overflow: 'hidden', backgroundColor: '#0A0E0F' },
  heroText: { width: '58%', gap: 4, zIndex: 1 },
  age: { fontSize: 56, marginVertical: -4 },
  paceBlock: { marginTop: spacing.lg, gap: 6 },
  paceBar: { height: 16 },
  mini: { flexDirection: 'row', gap: spacing.lg, marginTop: spacing.md },
  heroFigure: { position: 'absolute', right: -24, top: 10 },
  talk: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: spacing.sm,
    borderColor: colors.tealDeep,
    borderWidth: StyleSheet.hairlineWidth,
  },
  complete: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: spacing.sm,
  },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  system: { width: '48.5%', gap: 6, padding: 12 },
  systemArt: {
    height: 90,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 4,
  },
  systemScore: { fontSize: 26 },
});
