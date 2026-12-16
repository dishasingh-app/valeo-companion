// Sample data copied from the "Valeo for Work" prototype slides.
// Replace with real data from the device layer and backend as they land.

import type { IconName } from '../components/Icon';

export const user = { firstName: 'Omar', employer: 'Meridian' };

export const twin = {
  biologicalAge: 33.8,
  yearsYounger: 2.2,
  paceOfAging: 0.9,
  score: 78,
  accuracy: 72,
  systemsModelled: 6,
  nights: 62,
  syncedAt: '07:02',
};

export type ScoreKey = 'recovery' | 'sleep' | 'activity';

export interface DayStep {
  id: string;
  time: string;
  title: string;
  detail: string;
  icon: IconName;
  tint: string;
  done?: boolean;
  progress?: number;
  loggable?: boolean;
}

export const today = {
  dateLabel: 'Fri, 12 Dec',
  streak: 12,
  protocol: 'Deep Sleep Reset · Day 9',
  steps: [
    {
      id: 'light',
      time: '7:14',
      title: 'Morning light',
      detail: "10 min outside · sets tonight's sleepiness",
      icon: 'sun',
      tint: '#E3B04F',
      done: true,
    },
    {
      id: 'walk',
      time: '1:00',
      title: 'Walk after lunch',
      detail: '3,920 of 7,000 steps',
      icon: 'walk',
      tint: '#E38B4F',
      progress: 0.56,
      loggable: true,
    },
    {
      id: 'mag',
      time: '9:00',
      title: 'Magnesium after dinner',
      detail: '300 mg · from your supplement pack',
      icon: 'pill',
      tint: '#7FD8D0',
    },
    {
      id: 'wind',
      time: '10:15',
      title: 'Screens off, wind down',
      detail: 'Lights out by 10:45 pm',
      icon: 'moon',
      tint: '#9FB6FF',
    },
  ] as DayStep[],
  insight: {
    title: 'Resting heart rate is rising',
    sub: 'Last 7 days · baseline 58–62 bpm',
    badge: '5 days',
    days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
    values: [59, 60, 62, 63, 63, 64, 64],
    range: [58, 62] as [number, number],
    body: '6 bpm above your range. With low deep sleep, this often means under-recovery or a cold coming on.',
  },
};

export const bodySystems = [
  {
    id: 'heart',
    name: 'Heart',
    score: 84,
    icon: 'heart' as IconName,
    tint: '#E5624F',
  },
  {
    id: 'sleep',
    name: 'Sleep',
    score: 68,
    icon: 'moon' as IconName,
    tint: '#9FB6FF',
  },
  {
    id: 'metabolic',
    name: 'Metabolic',
    score: 74,
    icon: 'flame' as IconName,
    tint: '#E38B4F',
  },
  {
    id: 'recovery',
    name: 'Recovery',
    score: 79,
    icon: 'spark' as IconName,
    tint: '#7FD8D0',
  },
  {
    id: 'brain',
    name: 'Brain and stress',
    score: 71,
    icon: 'wave' as IconName,
    tint: '#C59BFF',
  },
  {
    id: 'fitness',
    name: 'Fitness',
    score: 77,
    icon: 'walk' as IconName,
    tint: '#E3B04F',
  },
];

export const deepSleepWeek = [0.92, 0.88, 0.9, 0.7, 0.66, 0.6, 0.58];

export const wearables = [
  {
    id: 'valeo-ring',
    name: 'Valeo Ring',
    detail: '62 nights imported',
    icon: 'ring' as IconName,
  },
  {
    // Bluetooth watch via the QC Wireless SDK (opens the pairing sheet).
    id: 'smartwatch',
    name: 'Smartwatch',
    detail: 'Heart rate, sleep, SpO₂ · Bluetooth',
    icon: 'watch' as IconName,
    pair: true,
  },
  {
    id: 'apple-health',
    name: 'Apple Health',
    detail: 'Steps, workouts, cycle',
    icon: 'phone' as IconName,
  },
  {
    id: 'oura',
    name: 'Oura',
    detail: 'Sleep and readiness',
    icon: 'ring' as IconName,
  },
  {
    id: 'others',
    name: 'WHOOP, Garmin, Fitbit',
    detail: 'Strain, HRV, training load',
    icon: 'spark' as IconName,
  },
];

export const sleepQuestion = {
  title: 'How has your sleep felt this month?',
  evidence: {
    label: 'From your ring · last 7 nights',
    value: '3.1 wake-ups a night',
  },
  wakeUps: [3, 2, 4, 3, 2, 4, 3],
  days: ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri'],
  options: [
    'Restful most nights',
    'I wake up during the night',
    'Too short, work runs late',
    'Hard to fall asleep',
  ],
};
