module.exports = {
  rootDir: '.',
  testEnvironment: 'node',
  testMatch: ['**/*.spec.ts', '**/*.e2e-spec.ts'],
  transform: {
    '^.+\\.ts$': [
      'ts-jest',
      {
        tsconfig: '<rootDir>/tsconfig.base.json'
      }
    ]
  },
  moduleNameMapper: {
    '^@ivs/shared-types$': '<rootDir>/packages/shared-types/src',
    '^@ivs/common$': '<rootDir>/packages/common/src',
    '^@ivs/audit-core$': '<rootDir>/packages/audit-core/src',
    '^@ivs/auth-core$': '<rootDir>/packages/auth-core/src',
    '^@ivs/qr-core$': '<rootDir>/packages/qr-core/src'
  },
  collectCoverageFrom: ['packages/**/*.ts', 'apps/**/*.ts', '!**/dist/**', '!**/*.d.ts']
};
