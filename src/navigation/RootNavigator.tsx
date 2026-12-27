import React from 'react';
import { View } from 'react-native';
import { DarkTheme, NavigationContainer } from '@react-navigation/native';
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
import { colors } from '../theme';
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

const navTheme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    background: colors.background,
    card: colors.background,
    primary: colors.teal,
    text: colors.ink,
    border: colors.border,
  },
};

// Bottom sheets over the current screen (Checkout, PairDevice).
const sheetOptions = {
  presentation: 'transparentModal' as const,
  animation: 'slide_from_bottom' as const,
};

const stackOptions = {
  headerShown: false,
  contentStyle: { backgroundColor: colors.background },
};

function OnboardingNavigator() {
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
  // A blank frame for the moment the stored session is read.
  if (!ready) return <View style={bootStyle} />;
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

const bootStyle = { flex: 1, backgroundColor: colors.background };
