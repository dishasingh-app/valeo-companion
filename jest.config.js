module.exports = {
  preset: '@react-native/jest-preset',
  // React Navigation and react-native-screens ship untranspiled ESM.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context)/)',
  ],
};
