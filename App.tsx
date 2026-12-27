/**
 * Valeo Companion — app entry.
 *
 * @format
 */

import React from 'react';
import { StatusBar } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStateProvider } from './src/state/AppState';
import { RootNavigator } from './src/navigation/RootNavigator';
import { ThemeProvider, useTheme } from './src/theme';

function ThemedStatusBar() {
  const { isNight } = useTheme();
  return <StatusBar barStyle={isNight ? 'light-content' : 'dark-content'} />;
}

function App() {
  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ThemedStatusBar />
        <AppStateProvider>
          <RootNavigator />
        </AppStateProvider>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

export default App;
