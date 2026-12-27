import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  View,
  type ScrollViewInstance,
} from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import {
  BackButton,
  Card,
  Chip,
  IconCircle,
  Screen,
  SmallButton,
  T,
} from '../../components/ui';
import { VMark } from '../../components/marks';
import { ValeoItemCard } from '../../components/ValeoItemCard';
import { ServerChart } from '../../components/ServerChart';
import { makeStyles, spacing, useTheme } from '../../theme';
import type { RootStackParamList } from '../../navigation/types';
import { Composer } from './Composer';
import { api, ensureSession, errorCode, errorMessage } from '../../api/client';
import { useStarters } from '../../api/useStarters';
import { openValeoItem } from '../../api/valeoLinks';
import type { ChatMessage, ValeoItem } from '../../api/valeoBusinessApi';

type Props = NativeStackScreenProps<RootStackParamList, 'Chat'>;

type Entry =
  | { kind: 'user'; id: string; text: string }
  | { kind: 'assistant'; id: string; message: ChatMessage }
  | { kind: 'error'; id: string; text: string; retry: string };

let nextId = 0;
const key = () => String(++nextId);

// Slide 4, screen 3: Valeo AI on the Valeo Business server. It answers from the
// member's own watch data (Claude on Bedrock when the server has keys, rule-based
// offline replies otherwise), with a chart and Valeo coach or test cards.
export function ChatScreen({ navigation, route }: Props) {
  const { colors } = useTheme();
  const s = useStyles();
  const first = route.params?.prompt;
  const [entries, setEntries] = useState<Entry[]>([]);
  const starters = useStarters();
  const [thinking, setThinking] = useState(false);
  const conversationId = useRef<number | null>(null);
  const scroll = useRef<ScrollViewInstance>(null);
  const sentFirst = useRef(false);

  const send = useCallback(
    async (text: string) => {
      const trimmed = text.trim().slice(0, 600);
      if (!trimmed || thinking) return;
      setEntries(e => [...e, { kind: 'user', id: key(), text: trimmed }]);
      setThinking(true);
      try {
        await ensureSession();
        if (conversationId.current == null) {
          const c = await api.newConversation(trimmed.slice(0, 80));
          conversationId.current = c.conversation.id;
        }
        const res = await api.send(conversationId.current, trimmed);
        setEntries(e => [
          ...e,
          { kind: 'assistant', id: key(), message: res.message },
        ]);
      } catch (err) {
        const text_ =
          errorCode(err) === 'DAILY_LIMIT'
            ? errorMessage(err)
            : errorCode(err) === 'NETWORK' || errorCode(err) === 'TIMEOUT'
            ? `${errorMessage(err)} Check that it is running, then try again.`
            : errorMessage(err);
        setEntries(e => [
          ...e,
          { kind: 'error', id: key(), text: text_, retry: trimmed },
        ]);
      } finally {
        setThinking(false);
      }
    },
    [thinking],
  );

  useEffect(() => {
    if (first && !sentFirst.current) {
      sentFirst.current = true;
      send(first);
    }
  }, [first, send]);

  const lastAssistant = [...entries]
    .reverse()
    .find(
      (e): e is Extract<Entry, { kind: 'assistant' }> => e.kind === 'assistant',
    );
  const chips = lastAssistant?.message.followUps?.length
    ? lastAssistant.message.followUps
    : entries.length === 0
    ? starters
    : [];

  return (
    <Screen edges={['top', 'bottom']} style={s.body}>
      <View style={s.head}>
        <BackButton onPress={navigation.goBack} />
        <T v="heading">Valeo AI</T>
        <IconCircle
          name="history"
          size={44}
          bg="transparent"
          color={colors.inkMuted}
        />
      </View>

      <KeyboardAvoidingView
        style={s.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          ref={scroll}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={s.thread}
          onContentSizeChange={() => scroll.current?.scrollToEnd()}
        >
          {entries.length === 0 && !thinking && (
            <View style={s.empty}>
              <VMark size={72} color={colors.rings} />
              <T color={colors.inkMuted} style={s.center}>
                Ask about your sleep, heart rate, activity or today's plan.
                Answers use your own watch data.
              </T>
            </View>
          )}

          {entries.map(e =>
            e.kind === 'user' ? (
              <Bubble key={e.id} text={e.text} />
            ) : e.kind === 'error' ? (
              <Card key={e.id} style={s.errorCard}>
                <T v="small" color={colors.danger}>
                  {e.text}
                </T>
                <SmallButton label="Try again" onPress={() => send(e.retry)} />
              </Card>
            ) : (
              <Reply
                key={e.id}
                m={e.message}
                onItem={item => openValeoItem(item.id, 'chat', item.url)}
              />
            ),
          )}

          {thinking && (
            <View style={s.from}>
              <Mark />
              <ActivityIndicator size="small" color={colors.inkMuted} />
              <T v="small" color={colors.inkMuted}>
                Valeo is reading your data…
              </T>
            </View>
          )}
        </ScrollView>

        {chips.length > 0 && (
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            style={s.quickRow}
            contentContainerStyle={s.quick}
          >
            {chips.map(q => (
              <SmallButton key={q} label={q} outline onPress={() => send(q)} />
            ))}
          </ScrollView>
        )}
        <Composer
          placeholder="Ask Valeo"
          onSend={send}
          onVoice={() => navigation.navigate('Voice')}
        />
      </KeyboardAvoidingView>
    </Screen>
  );
}

function Reply({
  m,
  onItem,
}: {
  m: ChatMessage;
  onItem: (item: ValeoItem) => void;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  const lines = m.text.split('\n').filter(l => l.trim());
  return (
    <View style={s.reply}>
      <View style={s.from}>
        <Mark />
        <T v="label">Valeo</T>
        {m.source?.mode === 'offline' && <Chip label="Offline demo reply" />}
      </View>
      {lines.map((l, i) => (
        <T key={i}>{l}</T>
      ))}

      {m.chart && m.chart.values.some(v => v != null) ? (
        <Card plain style={s.chart}>
          <View style={s.between}>
            <T v="label" style={s.flex}>
              {m.chart.label}
              {m.chart.per ? ` · ${m.chart.per}` : ''}
            </T>
            {m.chart.change ? (
              <Chip label={m.chart.change} tone={m.chart.changeTone} />
            ) : null}
          </View>
          <ServerChart
            kind={m.chart.kind}
            labels={m.chart.days}
            values={m.chart.values}
            range={m.chart.baseline}
          />
        </Card>
      ) : null}

      {m.grounding ? (
        <T v="small" color={colors.inkMuted}>
          {m.grounding}
        </T>
      ) : null}

      {(m.recommendations ?? []).map(item => (
        <ValeoItemCard key={item.id} item={item} onPress={() => onItem(item)} />
      ))}
    </View>
  );
}

function Mark() {
  const { colors } = useTheme();
  return <VMark size={22} color={colors.icon} lines={4} step={0.2} />;
}

function Bubble({ text }: { text: string }) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.bubble}>
      <T color={colors.onAccent}>{text}</T>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  body: { paddingHorizontal: 20 },
  flex: { flex: 1 },
  center: { textAlign: 'center' },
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
  empty: {
    alignItems: 'center',
    gap: spacing.md,
    marginTop: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  reply: { gap: 10 },
  bubble: {
    alignSelf: 'flex-end',
    maxWidth: '80%',
    backgroundColor: colors.accent,
    borderRadius: 20,
    borderBottomRightRadius: 4,
    paddingHorizontal: 16,
    paddingVertical: 11,
  },
  from: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  chart: { gap: 10 },
  errorCard: { gap: spacing.sm, alignItems: 'flex-start' },
  // Chips scroll to the edge of the screen.
  quickRow: { flexGrow: 0, marginHorizontal: -20 },
  quick: { gap: 8, paddingHorizontal: 20, paddingVertical: spacing.sm },
}));
