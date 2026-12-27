import type { Profile } from '../../api/valeoBusinessApi';

/** What the About you form holds: plain text, as typed. */
export type ProfileForm = {
  firstName: string;
  lastName: string;
  day: string;
  month: string;
  year: string;
  sex: Profile['sex'] | null;
  heightCm: string;
  weightKg: string;
};

export const emptyProfileForm: ProfileForm = {
  firstName: '',
  lastName: '',
  day: '',
  month: '',
  year: '',
  sex: null,
  heightCm: '',
  weightKg: '',
};

export type ProfileErrors = Partial<
  Record<
    'firstName' | 'lastName' | 'dob' | 'sex' | 'heightCm' | 'weightKg',
    string
  >
>;

const inRange = (text: string, lo: number, hi: number) => {
  const n = Number(text.trim().replace(',', '.'));
  return text.trim() && n >= lo && n <= hi ? n : null;
};

/** YYYY-MM-DD for a real calendar date and an age of 16 to 100, else null. */
function parseDob(f: ProfileForm, now: Date): string | null {
  const [d, m, y] = [f.day, f.month, f.year].map(v => Number(v.trim()));
  if (!Number.isInteger(d) || !Number.isInteger(m) || !(y >= 1900)) return null;
  const date = new Date(y, m - 1, d);
  // new Date() rolls 31 February over to March: reject that.
  if (date.getMonth() !== m - 1 || date.getDate() !== d) return null;
  const hadBirthday =
    now.getMonth() > m - 1 || (now.getMonth() === m - 1 && now.getDate() >= d);
  const age = now.getFullYear() - y - (hadBirthday ? 0 : 1);
  if (age < 16 || age > 100) return null;
  const two = (n: number) => String(n).padStart(2, '0');
  return `${y}-${two(m)}-${two(d)}`;
}

/**
 * Checks the form against the server's limits (POST /api/session). Everything
 * but the last name is required: the server fills gaps with a demo person's
 * details, which would make the biological age wrong.
 */
export function readProfile(
  f: ProfileForm,
  now = new Date(),
): { profile: Profile | null; errors: ProfileErrors } {
  const errors: ProfileErrors = {};
  const firstName = f.firstName.trim();
  const lastName = f.lastName.trim();
  const dob = parseDob(f, now);
  const heightCm = inRange(f.heightCm, 120, 230);
  const weightKg = inRange(f.weightKg, 35, 250);
  if (!firstName) errors.firstName = 'Enter your first name';
  else if (firstName.length > 40)
    errors.firstName = 'Use 40 characters or fewer';
  if (lastName.length > 40) errors.lastName = 'Use 40 characters or fewer';
  if (!dob) errors.dob = 'Enter a valid date. You must be 16 or older';
  if (!f.sex) errors.sex = 'Choose one';
  if (heightCm == null) errors.heightCm = '120 to 230 cm';
  if (weightKg == null) errors.weightKg = '35 to 250 kg';
  if (Object.keys(errors).length || !dob || !f.sex) {
    return { profile: null, errors };
  }
  return {
    errors,
    profile: {
      firstName,
      lastName: lastName || undefined,
      dob,
      sex: f.sex,
      heightCm: heightCm ?? undefined,
      weightKg: weightKg ?? undefined,
    },
  };
}
