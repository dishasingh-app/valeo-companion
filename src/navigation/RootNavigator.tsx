import React, { useMemo } from 'react';
import { View } from 'react-native';
import {
  DarkTheme,
  DefaultTheme,
  NavigationContainer,
} from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import {
  createBottomTabNavigator,
  type BottomTabBarProps,
} from '@react-navigation/bottom-tabs';
import type {
  MainTabParamList,
  OnboardingStackParamList,
  RootStackParamList,
} from './types';
import { TabBar } from './TabBar';
import { useAppState } from '../state/AppState';
import { layout } from '../components/ui';
import { useTheme } from '../theme';
import {
  BuildTwinScreen,
  ConnectDeviceScreen,
  FaceScanScreen,
  QuestionnaireScreen,
  RevealScreen,
  WelcomeScreen,
} from '../features/onboarding/OnboardingScreens';
import { AboutYouScreen } from '../features/onboarding/AboutYouScreen';
import { TodayScreen } from '../features/today/TodayScreen';
import { BioTwinScreen } from '../features/biotwin/BioTwinScreen';
import { ChatScreen } from '../features/ask-twin/ChatScreen';
import { VoiceScreen } from '../modules/voice/screens/VoiceScreen';
import { CheckoutScreen } from '../features/ask-twin/CheckoutScreen';
import { PairDeviceScreen } from '../features/devices/PairDeviceScreen';
import { MenuScreen } from '../features/menu/MenuScreen';
import { DocumentScreen } from '../features/menu/DocumentScreen';

const Root = createNativeStackNavigator<RootStackParamList>();
const Onboarding = createNativeStackNavigator<OnboardingStackParamList>();
const Tabs = createBottomTabNavigator<MainTabParamList>();

// Bottom sheets over the current screen (Checkout, PairDevice).
const sheetOptions = {
  presentation: 'transparentModal' as const,
  animation: 'fade' as const,
  contentStyle: { backgroundColor: 'transparent' },
};

function useStackOptions() {
  const { colors } = useTheme();
  return {
    headerShown: false,
    contentStyle: { backgroundColor: colors.background },
  };
}

function OnboardingNavigator() {
  const stackOptions = useStackOptions();
  return (
    <Onboarding.Navigator screenOptions={stackOptions}>
      <Onboarding.Screen name="Welcome" component={WelcomeScreen} />
      <Onboarding.Screen name="AboutYou" component={AboutYouScreen} />
      <Onboarding.Screen name="ConnectDevice" component={ConnectDeviceScreen} />
      <Onboarding.Screen
        name="PairDevice"
        component={PairDeviceScreen}
        options={sheetOptions}
      />
      <Onboarding.Screen name="FaceScan" component={FaceScanScreen} />
      <Onboarding.Screen name="Questionnaire" component={QuestionnaireScreen} />
      <Onboarding.Screen name="BuildTwin" component={BuildTwinScreen} />
      <Onboarding.Screen name="Reveal" component={RevealScreen} />
    </Onboarding.Navigator>
  );
}

const renderTabBar = (props: BottomTabBarProps) => <TabBar {...props} />;

function MainTabs() {
  const { colors } = useTheme();
  return (
    <Tabs.Navigator
      tabBar={renderTabBar}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: colors.background },
      }}
    >
      <Tabs.Screen name="Today" component={TodayScreen} />
      <Tabs.Screen name="BioTwin" component={BioTwinScreen} />
      <Tabs.Screen name="Menu" component={MenuScreen} />
    </Tabs.Navigator>
  );
}

export function RootNavigator() {
  const { hasOnboarded, ready } = useAppState();
  const { colors, isNight } = useTheme();
  const stackOptions = useStackOptions();
  const navTheme = useMemo(() => {
    const base = isNight ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        background: colors.background,
        card: colors.background,
        primary: colors.accent,
        text: colors.ink,
        border: colors.border,
      },
    };
  }, [colors, isNight]);
  // A blank frame for the moment the stored session is read.
  if (!ready) {
    return (
      <View style={[layout.flex, { backgroundColor: colors.background }]} />
    );
  }
  return (
    <NavigationContainer theme={navTheme}>
      <Root.Navigator screenOptions={stackOptions}>
        {hasOnboarded ? (
          <>
            <Root.Screen name="Main" component={MainTabs} />
            <Root.Screen name="Chat" component={ChatScreen} />
            <Root.Screen
              name="Voice"
              component={VoiceScreen}
              options={{ presentation: 'fullScreenModal', animation: 'fade' }}
            />
            <Root.Screen
              name="Checkout"
              component={CheckoutScreen}
              options={sheetOptions}
            />
            <Root.Screen
              name="PairDevice"
              component={PairDeviceScreen}
              options={sheetOptions}
            />
            <Root.Screen name="Document" component={DocumentScreen} />
          </>
        ) : (
          <Root.Screen name="Onboarding" component={OnboardingNavigator} />
        )}
      </Root.Navigator>
    </NavigationContainer>
  );
}
