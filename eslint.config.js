import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'

export default [
  { ignores: ['dist', '.next'] },
  {
    files: ['**/*.{js,jsx}'],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
      parserOptions: {
        ecmaVersion: 'latest',
        ecmaFeatures: { jsx: true },
        sourceType: 'module',
      },
    },
    plugins: {
      'react-hooks': reactHooks,
    },
    rules: {
      ...js.configs.recommended.rules,
      ...reactHooks.configs.recommended.rules,
      'no-unused-vars': ['error', { varsIgnorePattern: '^[A-Z_]' }],
    },
  },
  {
    files: [
      'src/views/**/*.{js,jsx}',
      'src/components/**/*.{js,jsx}',
      'src/hooks/**/*.{js,jsx}',
      'src/services/**/*.{js,jsx}',
      'src/context/**/*.{js,jsx}',
      'src/app/**/page.{js,jsx}',
      'src/app/**/layout.{js,jsx}',
      'src/app/providers.{js,jsx}',
    ],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@/lib/prisma',
              message: 'Client-side code must call /api endpoints via src/services; do not import Prisma directly.',
            },
            {
              name: '@prisma/client',
              message: 'Prisma client is server-only. Use Next.js API routes instead.',
            },
          ],
          patterns: [
            {
              group: ['**/lib/prisma', '@/lib/prisma*'],
              message: 'Database access is server-only. Keep it inside src/app/api or server libraries.',
            },
          ],
        },
      ],
    },
  },
]