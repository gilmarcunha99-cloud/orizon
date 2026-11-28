// Trava o código de 6 dígitos (convite e Esqueci minha senha) e a gravação da senha.
//
// Uso (em apps/web): node scripts/testar-codigos.mjs
import assert from "node:assert/strict";
import { AuthFalso, CorreioFalso, FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { gerarCodigo, conferirCodigo, MSG_INVALIDO, MSG_TENTATIVAS } = await import("../src/lib/codigos.ts");
const { pedirCodigoRecuperacao, conferirCodigoSenha, definirSenha } = await import("../src/lib/senha.ts");

const SEGREDO = "segredo-de-teste-com-mais-de-16";
let casos = 0;
async function caso(nome, fn) {
  casos++;
  try {
    await fn();
  } catch (e) {
    console.error(`FALHOU: ${nome}\n  ${e.stack}`);
    process.exit(1);
  }
}
const rejeita = (p, msg) => assert.rejects(p, (e) => e.message === msg || (console.error("mensagem:", e.message), false));
const em = (t0, s) => new Date(t0.getTime() + s * 1000);

await caso("código certo vale; não é gravado em claro", async () => {
  const db = new FirestoreFalso();
  const t0 = new Date("2026-11-28T12:00:00Z");
  const codigo = await gerarCodigo(db, SEGREDO, "Ana@X.com ", "convite", t0);
  assert.match(codigo, /^\d{6}$/);
  const [doc] = db.listar("codigosAcesso");
  assert.equal(doc.id, encodeURIComponent("ana@x.com"));
  assert.ok(!JSON.stringify(doc).includes(codigo));
  assert.equal(await conferirCodigo(db, SEGREDO, "ana@x.com", codigo, em(t0, 10)), "convite");
  assert.equal(await conferirCodigo(db, SEGREDO, "ana@x.com", codigo, em(t0, 20), true), "convite", "consome");
  await rejeita(conferirCodigo(db, SEGREDO, "ana@x.com", codigo, em(t0, 30)), MSG_INVALIDO);
});

await caso("errado conta tentativa; na quinta o código morre", async () => {
  const db = new FirestoreFalso();
  const t0 = new Date("2026-11-28T12:00:00Z");
  const codigo = await gerarCodigo(db, SEGREDO, "b@x.com", "recuperar", t0);
  const errado = codigo === "000000" ? "111111" : "000000";
  for (let i = 1; i <= 4; i++) await rejeita(conferirCodigo(db, SEGREDO, "b@x.com", errado, t0), MSG_INVALIDO);
  assert.equal(db.listar("codigosAcesso")[0].tentativas, 4);
  await rejeita(conferirCodigo(db, SEGREDO, "b@x.com", errado, t0), MSG_TENTATIVAS);
  await rejeita(conferirCodigo(db, SEGREDO, "b@x.com", codigo, t0), MSG_INVALIDO);
  await rejeita(conferirCodigo(db, SEGREDO, "b@x.com", "12a456", t0), "Digite os 6 números do código.");
});

await caso("vencido depois de 24 h; reenvio só depois de 60 s", async () => {
  const db = new FirestoreFalso();
  const t0 = new Date("2026-11-28T12:00:00Z");
  const codigo = await gerarCodigo(db, SEGREDO, "c@x.com", "recuperar", t0);
  await rejeita(gerarCodigo(db, SEGREDO, "c@x.com", "recuperar", em(t0, 30)), "Aguarde 30 segundos para pedir outro código.");
  await rejeita(conferirCodigo(db, SEGREDO, "c@x.com", codigo, em(t0, 24 * 3600 + 1)), MSG_INVALIDO);
  const novo = await gerarCodigo(db, SEGREDO, "c@x.com", "recuperar", em(t0, 61));
  assert.equal(await conferirCodigo(db, SEGREDO, "c@x.com", novo, em(t0, 62)), "recuperar");
  const convite = await gerarCodigo(db, SEGREDO, "c@x.com", "convite", em(t0, 63), true);
  await rejeita(conferirCodigo(db, SEGREDO, "c@x.com", novo, em(t0, 64)), MSG_INVALIDO, "o código novo substitui o anterior");
  assert.equal(await conferirCodigo(db, SEGREDO, "c@x.com", convite, em(t0, 64)), "convite");
});

async function ambiente() {
  const db = new FirestoreFalso();
  const auth = new AuthFalso();
  const correio = new CorreioFalso();
  const u = await auth.createUser({ email: "ana@x.com", password: "Antiga@123" });
  db.semear(`usuarios/${u.uid}`, { nome: "ANA", email: "ana@x.com", perfil: "diretor", ativo: true });
  return { db, auth, correio, segredo: SEGREDO, uid: u.uid };
}

await caso("Esqueci minha senha: não revela e-mail sem cadastro; manda código a quem tem", async () => {
  const d = await ambiente();
  await pedirCodigoRecuperacao(d, "ninguem@x.com");
  assert.equal(d.correio.enviados.length, 0);
  await pedirCodigoRecuperacao(d, " ANA@x.com");
  assert.equal(d.correio.enviados.length, 1);
  assert.equal(d.correio.enviados[0].tipo, "redefinir");
  await rejeita(pedirCodigoRecuperacao(d, "invalido"), "Informe um e-mail válido.");
});

await caso("Esqueci minha senha: inativo não recebe código", async () => {
  const d = await ambiente();
  d.db.semear(`usuarios/${d.uid}`, { ...d.db.ler(`usuarios/${d.uid}`), ativo: false });
  await pedirCodigoRecuperacao(d, "ana@x.com");
  assert.equal(d.correio.enviados.length, 0);
});

await caso("nova senha: regras, senha igual à anterior, grava e confirma o e-mail", async () => {
  const d = await ambiente();
  await pedirCodigoRecuperacao(d, "ana@x.com");
  const codigo = d.correio.enviados[0].texto.match(/Código: (\d{6})/)[1];
  assert.equal(await conferirCodigoSenha(d, "ana@x.com", codigo), "recuperar");
  await rejeita(definirSenha(d, "ana@x.com", codigo, "fraca"), "A senha não atende às regras de segurança.");
  const mesma = async (_e, s) => s === d.auth.usuarios.get(d.uid).senha;
  await rejeita(definirSenha(d, "ana@x.com", codigo, "Antiga@123", mesma), "A nova senha precisa ser diferente da anterior.");
  const r = await definirSenha(d, "ana@x.com", codigo, "Nova@2026x", mesma);
  assert.equal(r.uid, d.uid);
  assert.equal(d.auth.usuarios.get(d.uid).senha, "Nova@2026x");
  assert.equal(d.auth.usuarios.get(d.uid).emailVerified, true);
  assert.equal(d.db.listar("codigosAcesso").length, 0, "código gasto");
  assert.ok(d.db.listar("logAuditoria").some((l) => l.acao === "usuario.redefinir_senha" && l.entidadeId === d.uid));
  await rejeita(definirSenha(d, "ana@x.com", codigo, "Outra@2026x"), MSG_INVALIDO);
});

console.log(`${casos} casos passaram`);
