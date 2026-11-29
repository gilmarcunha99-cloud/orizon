// Trava o webhook de entrega do Mailgrid: token só para evento nosso, evento de outro sistema da mesma
// conta ignorado com 200, status que só avança.
//
// Uso (em apps/web): node scripts/testar-webhook-mailgrid.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { processarWebhook, tokenValido } = await import("../src/lib/webhookMailgrid.ts");

const SEGREDO = "token-do-webhook-de-teste";
const NOSSO = "orizon@laks.net.br";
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

function base() {
  const db = new FirestoreFalso();
  db.semear("emailsEnviados/1abcde-000001-Zz", { para: "ana@x.com", tipo: "convite", usuarioId: "u1", status: "enviado" });
  return db;
}
const chamar = (db, corpo, autorizacao = `Bearer ${SEGREDO}`, segredo = SEGREDO) =>
  processarWebhook(db, { segredo, remetente: NOSSO, autorizacao, corpo: JSON.stringify(corpo) });

await caso("evento nosso sem token: 401 e nada gravado", async () => {
  const db = base();
  const r = await chamar(db, { msgid: "1abcde-000001-Zz", status: 0, email_de: NOSSO }, null);
  assert.equal(r.status, 401);
  assert.equal(db.ler("emailsEnviados/1abcde-000001-Zz").status, "enviado");
});

await caso("evento de outro sistema sem token: 200, ignorado, nada gravado", async () => {
  const db = base();
  const r = await chamar(db, [{ msgid: "1abcde-000001-Zz", status: 0, email_de: "contato@vinco.laks.net.br" }], null);
  assert.equal(r.status, 200);
  assert.equal(r.corpo.ignorados, 1);
  assert.equal(db.ler("emailsEnviados/1abcde-000001-Zz").status, "enviado");
});

await caso("evento nosso com token: grava bounce com o motivo; remetente sem diferenciar maiúsculas", async () => {
  const db = base();
  const r = await chamar(db, { msgid: "1abcde-000001-Zz", status: 0, email_de: "Orizon@Laks.net.br", mensagem: "550 mailbox unavailable" });
  assert.equal(r.status, 200);
  assert.equal(r.corpo.aplicados, 1);
  const d = db.ler("emailsEnviados/1abcde-000001-Zz");
  assert.equal(d.status, "bounce");
  assert.equal(d.motivo, "550 mailbox unavailable");
});

await caso("status só avança: soft bounce depois de entregue não volta", async () => {
  const db = base();
  await chamar(db, { msgid: "1abcde-000001-Zz", status: 1, email_de: NOSSO });
  const r = await chamar(db, { msgid: "1abcde-000001-Zz", status: 2, email_de: NOSSO });
  assert.equal(r.corpo.aplicados, 0);
  assert.equal(db.ler("emailsEnviados/1abcde-000001-Zz").status, "entregue");
});

await caso("lote misto: conta nossos, alheios e sem correspondência", async () => {
  const db = base();
  const r = await chamar(db, [
    { msgid: "1abcde-000001-Zz", status: 1, email_de: NOSSO },
    { msgid: "outro-id-qualquer", status: 1, email_de: NOSSO },
    { msgid: "x", status: 1, sender: "alguem@outro.com" },
    { msgid: "1abcde-000001-Zz", status: 9, email_de: NOSSO },
  ]);
  assert.deepEqual(r.corpo, { ok: true, processados: 2, ignorados: 2, aplicados: 1, semCorrespondencia: 1 });
});

await caso("sem token configurado: 503; JSON inválido: 400; token com espaço e esquema minúsculo aceito", async () => {
  const db = base();
  assert.equal((await chamar(db, {}, null, "")).status, 503);
  assert.equal((await processarWebhook(db, { segredo: SEGREDO, remetente: NOSSO, autorizacao: null, corpo: "{x" })).status, 400);
  assert.equal(tokenValido(`  bearer ${SEGREDO}  `, SEGREDO), true);
  assert.equal(tokenValido(`Bearer ${SEGREDO}x`, SEGREDO), false);
});

console.log(`${casos} casos passaram`);
