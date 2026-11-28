import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

// ESLint 9 com config flat nativa (tarefa 2.6 da migração, mesmo desenho do Vinco).
export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "node_modules/**", "out/**", "build/**", "next-env.d.ts", "coverage/**"]),
  {
    rules: {
      // Regras experimentais do plugin React 19 geram falsos positivos em carregamentos disparados por
      // effects e em callbacks que só leem refs no clique. As mesmas três que o Vinco desliga, e só elas.
      "react-hooks/set-state-in-effect": "off",
      "react-hooks/refs": "off",
      "react-hooks/static-components": "off",
    },
  },
]);
