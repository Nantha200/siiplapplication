module.exports = {
  __esModule: true,
  default: {
    fs: {
      dirs: {
        DocumentDir: '/tmp',
        CacheDir: '/tmp',
      },
      exists: async () => false,
      readFile: async () => '',
      writeFile: async () => {},
      unlink: async () => {},
    },
    config: () => ({
      fetch: async () => {
        throw new Error('File downloads are unavailable in Jest.');
      },
    }),
  },
};

