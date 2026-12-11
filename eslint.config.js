import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
  { ignores: ['dist', 'node_modules', '.claude'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    files: ['**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: { 'react-hooks': reactHooks },
    rules: {
      'react-hooks/rules-of-hooks': 'error',
      'react-hooks/exhaustive-deps': 'warn',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_' }],
    },
  },
  { files: ['scripts/**/*.mjs', '*.config.{js,ts}'], languageOptions: { globals: globals.node } },
  {
    // core/ is pure logic: no DOM-bound layers, no audio, no React.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            { group: ['**/audio', '**/audio/**'], message: 'core/ must not import audio/.' },
            { group: ['**/notation', '**/notation/**'], message: 'core/ must not import notation/.' },
            { group: ['react', 'react-dom', 'react/*'], message: 'core/ must not import React.' },
            { group: ['tone', 'vexflow', 'vexflow/*', 'opensheetmusicdisplay'], message: 'core/ must stay library-free.' },
          ],
        },
      ],
    },
  },
);
