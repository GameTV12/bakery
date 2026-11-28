import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Time check: app code gets "now" from src/lib/clock.ts and nowhere else.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/lib/clock.ts"],
    rules: {
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.object.name='Date'][callee.property.name='now']",
          message: "Do not read the system time. Use now() from @/lib/clock.",
        },
        {
          selector: "NewExpression[callee.name='Date'][arguments.length=0]",
          message: "Do not read the system time. Use now() from @/lib/clock.",
        },
        {
          selector: "CallExpression[callee.name='Date']",
          message: "Do not read the system time. Use now() from @/lib/clock.",
        },
        {
          selector: "MemberExpression[object.name='Temporal'][property.name='Now']",
          message: "Do not read the system time. Use now() from @/lib/clock.",
        },
      ],
    },
  },
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "drizzle/**",
    "playwright-report/**",
    "test-results/**",
  ]),
]);

export default eslintConfig;
