// Trava as telas 1.3 Perfis, 1.4 Sub-Tipo e 1.5 Permissões (spec 03): só o Admin grava, perfis do
// sistema protegidos, nomes que não repetem, recusas de inativar e excluir.
//
// Uso (em apps/web): node scripts/testar-perfis.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const P = await import("../src/lib/perfis.ts");
const { semear } = await import("../src/lib/semente.ts");
const { SemPermissao } = await import("../src/lib/acesso.ts");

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
const rejeita = (p, msg) => assert.rejects(p, (e) => (typeof msg === "function" ? msg(e) : e.message === msg) || (console.error("veio:", e.message), false));

const admin = { uid: "adm", email: "a@x.com", nome: "ADM", perfil: "admin", perfilNome: "Admin", ativo: true, permissoes: {} };
const diretor = { ...admin, uid: "dir", perfil: "diretor", permissoes: { "cadastros.usuarios": ["ver", "criar", "editar"] } };
async function base() {
  const db = new FirestoreFalso();
  await semear(db);
  return db;
}
const novo = (nome, extra = {}) => ({ nome, descricao: "", participacao: "eventual", ativo: true, ...extra });

await caso("só o Admin grava perfis, sub-tipos e permissões", async () => {
  const db = await base();
  const semPerm = (e) => e instanceof SemPermissao;
  await rejeita(P.salvarPerfil(db, diretor, novo("Fotógrafo")), semPerm);
  await rejeita(P.salvarSubtipo(db, diretor, { perfil: "staff", nome: "Som", ativo: true }), semPerm);
  await rejeita(P.salvarPermissoes(db, diretor, "staff", []), semPerm);
  await rejeita(P.excluirPerfil(db, null, "staff"), semPerm);
});

await caso("perfil livre: código do nome, nome não repete, copia permissões", async () => {
  const db = await base();
  assert.equal(await P.salvarPerfil(db, admin, novo("Fotógrafo", { copiarDe: "staff" })), "Perfil Fotógrafo criado.");
  const f = db.ler("perfis/fotografo");
  assert.equal(f.sistema, false);
  assert.deepEqual(f.permissoes, db.ler("perfis/staff").permissoes);
  await rejeita(P.salvarPerfil(db, admin, novo("  fotógrafo ")), "Já existe um perfil com esse nome.");
  await P.salvarPerfil(db, admin, novo("Fotógrafo Drone"));
  assert.ok(db.ler("perfis/fotografo_drone"));
  await P.salvarPerfil(db, admin, novo("Fotógrafo!"));
  assert.ok(db.ler("perfis/fotografo_2"), "mesmo código base ganha sufixo");
  await rejeita(P.salvarPerfil(db, admin, novo("A")), "Informe um nome com 2 a 60 letras.");
  await rejeita(P.salvarPerfil(db, admin, novo("Staff")), "Já existe um perfil com esse nome.");
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "perfil.criar" && l.entidadeId === "fotografo"));
});

await caso("editar: renomear libera o nome antigo; Admin não inativa; perfil com usuários não inativa", async () => {
  const db = await base();
  await P.salvarPerfil(db, admin, { codigo: "terceiros", ...novo("Apoio"), participacao: "permanente" });
  assert.equal(db.ler("perfis/terceiros").nome, "Apoio");
  await P.salvarPerfil(db, admin, novo("Auxiliares"));
  assert.ok(db.ler("perfis/auxiliares"), "nome antigo ficou livre");
  await rejeita(P.salvarPerfil(db, admin, { codigo: "staff", ...novo("Apoio") }), "Já existe um perfil com esse nome.");
  await rejeita(P.salvarPerfil(db, admin, { codigo: "admin", ...novo("Admin"), ativo: false }), "O perfil Admin não pode ser inativado.");
  db.semear("usuarios/u1", { nome: "X", perfil: "staff", ativo: true });
  await rejeita(
    P.salvarPerfil(db, admin, { codigo: "staff", ...novo("Staff"), ativo: false }),
    "Não dá para inativar um perfil que ainda tem usuários. Tire o perfil desses usuários antes.",
  );
});

