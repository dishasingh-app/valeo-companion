import React, { useRef, useState } from 'react';
import { Pressable, TextInput, View, type TextInputProps } from 'react-native';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Label, PrimaryButton, StepScreen, T } from '../../components/ui';
import type { OnboardingStackParamList } from '../../navigation/types';
import { startSession } from '../../api/client';
import { font, makeStyles, useTheme } from '../../theme';
import {
  emptyProfileForm,
  readProfile,
  type ProfileErrors,
  type ProfileForm,
} from './profileForm';

type Props = NativeStackScreenProps<OnboardingStackParamList, 'AboutYou'>;
type InputRef = React.ComponentRef<typeof TextInput>;

const SEXES = [
  ['female', 'Female'],
  ['male', 'Male'],
] as const;

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: string;
  children: React.ReactNode;
}) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <View style={s.field}>
      <Label color={colors.ink}>{label}</Label>
      {children}
      {error ? (
        <T v="small" color={colors.danger}>
          {error}
        </T>
      ) : null}
    </View>
  );
}

function Input({
  inputRef,
  style,
  ...props
}: TextInputProps & { inputRef?: React.Ref<InputRef> }) {
  const { colors } = useTheme();
  const s = useStyles();
  return (
    <TextInput
      ref={inputRef}
      placeholderTextColor={colors.inkMuted}
      cursorColor={colors.icon}
      style={[s.input, style]}
      {...props}
    />
  );
}

// Between Welcome and step 1: who the BioTwin is for. Creates the member on
// the Valeo server with these details, so pairing can upload straight away.
export function AboutYouScreen({ navigation }: Props) {
  const { colors } = useTheme();
  const s = useStyles();
  const [form, setForm] = useState<ProfileForm>(emptyProfileForm);
  const [errors, setErrors] = useState<ProfileErrors>({});
  const month = useRef<InputRef>(null);
  const year = useRef<InputRef>(null);

  const set = (key: keyof ProfileForm) => (value: string) => {
    setForm(f => ({ ...f, [key]: value }));
    const field =
      key === 'day' || key === 'month' || key === 'year' ? 'dob' : key;
    setErrors(e => ({ ...e, [field]: undefined }));
  };

  const next = () => {
    const res = readProfile(form);
    setErrors(res.errors);
    if (!res.profile) return;
    // Offline is fine: the details are kept and later steps retry with them.
    startSession(res.profile).catch(() => {});
    navigation.navigate('ConnectDevice');
  };

  return (
    <StepScreen
      label="Before we start"
      title="About you"
      sub="Your BioTwin compares you with people of your age and body, so these details shape your biological age."
      onBack={navigation.goBack}
      footer={<PrimaryButton label="Continue" onPress={next} />}
    >
      <Field label="First name" error={errors.firstName}>
        <Input
          value={form.firstName}
          onChangeText={set('firstName')}
          autoCapitalize="words"
          autoComplete="given-name"
          maxLength={40}
          accessibilityLabel="First name"
        />
      </Field>
      <Field label="Last name · optional" error={errors.lastName}>
        <Input
          value={form.lastName}
          onChangeText={set('lastName')}
          autoCapitalize="words"
          autoComplete="family-name"
          maxLength={40}
          accessibilityLabel="Last name, optional"
        />
      </Field>

      <Field label="Date of birth" error={errors.dob}>
        <View style={s.row}>
          <Input
            value={form.day}
            onChangeText={v => {
              set('day')(v);
              if (v.length === 2) month.current?.focus();
            }}
            placeholder="DD"
            keyboardType="number-pad"
            maxLength={2}
            style={s.flex}
            accessibilityLabel="Day of birth"
          />
          <Input
            inputRef={month}
            value={form.month}
            onChangeText={v => {
              set('month')(v);
              if (v.length === 2) year.current?.focus();
            }}
            placeholder="MM"
            keyboardType="number-pad"
            maxLength={2}
            style={s.flex}
            accessibilityLabel="Month of birth"
          />
          <Input
            inputRef={year}
            value={form.year}
            onChangeText={set('year')}
            placeholder="YYYY"
            keyboardType="number-pad"
            maxLength={4}
            style={s.year}
            accessibilityLabel="Year of birth"
          />
        </View>
      </Field>

      <Field label="Sex" error={errors.sex}>
        <View style={s.row}>
          {SEXES.map(([value, label]) => {
            const on = form.sex === value;
            return (
              <Pressable
                key={value}
                onPress={() => set('sex')(value)}
                accessibilityRole="radio"
                accessibilityState={{ checked: on }}
                style={[s.choice, on && s.choiceOn]}
              >
                <T v="strong" color={on ? colors.onAccent : colors.ink}>
                  {label}
                </T>
              </Pressable>
            );
          })}
        </View>
      </Field>

      <View style={s.row}>
        <View style={s.flex}>
          <Field label="Height · cm" error={errors.heightCm}>
            <Input
              value={form.heightCm}
              onChangeText={set('heightCm')}
              keyboardType="decimal-pad"
              maxLength={5}
              accessibilityLabel="Height in centimetres"
            />
          </Field>
        </View>
        <View style={s.flex}>
          <Field label="Weight · kg" error={errors.weightKg}>
            <Input
              value={form.weightKg}
              onChangeText={set('weightKg')}
              keyboardType="decimal-pad"
              maxLength={5}
              accessibilityLabel="Weight in kilograms"
            />
          </Field>
        </View>
      </View>
    </StepScreen>
  );
}

const useStyles = makeStyles(({ colors, radius }) => ({
  flex: { flex: 1 },
  field: { gap: 6 },
  row: { flexDirection: 'row', gap: 10 },
  input: {
    ...font('medium'),
    height: 50,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    color: colors.ink,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 0,
  },
  year: { flex: 1.6 },
  choice: {
    flex: 1,
    height: 50,
    borderRadius: radius.input,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  choiceOn: { borderColor: colors.accent, backgroundColor: colors.accent },
}));
