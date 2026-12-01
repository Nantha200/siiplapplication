module.exports = {
  preset: '@react-native/jest-preset',
  // React Navigation and friends ship ES modules; transform them for Jest.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg)/)',
  ],
};
