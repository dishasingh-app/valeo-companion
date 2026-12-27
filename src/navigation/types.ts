import type { NavigatorScreenParams } from '@react-navigation/native';

// Onboarding flow from slide 2: about four minutes to a live BioTwin.
export type OnboardingStackParamList = {
  Welcome: undefined;
  AboutYou: undefined;
  ConnectDevice: undefined;
  PairDevice: undefined;
  FaceScan: undefined;
  Questionnaire: undefined;
  BuildTwin: undefined;
  Reveal: undefined;
};

// Main app: three tabs.
export type MainTabParamList = {
  Today: undefined;
  BioTwin: undefined;
  Menu: undefined;
};

// Screens pushed over the tabs (no tab bar).
export type RootStackParamList = {
  Onboarding: NavigatorScreenParams<OnboardingStackParamList>;
  Main: NavigatorScreenParams<MainTabParamList>;
  Chat: { prompt?: string } | undefined;
  Voice: undefined;
  Checkout: undefined;
  PairDevice: undefined;
  Document: { title: string };
};

declare global {
  namespace ReactNavigation {
    interface RootParamList extends RootStackParamList {}
  }
}
