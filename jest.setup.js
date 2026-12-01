/* global jest */
jest.mock('@react-native-clipboard/clipboard', () => ({
  __esModule: true,
  default: {
    setString: jest.fn(),
    getString: jest.fn(() => Promise.resolve('')),
    hasString: jest.fn(() => Promise.resolve(true)),
    hasURL: jest.fn(() => Promise.resolve(false)),
    hasNumber: jest.fn(() => Promise.resolve(false)),
    hasWebURL: jest.fn(() => Promise.resolve(false)),
    addListener: jest.fn(),
    removeListeners: jest.fn(),
  },
}));
