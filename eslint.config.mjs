import eslint from '@eslint/js'
import tseslint from 'typescript-eslint'

const NO_SHELL_IMPORTS = {
  paths: [
    {
      name: 'node:child_process',
      importNames: ['exec', 'execSync', 'spawnSync'],
      message: 'Never invoke a shell or synchronous subprocess; use execFile or shell-free spawn.'
    },
    {
      name: 'child_process',
      message: 'Use node:child_process with execFile or shell-free spawn.'
    }
  ]
}

const NO_SHELL_OR_LSP_PROBE_SYNTAX = [
  {
    selector: "Property[key.name='shell'][value.value=true]",
    message: 'Do not spawn child processes with shell: true; use execFile or shell-free spawn.'
  },
  {
    selector: "CallExpression[callee.property.name='get'][callee.object.name='ctx'][arguments.0.value='lsp']",
    message: 'LSP is self-provisioned; do not probe ctx.get("lsp").'
  },
  {
    selector: "CallExpression[callee.property.name='get'][callee.object.property.name='ctx'][arguments.0.value='lsp']",
    message: 'LSP is self-provisioned; do not probe this.ctx.get("lsp").'
  }
]

const NO_LOCAL_REDACTION_SYNTAX = [
  {
    selector: 'FunctionDeclaration[id.name=/^(redact|isSensitiveKey)/i]',
    message: 'Reuse canonical redaction helpers from market-contracts/src/redaction.ts instead of reimplementing local redaction.'
  },
  {
    selector: 'VariableDeclarator[id.name=/^(REDACTED(_VALUE|_PATH)?|SENSITIVE_KEY|redact(Url|FilePaths|ErrorMessage|Text|Paths|Param|Secret|Value|Line)|isSensitiveKey)$/]',
    message: 'Reuse canonical redaction constants/helpers from market-contracts/src/redaction.ts instead of reimplementing local redaction.'
  }
]

const NO_RAW_GET_SECTION_ORDER_SYNTAX = [
  {
    selector: "CallExpression[callee.property.name='getSectionOrder']",
    message: 'Use sectionOrderAfter() from runtime/host/mcp-health-section.ts instead of calling prompt.getSectionOrder() unguarded.'
  }
]

export default tseslint.config(
  {
    // The e2e host harness is a plain Node script like scripts/*.mjs; the typed
    // rules need a TypeScript program that a .mjs file does not have.
    ignores: ['lib/**', 'client/**', 'node_modules/**', 'e2e/host.mjs']
  },
  eslint.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    files: ['index.ts', 'packages/**/*.ts', 'packages/**/*.tsx', 'e2e/**/*.ts', 'playwright.config.ts'],
    languageOptions: {
      parserOptions: {
        // Type-aware rules need to know which program a file belongs to. The
        // three projects are distinguished by where the file lives: server code,
        // client code, and the Playwright suite that drives both.
        project: ['./tsconfig.json', './tsconfig.client.json', './tsconfig.e2e.json'],
        tsconfigRootDir: import.meta.dirname
      }
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', caughtErrorsIgnorePattern: '^_' }],
      // An async implementation of a declared async seam returns its value
      // directly — a port, a provider or a mock. Demanding an `await` inside it
      // would only add a round trip, so every site this rule reports is the
      // shape it was written to have.
      '@typescript-eslint/require-await': 'off'
    }
  },
  {
    // dependency-cruiser cannot see Node builtin edges, so the boundaries that
    // depend on them are enforced here: the domain records and the browser-safe
    // contracts stay data only, and the client bundle never reaches a Node API.
    files: ['packages/market-contracts/src/**/*.ts', 'packages/market-ui/src/ui/DetailModal.tsx', 'packages/market-ui/src/index.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:**'],
              message: 'Node APIs belong in src/runtime/ or src/application/; this layer stays portable.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['packages/market-ui/src/**/*.ts', 'packages/market-ui/src/**/*.tsx'],
    ignores: ['packages/market-ui/src/ui/DetailModal.tsx', 'packages/market-ui/src/index.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['node:**'],
              message: 'Node APIs belong in src/runtime/ or src/application/; this layer stays portable.'
            }
          ],
          paths: [
            {
              name: '@deepseek-ai/dsh-client-ui-primitives',
              importNames: ['Modal'],
              message: 'Use DetailModal or FormDialog from ui/DetailModal.tsx instead of importing raw Modal.'
            }
          ]
        }
      ]
    }
  },
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
    ignores: ['packages/market-contracts/src/**', 'packages/market-ui/src/**', 'packages/market-catalog/src/scanning/**'],
    rules: {
      'no-restricted-imports': ['error', NO_SHELL_IMPORTS]
    }
  },
  {
    files: ['packages/market-catalog/src/scanning/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: '@deepseek-ai/cordis',
              message: 'Catalog scanning resolvers must stay independent of the Cordis runtime.'
            },
            ...NO_SHELL_IMPORTS.paths
          ]
        }
      ]
    }
  },
  {
    files: ['packages/market-contracts/src/**/*.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...NO_SHELL_OR_LSP_PROBE_SYNTAX, ...NO_RAW_GET_SECTION_ORDER_SYNTAX]
    }
  },
  {
    files: ['packages/market-runtime/src/runtime/host/mcp-health-section.ts', 'packages/market-runtime/src/runtime/agents/role-composition.ts'],
    rules: {
      'no-restricted-syntax': ['error', ...NO_SHELL_OR_LSP_PROBE_SYNTAX, ...NO_LOCAL_REDACTION_SYNTAX]
    }
  },
  {
    files: ['packages/*/src/**/*.ts', 'packages/*/src/**/*.tsx'],
    ignores: [
      'packages/market-contracts/src/**',
      'packages/market-runtime/src/runtime/host/mcp-health-section.ts',
      'packages/market-runtime/src/runtime/agents/role-composition.ts',
      'packages/market-bundle/src/index.ts'
    ],
    rules: {
      'no-restricted-syntax': ['error', ...NO_SHELL_OR_LSP_PROBE_SYNTAX, ...NO_LOCAL_REDACTION_SYNTAX, ...NO_RAW_GET_SECTION_ORDER_SYNTAX]
    }
  },
  {
    files: ['index.ts', 'packages/market-bundle/src/index.ts'],
    rules: {
      'no-restricted-syntax': [
        'error',
        ...NO_SHELL_OR_LSP_PROBE_SYNTAX,
        ...NO_LOCAL_REDACTION_SYNTAX,
        ...NO_RAW_GET_SECTION_ORDER_SYNTAX,
        {
          selector: 'ExportDefaultDeclaration',
          message: 'Host plugin entry must use named exports (name, inject, Config, apply), not default export.'
        }
      ]
    }
  }
)
