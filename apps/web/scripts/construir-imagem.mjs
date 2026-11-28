#!/usr/bin/env node
/**
 * Constrói a imagem Docker do site com a configuração pública do ambiente.
 *
 * Só as variáveis NEXT_PUBLIC_* entram no build (elas vão para o bundle de qualquer jeito). Segredos de
 * servidor nunca são passados aqui: mesmo que o arquivo indicado tenha outras variáveis, elas são ignoradas.
 * Os segredos entram só na execução, pelo host (docker run --env-file, ou as variáveis do painel).
 *
 * Uso (dentro de apps/web, numa máquina com Docker):
 *   npm run imagem -- homolog --env-file caminho/para/publico.env
 * Sem --env-file, usa as NEXT_PUBLIC_* já definidas no ambiente do terminal.
 */
import { existsSync, readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";

const OBRIGATORIAS = [
  "NEXT_PUBLIC_APP_URL",
  "NEXT_PUBLIC_FIREBASE_API_KEY",
  "NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN",
  "NEXT_PUBLIC_FIREBASE_PROJECT_ID",
  "NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET",
  "NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID",
  "NEXT_PUBLIC_FIREBASE_APP_ID",
];

const args = process.argv.slice(2);
const i = args.indexOf("--env-file");
const arquivo = i >= 0 ? args[i + 1] : null;
const ambiente = args.find((a, k) => !a.startsWith("--") && (i < 0 || k !== i + 1));
if (ambiente !== "homolog" && ambiente !== "prod") {
  console.error("Uso: npm run imagem -- homolog|prod [--env-file caminho]");
  process.exit(1);
}

/** Variáveis públicas: do arquivo (só as NEXT_PUBLIC_*) e, na falta, do ambiente do terminal. */
const publicas = {};
if (arquivo) {
  if (!existsSync(arquivo)) {
    console.error(`Arquivo não encontrado: ${arquivo}`);
    process.exit(1);
  }
  for (const linha of readFileSync(arquivo, "utf8").split(/\r?\n/)) {
    const m = linha.match(/^\s*(NEXT_PUBLIC_[A-Z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m) publicas[m[1]] = m[2].replace(/^["']|["']$/g, "");
  }
}
for (const nome of OBRIGATORIAS) publicas[nome] ||= process.env[nome] ?? "";
publicas.NEXT_PUBLIC_APP_ENV = ambiente;

const faltando = OBRIGATORIAS.filter((n) => !publicas[n]);
if (faltando.length) {
  console.error(`Faltam variáveis públicas: ${faltando.join(", ")}`);
  process.exit(1);
}
// Trava contra build do ambiente errado: o projeto precisa ser o do alias em .firebaserc.
const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const esperado = JSON.parse(readFileSync(path.join(raiz, ".firebaserc"), "utf8")).projects[ambiente];
if (publicas.NEXT_PUBLIC_FIREBASE_PROJECT_ID !== esperado) {
  console.error(`NEXT_PUBLIC_FIREBASE_PROJECT_ID é ${publicas.NEXT_PUBLIC_FIREBASE_PROJECT_ID}, mas ${ambiente} aponta para ${esperado}. Nada foi construído.`);
  process.exit(1);
}

const tag = `orizon-web:${ambiente}`;
const comando = ["build", "-f", "apps/web/Dockerfile", "-t", tag];
for (const [nome, valor] of Object.entries(publicas)) comando.push("--build-arg", `${nome}=${valor}`);
comando.push(".");

console.log(`Construindo ${tag} (projeto ${esperado}, ${publicas.NEXT_PUBLIC_APP_URL})...`);
const r = spawnSync("docker", comando, { cwd: raiz, stdio: "inherit" });
if (r.error) {
  console.error(r.error.code === "ENOENT" ? "Docker não encontrado nesta máquina. Rode este comando onde o Docker está instalado." : r.error.message);
  process.exit(1);
}
if (r.status !== 0) process.exit(r.status ?? 1);

console.log(`\nImagem pronta: ${tag}`);
console.log("Para subir (os segredos de servidor ficam num arquivo só do host, nunca no repositório):");
console.log(`  docker run -d --name orizon-${ambiente} --restart unless-stopped -p 3000:3000 --env-file <segredos do host> ${tag}`);
console.log("Conferir: GET /api/saude?completo=1 deve responder ok com firebase ok.");
