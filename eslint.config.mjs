import js from '@eslint/js';
import tseslint from 'typescript-eslint';
export default tseslint.config(
    { ignores: ['node_modules/**', '.expo/**', 'dist/**', 'android/**', 'ios/**', 'test-results/**', 'playwright-report/**'] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['**/*.{js,cjs,mjs,ts,tsx}'],
        languageOptions: { globals: { Request: 'readonly', Response: 'readonly', AbortSignal: 'readonly', process: 'readonly', module: 'readonly', exports: 'readonly', global: 'readonly', setImmediate: 'readonly', __filename: 'readonly', require: 'readonly', __dirname: 'readonly', globalThis: 'readonly', fetch: 'readonly', window: 'readonly', document: 'readonly', setTimeout: 'readonly', clearTimeout: 'readonly', console: 'readonly', Buffer: 'readonly', URL: 'readonly' } },
        rules: {
            '@typescript-eslint/no-explicit-any': 'off',
            '@typescript-eslint/no-require-imports': 'off',
            '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
        },
    },
);
