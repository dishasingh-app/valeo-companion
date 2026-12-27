import React, { useState } from 'react';
import { Pressable, TextInput, View } from 'react-native';
import { Icon } from '../../components/Icon';
import { font, makeStyles, useTheme } from '../../theme';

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
  const { colors } = useTheme();
  const s = useStyles();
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
      <TextInput
        value={text}
        onChangeText={setText}
        onSubmitEditing={send}
        returnKeyType="send"
        placeholder={placeholder}
        placeholderTextColor={colors.inkMuted}
        style={s.input}
      />
      <Pressable
        hitSlop={8}
        onPress={text ? send : onVoice}
        accessibilityLabel={text ? 'Send' : 'Dictate'}
      >
        <Icon name={text ? 'chevron' : 'mic'} size={20} color={colors.ink} />
      </Pressable>
      <Pressable
        onPress={onVoice}
        style={s.voice}
        accessibilityLabel="Start voice session"
      >
        <Icon name="wave" size={20} color={colors.onAccent} />
      </Pressable>
    </View>
  );
}

const useStyles = makeStyles(({ colors }) => ({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    height: 58,
    marginBottom: 8,
    paddingLeft: 18,
    paddingRight: 5,
    borderRadius: 30,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.plain,
  },
  input: {
    ...font('medium'),
    flex: 1,
    height: 46,
    color: colors.ink,
    fontSize: 15,
    paddingVertical: 0,
  },
  voice: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
}));
