/* eslint-disable */
import { readFileSync } from 'fs';
import { dirname, join } from 'path';
import { fileURLToPath } from 'url';

const __dirname = dirname(fileURLToPath(import.meta.url));

const swcJestConfig = JSON.parse(
  readFileSync(join(__dirname, '.spec.swcrc'), 'utf-8'),
);

// Prevent SWC from doing a secondary .swcrc file-system look-up so it only
// uses the config we pass in explicitly.
swcJestConfig.swcrc = false;

export default {
  displayName: 'api-integration',
  testEnvironment: 'node',
  transform: {
    '^.+\\.[tj]s$': ['@swc/jest', swcJestConfig],
  },
  moduleFileExtensions: ['ts', 'js', 'mts', 'mjs', 'html'],
  // Match only integration spec files so this config doesn't collide with
  // the vitest-based unit tests in libs/auth.
  testMatch: ['**/*.integration.spec.ts'],
  moduleNameMapper: {
    // Strip the .js extension that nodenext-style relative imports use.
    // Jest's CJS resolver looks for literal file names, so ./foo.js won't
    // find foo.ts — this mapper drops the extension and lets Jest discover
    // the TypeScript source file.
    '^(\\.{1,2}/.*)\\.js$': '$1',

    // Resolve the shared library aliases to their TypeScript source so the
    // SWC transform applies to them too (no need to pre-build libs).
    '^@secure/data$': '<rootDir>/../../libs/data/src/index.ts',
    '^@secure/auth$': '<rootDir>/../../libs/auth/src/index.ts',
  },
  coverageDirectory: 'test-output/jest/coverage',
};
