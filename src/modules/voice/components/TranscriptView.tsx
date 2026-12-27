import React, { useRef } from 'react';
import {
  ScrollView,
  StyleSheet,
  View,
  type ScrollViewInstance,
} from 'react-native';
import { T } from '../../../components/ui';
import {
  ValeoItemCard,
  type ValeoCardItem,
} from '../../../components/ValeoItemCard';
import { colors, spacing } from '../../../theme';
import type { TranscriptEntry } from '../types/voice.types';

type Props = {
  entries: TranscriptEntry[];
  placeholder?: string;
  onCard: (item: ValeoCardItem) => void;
};

/**
 * Live captions. The newest assistant line is large; earlier lines and the
 * user's words are quieter. Auto-scrolls to the latest words.
 */
export function TranscriptView({ entries, placeholder, onCard }: Props) {
  const scroll = useRef<ScrollViewInstance>(null);
  const lastAssistant = [...entries]
    .reverse()
    .find(e => e.role === 'assistant')?.id;

  if (!entries.length) {
    return (
      <View style={s.empty}>
        {placeholder ? (
          <T v="body" color={colors.inkFaint} style={s.center}>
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
            <T v="small" color={colors.inkMuted} style={s.userText}>
              {e.text}
            </T>
          </View>
        ) : (
          <View key={e.id} style={s.answer}>
            {e.text || e.interrupted ? (
              <T
                v={e.id === lastAssistant ? 'heading' : 'body'}
                color={e.id === lastAssistant ? colors.ink : colors.inkMuted}
                style={[s.assistant, e.id === lastAssistant && s.latest]}
              >
                {e.text}
                {e.interrupted ? (
                  <T v="small" color={colors.inkFaint}>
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

const s = StyleSheet.create({
  scroll: { flex: 1 },
  content: { paddingVertical: spacing.sm, gap: 12 },
  empty: { flex: 1, justifyContent: 'center', paddingHorizontal: spacing.lg },
  center: { textAlign: 'center' },
  userRow: { alignItems: 'flex-end' },
  userText: {
    maxWidth: '85%',
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 8,
    overflow: 'hidden',
  },
  answer: { gap: 12 },
  assistant: { paddingRight: spacing.lg },
  latest: { fontSize: 20, lineHeight: 28 },
});
