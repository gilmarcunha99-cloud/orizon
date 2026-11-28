// Trava as regras do Firestore (firestore.rules na raiz) contra o emulador.
//
// Precisa do emulador do Firestore rodando. Sem ele (FIRESTORE_EMULATOR_HOST vazio) o teste é pulado,
// para o `npm test` comum continuar rodando sem Java. Para rodar de verdade (em apps/web):
//   npm run test:regras
// que chama: firebase emulators:exec --only firestore "node scripts/testar-regras-firestore.mjs"
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

if (!process.env.FIRESTORE_EMULATOR_HOST) {
  console.log("emulador do Firestore ausente: regras não testadas aqui (rode npm run test:regras)");
  process.exit(0);
}

const { initializeTestEnvironment, assertFails, assertSucceeds } = await import("@firebase/rules-unit-testing");
const { doc, getDoc, setDoc, updateDoc, deleteDoc, serverTimestamp, collection, getDocs } = await import("firebase/firestore");

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../..");
const [host, porta] = process.env.FIRESTORE_EMULATOR_HOST.split(":");
const env = await initializeTestEnvironment({
  projectId: "orizon-teste-regras",
  firestore: { rules: readFileSync(path.join(raiz, "firestore.rules"), "utf8"), host, port: Number(porta) },
});

let casos = 0;
async function caso(nome, fn) {
  casos++;
  try {
    await fn();
  } catch (e) {
    console.error(`FALHOU: ${nome}\n  ${e.stack}`);
    await env.cleanup();
    process.exit(1);
  }
}

await env.withSecurityRulesDisabled(async (ctx) => {
  const db = ctx.firestore();
  await setDoc(doc(db, "usuarios/ana"), { nome: "ANA", email: "ana@x.com", perfil: "atleta", ativo: true, cpf: "52998224725", celular: "31998124410" });
  await setDoc(doc(db, "usuarios/bia"), { nome: "BIA", email: "bia@x.com", perfil: "atleta", ativo: true });
  await setDoc(doc(db, "usuarios/inativo"), { nome: "INA", email: "ina@x.com", perfil: "atleta", ativo: false });
  await setDoc(doc(db, "perfis/atleta"), { nome: "Atleta", permissoes: {} });
  await setDoc(doc(db, "subtipos/s1"), { perfil: "staff", nome: "Som" });
  await setDoc(doc(db, "termosVersao/termos_uso-1.0"), { tipo: "termos_uso", versao: "1.0" });
  await setDoc(doc(db, "empresas/e1"), { nome: "ACME" });
  await setDoc(doc(db, "unicos/cpf_52998224725"), { colecao: "usuarios", id: "ana" });
  await setDoc(doc(db, "logAuditoria/l1"), { acao: "x" });
  await setDoc(doc(db, "codigosAcesso/ana%40x.com"), { hmac: "h" });
  await setDoc(doc(db, "eventos/ev1"), { nome: "CORRIDA" });
});

const ana = env.authenticatedContext("ana").firestore();
const anonimo = env.unauthenticatedContext().firestore();

await caso("a pessoa lê o próprio cadastro e não o de outra", async () => {
  await assertSucceeds(getDoc(doc(ana, "usuarios/ana")));
  await assertFails(getDoc(doc(ana, "usuarios/bia")));
  await assertFails(getDoc(doc(anonimo, "usuarios/ana")));
});

await caso("corrige dados pessoais, mas não campos de controle", async () => {
  await assertSucceeds(updateDoc(doc(ana, "usuarios/ana"), { nome: "ANA SOUZA", fichaAtleta: { camiseta: "M" } }));
  for (const campo of ["perfil", "ativo", "email", "cpf", "subtipoId", "excluidoEm"]) {
    await assertFails(updateDoc(doc(ana, "usuarios/ana"), { [campo]: campo === "ativo" ? false : "admin" }));
  }
  await assertFails(updateDoc(doc(ana, "usuarios/bia"), { nome: "X" }));
});

await caso("inativo não altera nada; ninguém cria nem apaga usuário pelo app", async () => {
  const ina = env.authenticatedContext("inativo").firestore();
  await assertFails(updateDoc(doc(ina, "usuarios/inativo"), { nome: "X" }));
  await assertFails(setDoc(doc(env.authenticatedContext("novo").firestore(), "usuarios/novo"), { nome: "N", perfil: "visitante" }));
  await assertFails(deleteDoc(doc(ana, "usuarios/ana")));
});

await caso("consentimento: só o próprio, só termo que existe, só uma vez", async () => {
  await assertSucceeds(setDoc(doc(ana, "usuarios/ana/consentimentos/termos_uso-1.0"), { aceitoEm: serverTimestamp(), origem: "app" }));
  await assertFails(setDoc(doc(ana, "usuarios/ana/consentimentos/termos_uso-1.0"), { aceitoEm: serverTimestamp(), origem: "app" }));
  await assertFails(setDoc(doc(ana, "usuarios/ana/consentimentos/inventado-9.9"), { aceitoEm: serverTimestamp(), origem: "app" }));
  await assertFails(setDoc(doc(ana, "usuarios/bia/consentimentos/termos_uso-1.0"), { aceitoEm: serverTimestamp(), origem: "app" }));
  await assertFails(setDoc(doc(ana, "usuarios/ana/consentimentos/politica_privacidade-1.0"), { aceitoEm: serverTimestamp(), origem: "outro" }));
});

await caso("perfis e sub-tipos só para quem está logado; termos para todos; nada é gravável", async () => {
  await assertSucceeds(getDoc(doc(ana, "perfis/atleta")));
  await assertSucceeds(getDocs(collection(ana, "subtipos")));
  await assertFails(getDoc(doc(anonimo, "perfis/atleta")));
  await assertSucceeds(getDoc(doc(anonimo, "termosVersao/termos_uso-1.0")));
  await assertFails(setDoc(doc(ana, "perfis/atleta"), { nome: "X" }));
  await assertFails(setDoc(doc(ana, "termosVersao/x"), { versao: "2" }));
});

await caso("tudo o mais é negado: empresas, únicos, log, códigos, eventos", async () => {
  for (const c of ["empresas/e1", "unicos/cpf_52998224725", "logAuditoria/l1", "codigosAcesso/ana%40x.com", "eventos/ev1"]) {
    await assertFails(getDoc(doc(ana, c)));
    await assertFails(setDoc(doc(ana, c), { x: 1 }));
  }
});

await env.cleanup();
console.log(`${casos} casos passaram`);
assert.ok(true);
