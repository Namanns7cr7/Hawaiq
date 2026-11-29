/* Type-aware lint config. CommonJS so tsconfigRootDir can be absolute (__dirname). */
module.exports = {
  "root": true,
  "extends": ["next/core-web-vitals"],
  "ignorePatterns": [".next/", "node_modules/", "playwright-report/", "test-results/", "*.config.*"],
  "overrides": [
    {
      "files": ["**/*.ts", "**/*.tsx"],
      "parser": "@typescript-eslint/parser",
      "parserOptions": {
        "project": "./tsconfig.json",
        "tsconfigRootDir": __dirname
      },
      "plugins": ["@typescript-eslint", "sonarjs"],
      "extends": [
        "plugin:@typescript-eslint/recommended-type-checked",
        "plugin:@typescript-eslint/stylistic-type-checked",
        "plugin:sonarjs/recommended-legacy"
      ],
      "rules": {
        "@typescript-eslint/no-floating-promises": "error",
        "@typescript-eslint/no-misused-promises": "error",
        "@typescript-eslint/no-unsafe-assignment": "error",
        "@typescript-eslint/no-unsafe-member-access": "error",
        "@typescript-eslint/no-unsafe-return": "error",
        "@typescript-eslint/no-unsafe-argument": "error",
        "@typescript-eslint/no-unsafe-call": "error",
        "@typescript-eslint/no-explicit-any": "error",
        "@typescript-eslint/no-unnecessary-type-assertion": "error",
        "@typescript-eslint/consistent-type-assertions": ["error", { "assertionStyle": "as", "objectLiteralTypeAssertions": "never" }],
        "@typescript-eslint/switch-exhaustiveness-check": "error",
        "@typescript-eslint/prefer-nullish-coalescing": ["error", { "ignorePrimitives": { "string": true } }],
        "@typescript-eslint/no-unused-vars": ["error", { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }],
        "@typescript-eslint/consistent-type-imports": ["error", { "fixStyle": "inline-type-imports" }],
        "sonarjs/cognitive-complexity": ["error", 15],
        "sonarjs/no-duplicate-string": ["warn", { "threshold": 4 }],
        "complexity": ["warn", 15],
        "max-lines-per-function": ["warn", { "max": 120, "skipBlankLines": true, "skipComments": true }]
      }
    },
    {
      "files": ["**/*.test.ts", "e2e/**/*.ts"],
      "rules": {
        "sonarjs/no-duplicate-string": "off",
        "max-lines-per-function": "off"
      }
    }
  ]
};

