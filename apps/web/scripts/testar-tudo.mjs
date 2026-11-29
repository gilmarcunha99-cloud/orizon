// Roda todos os scripts scripts/testar-*.mjs em sequência e resume no fim (mesmo desenho do Vinco).
//
// Cada teste é um script Node puro que importa os .ts de regra direto (type stripping do Node,
// 22.18 ou superior) e sai com código 1 quando algo falha. Sem framework de propósito: a regra
// que precisa de teste vive em *Regras.ts ou lib/*.ts sem React, recebendo banco e Auth como parâmetro.
//
// Uso (em apps/web): npm test
import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const dir = path.dirname(fileURLToPath(import.meta.url));

const scripts = fs
  .readdirSync(dir)
  .filter((f) => f.startsWith("testar-") && f.endsWith(".mjs") && f !== "testar-tudo.mjs")
  .sort();

const falharam = [];
for (const s of scripts) {
  const r = spawnSync(process.execPath, ["--disable-warning=MODULE_TYPELESS_PACKAGE_JSON", path.join(dir, s)], { encoding: "utf8" });
  const ok = r.status === 0;
  if (!ok) falharam.push(s);
  console.log(`${ok ? "OK    " : "FALHOU"}  ${s}`);
  if (!ok) {
    const saida = `${r.stdout ?? ""}${r.stderr ?? ""}`.trim().split("\n");
    for (const linha of saida.slice(-12)) console.log(`          ${linha}`);
  }
}

console.log(`\n${scripts.length - falharam.length}/${scripts.length} scripts passaram`);
if (falharam.length) console.log(`falharam: ${falharam.join(", ")}`);
process.exit(falharam.length ? 1 : 0);
