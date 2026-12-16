import React, { useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { colors, radius } from '../../theme';

// Text field with mic and live-voice buttons (slide 4).
export function Composer({
  placeholder,
  onSend,
  onVoice,
}: {
  placeholder: string;
  onSend: (text: string) => void;
  onVoice: () => void;
}) {
  const [text, setText] = useState('');
  const send = () => {
    const t = text.trim();
    if (t) {
      onSend(t);
      setText('');
    }
  };
  return (
    <View style={s.bar}>
      <Icon name="plus" size={18} color={colors.inkMuted} />
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={send}
        returnKeyType="send"
        placeholder={placeholder}
        placeholderTextColor={colors.inkFaint}
        style={s.input}
      />
      <Pressable
        hitSlop={8}
        onPress={text ? send : onVoice}
        accessibilityLabel={text ? 'Send' : 'Dictate'}
      >
        <Icon
          name={text ? 'chevron' : 'mic'}
          size={18}
          color={colors.inkMuted}
        />
      </Pressable>
      <Pressable
        onPress={onVoice}
        style={s.voice}
        accessibilityLabel="Start voice session"
      >
        <Icon name="wave" size={16} color={colors.buttonInk} />
      </Pressable>
    </View>
  );
}

const s = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.surface,
    borderRadius: radius.pill,
    paddingLeft: 16,
    paddingRight: 5,
    height: 50,
  },
  input: { flex: 1, color: colors.ink, fontSize: 15, paddingVertical: 0 },
  voice: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.teal,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
