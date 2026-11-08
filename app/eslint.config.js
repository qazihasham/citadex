import js from '@eslint/js'
import globals from 'globals'
import betterTailwindcss from 'eslint-plugin-better-tailwindcss'
import reactHooks from 'eslint-plugin-react-hooks'
import tseslint from 'typescript-eslint'

export default tseslint.config(
  { ignores: ['out/**', 'node_modules/**'] },
  js.configs.recommended,
  tseslint.configs.recommended,
  {
    files: ['*.js', '*.ts', 'src/main/**/*.ts', 'src/preload/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/renderer/**/*.{ts,tsx}'],
    languageOptions: { globals: globals.browser },
    plugins: {
      'react-hooks': reactHooks,
      'better-tailwindcss': betterTailwindcss,
    },
    rules: {
      ...reactHooks.configs.recommended.rules,
      'better-tailwindcss/no-restricted-classes': [
        'error',
        { restrict: [{ pattern: '\\[.+\\]', message: 'Use a design token instead of an arbitrary Tailwind value.' }] },
      ],
    },
  },
)
