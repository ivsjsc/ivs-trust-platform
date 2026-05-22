module.exports = {
  root: true,
  parser: '@typescript-eslint/parser',
  parserOptions: {
    project: ['./tsconfig.base.json'],
    tsconfigRootDir: __dirname
  },
  plugins: ['@typescript-eslint'],
  extends: ['eslint:recommended', 'plugin:@typescript-eslint/recommended', 'prettier'],
  ignorePatterns: ['dist/', 'coverage/', 'node_modules/', '**/*.d.ts', 'jest.config.cjs'],
  rules: {
    '@typescript-eslint/no-explicit-any': 'off'
  }
};
