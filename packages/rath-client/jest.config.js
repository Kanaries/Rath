/** @type {import('ts-jest').JestConfigWithTsJest} */
module.exports = {
  preset: 'ts-jest',
  testEnvironment: 'node',
  transform: {
    '^.+\\.tsx?$': 'ts-jest',
  },
  moduleNameMapper: {
    '^runtime-env$': '<rootDir>/test-stubs/runtime-env.ts',
    // the build of visual-insights is swapped: build/esm is in CommonJS format, while build/cjs is not.
    '^visual-insights$': '<rootDir>/node_modules/visual-insights/build/esm/index.js',
    '^utils/(.*)$': '<rootDir>/src/utils/$1',
  },
};
