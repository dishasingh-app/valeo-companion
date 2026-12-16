import React, { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  BackButton,
  Card,
  Chip,
  IconCircle,
  Orb,
  Screen,
  SmallButton,
  T,
} from '../../components/ui';
import { WeekBars } from '../../components/visuals';
import { colors, radius, spacing } from '../../theme';
import { deepSleepWeek } from '../../data/sample';
import type { RootStackParamList } from '../../navigation/types';
import { Composer } from './Composer';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

const QUICK = ['How do I fix my sleep?', 'Is my heart OK?', 'Plan my week'];

// Slide 4, screen 3: a grounded answer with a chart and bookable next steps.
// Replies are sample content until the assistant backend is connected.
export function ChatScreen({ navigation, route }: Props) {
  const first = route.params?.prompt ?? 'Why do I feel so drained this week?';
  const [extra, setExtra] = useState<string[]>([]);
  const [w, setW] = useState(0);

  return (
    <Screen edges={['top', 'bottom']} style={s.body}>
      <View style={s.head}>
        <BackButton onPress={navigation.goBack} />
        <T>Feeling drained</T>
        <IconCircle name="history" size={32} color={colors.inkMuted} />
      </View>

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.thread}
        >
          <Bubble text={first} />

          <View style={s.from}>
            <Orb size={14} id="chat-orb" />
            <T v="small" color={colors.inkMuted}>
              Valeo
            </T>
          </View>
          <T>
            {'Two things stand out. Your '}
            <T style={s.bold}>deep sleep is down 22%</T>
            {' since Sunday, and your '}
            <T style={s.bold}>resting heart rate has run 6 bpm high</T>
            {' for 5 days.'}
          </T>

          <Card style={s.chart}>
            <View style={s.between}>
              <T v="small" color={colors.inkMuted}>
                Deep sleep · last 7 nights
              </T>
              <Chip label="−22%" tone="orange" />
            </View>
            <View onLayout={e => setW(e.nativeEvent.layout.width)}>
              {w > 0 && <WeekBars values={deepSleepWeek} width={w} />}
            </View>
          </Card>

          <T>
            That pattern usually means under-recovery, but low iron or vitamin D
            feels the same. Here's what I'd do:
          </T>
          <T v="small" color={colors.inkFaint}>
            From your Valeo Ring · face scan · clinical guidelines
          </T>

          <Card style={s.rec}>
            <IconCircle name="flask" size={44} color={colors.teal} />
            <View style={s.flex}>
              <T v="small" color={colors.teal}>
                Blood test · covered
              </T>
              <T>Energy and recovery panel</T>
              <T v="small" color={colors.inkFaint}>
                Ferritin, vitamin D, thyroid · at home
              </T>
            </View>
            <SmallButton
              label="Book"
              onPress={() => navigation.navigate('Checkout')}
            />
          </Card>
          <Card style={s.rec}>
            <IconCircle name="person" size={44} color={colors.orange} />
            <View style={s.flex}>
              <T v="small" color={colors.orange}>
                Coach · 15 min
              </T>
              <T>Talk it through with a sleep coach</T>
            </View>
            <SmallButton
              label="Book"
              onPress={() => navigation.navigate('Checkout')}
            />
          </Card>

          {extra.map((t, i) => (
            <View key={i} style={s.gap}>
              <Bubble text={t} />
              <T v="small" color={colors.inkFaint}>
                Sample conversation: live answers arrive once the assistant is
                connected.
              </T>
            </View>
          ))}
        </ScrollView>

        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={s.quickRow}
          contentContainerStyle={s.quick}
        >
          {QUICK.map(q => (
            <SmallButton
              key={q}
              label={q}
              dark
              onPress={() => setExtra(v => [...v, q])}
            />
          ))}
        </ScrollView>
        <Composer
          placeholder="Reply to Valeo"
          onSend={t => setExtra(v => [...v, t])}
          onVoice={() => navigation.navigate('Voice')}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Bubble({ text }: { text: string }) {
  return (
    <View style={s.bubble}>
      <T v="small">{text}</T>
    </View>
  );
}

const s = StyleSheet.create({
  body: { paddingHorizontal: spacing.md },
  flex: { flex: 1 },
  bold: { fontWeight: '600' },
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
    marginBottom: spacing.sm,
  },
  thread: { gap: spacing.sm + 4, paddingBottom: spacing.md },
  gap: { gap: 6 },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    backgroundColor: colors.surfaceRaised,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 9,
  },
  from: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  chart: { gap: spacing.md },
  rec: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  quickRow: { flexGrow: 0 },
  quick: { gap: 8, paddingVertical: spacing.sm },
});