await caso("excluir: sistema, com usuários, com sub-tipos, usado em evento; senão exclui e libera o nome", async () => {
  const db = await base();
  await rejeita(P.excluirPerfil(db, admin, "staff"), "Perfil do sistema não pode ser excluído.");
  await P.salvarPerfil(db, admin, novo("Locutor"));
  db.semear("usuarios/u1", { nome: "X", perfil: "locutor", ativo: true });
  await rejeita(P.excluirPerfil(db, admin, "locutor"), "Esse perfil ainda tem usuários. Tire o perfil deles antes de excluir.");
  db.semear("usuarios/u1", { nome: "X", perfil: "staff", ativo: true });
  await P.salvarSubtipo(db, admin, { perfil: "locutor", nome: "Principal", ativo: true });
  await rejeita(P.excluirPerfil(db, admin, "locutor"), "Esse perfil tem sub-tipos. Exclua ou mude os sub-tipos em 1.4 antes.");
  const [sub] = db.listar("subtipos").filter((s) => s.perfil === "locutor");
  await P.salvarSubtipo(db, admin, { id: sub.id, perfil: "staff", nome: "Principal", ativo: true });
  db.semear("eventos/e1/papeis/u1_locutor", { usuarioId: "u1", perfil: "locutor" });
  await rejeita(P.excluirPerfil(db, admin, "locutor"), "Esse perfil já foi usado em eventos e não pode ser excluído. Você pode inativá-lo.");
  db._docs.delete("eventos/e1/papeis/u1_locutor");
  assert.equal(await P.excluirPerfil(db, admin, "locutor"), "Perfil Locutor excluído.");
  assert.equal(db.ler("perfis/locutor"), undefined);
  await P.salvarPerfil(db, admin, novo("Locutor"));
});

await caso("sub-tipo: precisa de perfil, nome único por perfil, em uso não muda de perfil", async () => {
  const db = await base();
  await rejeita(P.salvarSubtipo(db, admin, { perfil: "", nome: "X", ativo: true }), "Escolha o perfil. Não existe sub-tipo sem perfil.");
  await rejeita(P.salvarSubtipo(db, admin, { perfil: "coordenador", nome: "marketing", ativo: true }), "Já existe um sub-tipo com esse nome nesse perfil.");
  assert.equal(await P.salvarSubtipo(db, admin, { perfil: "staff", nome: "Marketing", ativo: true }), "Sub-tipo Marketing criado.");
  db.semear("usuarios/u1", { nome: "X", perfil: "coordenador", subtipoId: "coordenador-operacoes", ativo: true });
  await rejeita(
    P.salvarSubtipo(db, admin, { id: "coordenador-operacoes", perfil: "terceiros", nome: "Operações", ativo: true }),
    "Esse sub-tipo já está em uso e não pode mudar de perfil.",
  );
  await P.salvarSubtipo(db, admin, { id: "coordenador-operacoes", perfil: "coordenador", nome: "Operações de campo", ativo: false });
  assert.equal(db.ler("subtipos/coordenador-operacoes").ativo, false);
  await P.salvarSubtipo(db, admin, { perfil: "coordenador", nome: "Operações", ativo: true });
  const lista = await P.listarSubtipos(db);
  assert.equal(lista.find((s) => s.id === "coordenador-operacoes").usuarios, 1);
});

await caso("permissões: sem Plataforma, sem lixo, Admin fora da matriz, log gravado", async () => {
  const db = await base();
  await rejeita(P.salvarPermissoes(db, admin, "admin", []), "Escolha um perfil.");
  await P.salvarPermissoes(db, admin, "staff", ["eventos.kit:ver", "eventos.kit:editar", "plataforma.asaas:ver", "cadastros.perfis:ver", "x:ver", "eventos.kit:apagar", "eventos.kit:ver"]);
  assert.deepEqual(db.ler("perfis/staff").permissoes, { "eventos.kit": ["ver", "editar"] });
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "permissoes.salvar" && l.entidadeId === "staff"));
  const { funcs, permissoes } = await P.carregarMatriz(db);
  assert.equal(funcs.length, 21);
  assert.equal(funcs[0].num, "2.1");
  assert.deepEqual(permissoes.staff, ["eventos.kit:ver", "eventos.kit:editar"]);
  assert.equal(permissoes.admin, undefined);
});

await caso("lista de perfis na ordem do sistema, com usuários e sub-tipos contados", async () => {
  const db = await base();
  db.semear("usuarios/u1", { nome: "X", perfil: "coordenador", ativo: true });
  const lista = await P.listarPerfis(db);
  assert.equal(lista[0].codigo, "admin");
  assert.equal(lista.length, 10);
  const c = lista.find((p) => p.codigo === "coordenador");
  assert.equal(c.usuarios, 1);
  assert.equal(c.subtipos, 3);
});

console.log(`${casos} casos passaram`);
