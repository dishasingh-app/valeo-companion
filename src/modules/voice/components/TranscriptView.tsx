import React, { useRef } from 'react';
import { ScrollView, View, type ScrollViewInstance } from 'react-native';
import { T } from '../../../components/ui';
import {
  ValeoItemCard,
  type ValeoCardItem,
} from '../../../components/ValeoItemCard';
import { font, makeStyles, spacing, useTheme } from '../../../theme';
import type { TranscriptEntry } from '../types/voice.types';

type Props = {
  entries: TranscriptEntry[];
  placeholder?: string;
  onCard: (item: ValeoCardItem) => void;
};

/**
 * Live captions, scrolled to the latest words. At night the newest answer is
 * large and earlier lines are quieter; by day both sides are chat bubbles.
 */
export function TranscriptView({ entries, placeholder, onCard }: Props) {
  const { colors, isNight } = useTheme();
  const s = useStyles();
  const scroll = useRef<ScrollViewInstance>(null);
  const lastAssistant = [...entries]
    .reverse()
    .find(e => e.role === 'assistant')?.id;

  if (!entries.length) {
    return (
      <View style={s.empty}>
        {placeholder ? (
          <T v="body" color={colors.inkMuted} style={s.center}>
            {placeholder}
          </T>
        ) : null}
      </View>
    );
  }

  return (
    <ScrollView
      ref={scroll}
      style={s.scroll}
      contentContainerStyle={s.content}
      showsVerticalScrollIndicator={false}
      onContentSizeChange={() =>
        scroll.current?.scrollToEnd({ animated: true })
      }
    >
      {entries.map(e =>
        e.role === 'user' ? (
          <View key={e.id} style={s.userRow}>
            <T
              style={s.userText}
              color={isNight ? colors.ink : colors.onAccent}
            >
              {e.text}
            </T>
          </View>
        ) : (
          <View key={e.id} style={s.answer}>
            {e.text || e.interrupted ? (
              <T
                color={
                  isNight && e.id !== lastAssistant
                    ? colors.inkMuted
                    : colors.ink
                }
                style={[
                  s.assistant,
                  isNight && e.id === lastAssistant && s.latest,
                ]}
              >
                {e.text}
                {e.interrupted ? (
                  <T v="small" color={colors.inkMuted}>
                    {'  — interrupted'}
                  </T>
                ) : null}
              </T>
            ) : null}
            {e.cards?.map(item => (
              <ValeoItemCard
                key={item.id}
                item={item}
                onPress={() => onCard(item)}
              />
            ))}
          </View>
        ),
      )}
    </ScrollView>
  );
}

const useStyles = makeStyles(({ colors, isNight }) => ({
  scroll: { flex: 1 },
  content: { paddingVertical: spacing.sm, gap: 12 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  center: { textAlign: 'center' },
  userRow: { alignItems: 'flex-end' },
  userText: {
    maxWidth: '85%',
    paddingHorizontal: 15,
    paddingVertical: 10,
    borderRadius: 18,
    borderBottomRightRadius: 4,
    backgroundColor: isNight ? colors.surfaceRaised : colors.accent,
    overflow: 'hidden',
  },
  answer: { gap: 12 },
  assistant: isNight
    ? { paddingRight: spacing.lg }
    : {
        alignSelf: 'flex-start',
        maxWidth: '92%',
        paddingHorizontal: 16,
        paddingVertical: 13,
        borderRadius: 18,
        borderBottomLeftRadius: 4,
        borderWidth: 1,
        borderColor: colors.border,
        backgroundColor: colors.surface,
        overflow: 'hidden',
      },
  latest: { ...font('medium'), fontSize: 19, lineHeight: 28 },
}));
