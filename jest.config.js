module.exports = {
  preset: '@react-native/jest-preset',
  setupFilesAfterEnv: ['<rootDir>/jest.setup.js'],
  // React Navigation and friends ship ES modules; transform them for Jest.
  transformIgnorePatterns: [
    'node_modules/(?!((jest-)?react-native|@react-native(-community)?|@react-navigation|react-native-screens|react-native-safe-area-context|react-native-svg|react-native-video|react-native-webview)/)',
  ],
  moduleNameMapper: {
    '^react-native-webview$': '<rootDir>/__mocks__/react-native-webview.js',
    '^react-native-video$': '<rootDir>/__mocks__/react-native-video.js',
    '^react-native-blob-util$': '<rootDir>/__mocks__/react-native-blob-util.js',
    '^react-native-image-picker$': '<rootDir>/__mocks__/react-native-image-picker.js',
    '^@react-native-documents/picker$': '<rootDir>/__mocks__/react-native-documents-picker.js',
  },
};
