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
    files: ['*.js', '*.ts', 'scripts/**/*.mjs', 'src/main/**/*.ts', 'src/preload/**/*.ts'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['src/main/**/*.ts', 'src/preload/**/*.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        {
          selector: "VariableDeclarator[id.name='require']",
          message: "Don't declare a variable named 'require': electron-vite injects its own 'const require' shim into the bundle and the two clash. Use e.g. 'requireModule'.",
        },
      ],
    },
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
