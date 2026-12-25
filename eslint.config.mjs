import nextVitals from "eslint-config-next/core-web-vitals";
import reactHooks from "eslint-plugin-react-hooks";

export default [
  ...nextVitals,
  {
    // The React Compiler rules in eslint-config-next 16 flag this codebase's
    // established data-fetching / ref patterns (effects that fetch then set
    // state, refs read during render, Date.now() in handlers). They are kept
    // visible as warnings until those components are refactored one by one.
    plugins: {
      "react-hooks": reactHooks,
    },
    rules: {
      "react-hooks/set-state-in-effect": "warn",
      "react-hooks/refs": "warn",
      "react-hooks/purity": "warn",
      "react-hooks/immutability": "warn",
    },
  },
  {
    ignores: [
      ".next/**",
      "node_modules/**",
      "out/**",
      ".vercel/**",
      // Separate package with its own toolchain.
      "edge/support/**",
      // Deno edge function (TypeScript syntax in a .js file), deployed separately.
      "supabase/**",
    ],
  },
];
