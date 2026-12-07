import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  ...[
    ['packages/core/src/**', ['node:*', '@solana/*', '@matchday/**', '**/packages/chain/**', '**/packages/fpl/**', '**/chain/src/**', '**/fpl/src/**', '**/apps/**']],
    ['packages/chain/src/**', ['pg', 'pg/**', '@matchday/fpl/**', '**/apps/**', '**/keeper/**']],
    ['packages/fpl/src/**', ['@matchday/chain/**', '**/apps/**']],
    ['apps/web/src/**', ['pg', 'node:fs', 'node:fs/**', '**/apps/api/**', '**/api/src/**', '**/keeper/**']],
  ].map(([files, patterns]) => ({files:[files],  rules:{'no-restricted-imports':['error',{patterns}]}})),
  { files: ['packages/core/src/**'], rules: {
    'no-restricted-syntax': ['error', {selector: "MemberExpression[object.name='process'][property.name='env']", message: 'Pass configuration into core explicitly.'}],
  }},
  { files: ['apps/web/src/features/wallet/**','packages/chain/src/pm-amm-helpers.ts'], rules: {
    '@typescript-eslint/no-explicit-any': 'off', 'react-hooks/immutability': 'off', 'react-hooks/refs': 'off',
  }},
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    "**/.next/**", ".local/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // vendored third-party files (see provenance headers)
  ]),
  {
    // React Compiler heuristics that flag the standard "fetch/poll in an effect" and "Date.now() in render
    // for countdowns" patterns used by this client-only, wallet-driven app.
    rules: {
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/purity": "off",
      "react-hooks/refs": "off",
    },
  },
]);

export default eslintConfig;
