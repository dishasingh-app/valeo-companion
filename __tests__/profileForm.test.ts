import {
  emptyProfileForm,
  readProfile,
} from '../src/features/onboarding/profileForm';

const now = new Date(2026, 11, 27);
const ok = {
  firstName: ' Mira ',
  lastName: '',
  day: '2',
  month: '4',
  year: '1995',
  sex: 'female' as const,
  heightCm: '165',
  weightKg: '58,5',
};
const dobError = (day: string, month: string, year: string) =>
  readProfile({ ...ok, day, month, year }, now).errors.dob;

test('reads a complete form into what the server expects', () => {
  expect(readProfile(ok, now)).toEqual({
    errors: {},
    profile: {
      firstName: 'Mira',
      lastName: undefined,
      dob: '1995-04-02',
      sex: 'female',
      heightCm: 165,
      weightKg: 58.5,
    },
  });
});

test('asks for everything but the last name', () => {
  const { profile, errors } = readProfile(emptyProfileForm, now);
  expect(profile).toBeNull();
  expect(Object.keys(errors).sort()).toEqual([
    'dob',
    'firstName',
    'heightCm',
    'sex',
    'weightKg',
  ]);
});

test('rejects dates that do not exist and ages outside 16 to 100', () => {
  expect(dobError('31', '2', '1995')).toBeTruthy();
  expect(dobError('29', '2', '1996')).toBeUndefined();
  expect(dobError('27', '12', '2010')).toBeUndefined(); // 16 today
  expect(dobError('28', '12', '2010')).toBeTruthy(); // 16 tomorrow
  expect(dobError('1', '1', '95')).toBeTruthy();
  expect(dobError('1', '1', '1920')).toBeTruthy();
});

test('uses the server limits for height and weight', () => {
  expect(
    readProfile({ ...ok, heightCm: '5.4' }, now).errors.heightCm,
  ).toBeTruthy();
  expect(
    readProfile({ ...ok, weightKg: '300' }, now).errors.weightKg,
  ).toBeTruthy();
});
