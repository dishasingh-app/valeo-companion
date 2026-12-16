/**
 * @format
 */

import { AppRegistry } from 'react-native';
import App from './App';
import { name as appName } from './app.json';

if (__DEV__) {
  // Desktop debugger; never bundled into release builds' runtime path.
  require('./src/dev/ReactotronConfig');
}

AppRegistry.registerComponent(appName, () => App);
