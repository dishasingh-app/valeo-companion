// Onboarding step 3: lifestyle questions, each shown next to what the
// wearables already say. Dummy data until the questionnaire comes from the
// backend.

/** What the wearables show for a question, drawn above the options. */
export type Evidence =
  | {
      // One column of dots per night (e.g. wake-ups).
      kind: 'dots';
      label: string;
      value: string;
      counts: number[];
      days: string[];
    }
  | {
      // One bar per day, scaled to the largest value.
      kind: 'bars';
      label: string;
      value: string;
      values: number[];
      days: string[];
    };

export interface Question {
  id: string;
  title: string;
  /** Shown under the title. */
  hint?: string;
  evidence?: Evidence;
  options: string[];
  /** Several answers allowed ("select all that apply"). */
  multi?: boolean;
}

const WEEK = ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'];

export const questions: Question[] = [
  {
    id: 'goal',
    title: 'What matters most to you right now?',
    hint: 'Your twin puts this first in your daily plan.',
    options: ['Sleep better', 'More energy', 'Less stress', 'Lose weight'],
  },
  {
    id: 'workday',
    title: 'How active is a typical workday?',
    evidence: {
      kind: 'bars',
      label: 'From your watch · last 7 days',
      value: '5,840 steps a day',
      values: [8200, 9100, 4300, 3900, 5200, 4100, 6100],
      days: WEEK,
    },
    options: [
      'Mostly sitting',
      'Some walking',
      'On my feet most of the day',
      'Physical work',
    ],
  },
  {
    id: 'exercise',
    title: 'How often do you exercise?',
    evidence: {
      kind: 'bars',
      label: 'Active minutes · last 7 days',
      value: '3 workouts',
      values: [45, 0, 30, 0, 0, 40, 0],
      days: WEEK,
    },
    options: [
      'Rarely',
      '1 to 2 times a week',
      '3 to 4 times a week',
      '5 or more',
    ],
  },
  {
    id: 'sleep',
    title: 'How has your sleep felt this month?',
    evidence: {
      kind: 'dots',
      label: 'From your ring · last 7 nights',
      value: '3.1 wake-ups a night',
      counts: [3, 2, 4, 3, 2, 4, 3],
      days: WEEK,
    },
    options: [
      'Restful most nights',
      'I wake up during the night',
      'Too short, work runs late',
      'Hard to fall asleep',
    ],
  },
  {
    id: 'bedtime',
    title: 'When do you usually go to bed?',
    evidence: {
      kind: 'bars',
      label: 'Hours asleep · last 7 nights',
      value: 'Lights out 00:40 on average',
      values: [7.6, 8.1, 6.2, 5.9, 6.4, 6.0, 6.8],
      days: WEEK,
    },
    options: [
      'Before 22:00',
      '22:00 to 23:00',
      '23:00 to midnight',
      'After midnight',
    ],
  },
  {
    id: 'stress',
    title: 'How stressed have you felt at work lately?',
    evidence: {
      kind: 'bars',
      label: 'HRV · last 7 days',
      value: '41 ms, below your baseline',
      values: [52, 55, 44, 39, 41, 37, 43],
      days: WEEK,
    },
    options: ['Rarely', 'Sometimes', 'Often', 'Almost always'],
  },
  {
    id: 'caffeine',
    title: 'How much caffeine do you have a day?',
    hint: 'Coffee, tea, energy drinks.',
    options: ['None', '1 cup', '2 to 3 cups', '4 or more'],
  },
  {
    id: 'alcohol',
    title: 'How many days a week do you drink alcohol?',
    options: ['Never', '1 day', '2 to 3 days', '4 or more days'],
  },
  {
    id: 'diet',
    title: 'How would you describe your diet?',
    options: [
      'Mostly home-cooked',
      'A mix of home and eating out',
      'Mostly eating out or delivery',
      'I often skip meals',
    ],
  },
  {
    id: 'conditions',
    title: 'Do any of these apply to you?',
    hint: 'Select all that apply. Only your doctor sees this.',
    multi: true,
    options: [
      'High blood pressure',
      'Diabetes or prediabetes',
      'High cholesterol',
      'None of these',
    ],
  },
];

/** The answer that clears all others in a multi-select question. */
export const NONE_OF_THESE = 'None of these';
