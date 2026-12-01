import nx from '@nx/eslint-plugin';
import { defineConfig } from 'eslint/config';

import zukhruf from '@zukhruf/eslint';
import modernNode from '@zukhruf/eslint/modern-node';
import { manifest } from '@zukhruf/eslint/nx';

// Modern Node is for code that runs on Node. A browser bundle stays out. Each
// project has its own eslint.config.mjs that spreads the default export, so a
// Node project spreads this block too.
export const modernNodeRecommended = defineConfig({
  plugins: { 'modern-node': modernNode },
  extends: ['modern-node/recommended'],
});

export default [
  ...nx.configs['flat/base'],
  ...nx.configs['flat/typescript'],
  ...nx.configs['flat/javascript'],
  {
    // Flat config never reads .gitignore, so build output is listed here.
    ignores: [
      '**/.nx',
      '**/coverage',
      '**/dist',
      '**/node_modules',
      '**/out-tsc',
      '**/*.tsbuildinfo',
      '**/vite.config.*.timestamp*',
      '**/vitest.config.*.timestamp*',
      '**/.sdk-it',
      // Snowball's JavaScript stemmers, kept byte for byte (sha256 in
      // packages/mteb/vendor/snowball/SHA256SUMS).
      'packages/mteb/vendor/',
    ],
  },
  {
    files: ['**/*.{js,jsx,ts,tsx}'],
    rules: {
      '@nx/enforce-module-boundaries': [
        'error',
        {
          enforceBuildableLibDependency: true,
          depConstraints: [{ sourceTag: '*', onlyDependOnLibsWithTags: ['*'] }],
        },
      ],
    },
  },
  ...zukhruf.configs['base'],
  ...zukhruf.configs['tests'],
  ...zukhruf.configs['diagnostics'],
  ...zukhruf.configs['env'],
  ...zukhruf.configs['nx-project-json'],
  ...zukhruf.configs['github-actions'],
  ...manifest.configs.recommended,
  // The files that this config lints itself, and the config files of each
  // project: all of them run on Node.
  // A recipe is a folder of command line programs and promptfoo files, and
  // its startup env schema is startup.ts beside them.
  {
    files: ['recipes/**'],
    settings: { env: { startupFile: 'startup.ts' } },
  },
  ...defineConfig({
    files: ['*.config.{ts,mjs}', '.husky/*.ts', 'tools/*.mjs'],
    extends: [modernNodeRecommended],
  }),
];
