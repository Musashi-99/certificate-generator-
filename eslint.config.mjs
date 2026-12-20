import next from "eslint-config-next/core-web-vitals";
import ts from "eslint-config-next/typescript";

const config = [
  ...next,
  ...ts,
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "next-env.d.ts",
      "test-results/**",
      "playwright-report/**",
      ".storage*/**",
      ".e2e/**",
      "template/**",
    ],
  },
  // Full page loads after sign-in and sign-out are deliberate: they drop all client state.
  { rules: { "@next/next/no-location-assign-relative-destination": "off" } },
  { rules: { "@typescript-eslint/no-unused-vars": ["error", { varsIgnorePattern: "^_", argsIgnorePattern: "^_" }] } },
];

export default config;
