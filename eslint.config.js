import js from '@eslint/js';
import tseslint from 'typescript-eslint';

const browserGlobals = ['window', 'document', 'navigator', 'localStorage', 'screen', 'performance', 'requestAnimationFrame'];

export default tseslint.config(
  { ignores: ['dist', 'node_modules', 'android', 'test-results', 'playwright-report'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    // Game logic must stay deterministic and free of rendering / DOM code.
    files: ['src/core/**/*.ts', 'src/world/**/*.ts', 'src/adapt/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        { patterns: ['three', 'three/*', '**/render/*', '**/ui/*', '**/input/*', '**/storage/*', '**/audio/*'] },
      ],
      'no-restricted-globals': ['error', ...browserGlobals],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded hash in core/rng.ts.' },
        { object: 'Date', property: 'now', message: 'Game logic must not read the clock.' },
      ],
    },
  },
);
