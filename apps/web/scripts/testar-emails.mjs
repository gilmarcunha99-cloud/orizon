// Trava os e-mails de acesso (convite, redefinir senha, código de acesso), o id da fila do Mailgrid
// e o registro de cada envio.
//
// Uso (em apps/web): node scripts/testar-emails.mjs
import assert from "node:assert/strict";
import { CorreioFalso, FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { emailConvite, emailRedefinir, emailCodigoAcesso } = await import("../src/lib/emails.ts");
const { extrairIdDaFila } = await import("../src/lib/fila.ts");
const { enviarRegistrando, ultimoEmail } = await import("../src/lib/correio.ts");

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

await caso("convite: assunto, código, link para /criar-senha com e-mail e código", () => {
  const m = emailConvite("ana@x.com", "123456", "https://homolog.exemplo.com.br/");
  assert.equal(m.tipo, "convite");
  assert.equal(m.para, "ana@x.com");
  assert.match(m.assunto, /convite/i);
  assert.ok(m.html.includes(">123456<"));
  assert.ok(m.html.includes('href="https://homolog.exemplo.com.br/criar-senha?email=ana%40x.com&amp;codigo=123456"'));
  assert.ok(m.texto.includes("123456"));
  assert.ok(m.html.includes("#003E49"), "cor da marca vinda de packages/brand");
  assert.ok(!/[–—]/.test(m.html + m.texto + m.assunto), "sem travessão nem meia-risca");
});

await caso("redefinir e código de acesso: código presente, sem botão", () => {
  for (const m of [emailRedefinir("b@x.com", "654321"), emailCodigoAcesso("b@x.com", "654321")]) {
    assert.ok(m.html.includes(">654321<"));
    assert.ok(!m.html.includes("<a href"));
    assert.ok(m.texto.includes("24 horas"));
    assert.ok(!/[–—]/.test(m.html + m.texto + m.assunto));
  }
});

await caso("id da fila do Mailgrid extraído da resposta SMTP", () => {
  assert.equal(extrairIdDaFila("250 OK id=1rDPyZ-0006kJ-2N"), "1rDPyZ-0006kJ-2N");
  assert.equal(extrairIdDaFila("250 2.0.0 Ok: queued as 1rDPyZ-0006kJ-2N"), "1rDPyZ-0006kJ-2N");
  assert.equal(extrairIdDaFila("250 Accepted 1rDPyZ-0006kJ-2N"), "1rDPyZ-0006kJ-2N");
  assert.equal(extrairIdDaFila("250 OK"), null);
  assert.equal(extrairIdDaFila(null), null);
});

await caso("envio registrado pelo id da fila; falha de SMTP não lança", async () => {
  const db = new FirestoreFalso();
  const correio = new CorreioFalso();
  assert.equal(await enviarRegistrando(db, correio, emailRedefinir("b@x.com", "111111"), "u1"), true);
  const [reg] = db.listar("emailsEnviados");
  assert.equal(reg.id, correio.enviados[0].filaId);
  assert.equal(reg.status, "enviado");
  assert.equal((await ultimoEmail(db, "u1", "redefinir")).para, "b@x.com");
  correio.falhar = true;
  assert.equal(await enviarRegistrando(db, correio, emailRedefinir("b@x.com", "222222"), "u1"), false);
  assert.equal(db.listar("emailsEnviados").length, 1);
});

console.log(`${casos} casos passaram`);
