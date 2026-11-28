// Trava a camada de acesso: quem pode o quê, o menu de cada perfil e o carregamento do ator.
// Substitui as políticas de RLS do Postgres, por isso cada regra que o banco garantia está aqui.
//
// Uso (em apps/web): node scripts/testar-acesso.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { pode, ehAdmin, montarMenu, carregarAtor, exigir, SemPermissao } = await import("../src/lib/acesso.ts");
const { semear } = await import("../src/lib/semente.ts");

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

const ator = (perfil, permissoes = {}, ativo = true) => ({ uid: "u1", email: "a@b.com", nome: "A", perfil, perfilNome: perfil, ativo, permissoes });

await caso("Admin pode tudo, inclusive Plataforma", () => {
  const a = ator("admin");
  assert.equal(ehAdmin(a), true);
  assert.equal(pode(a, "cadastros.clientes", "aprovar"), true);
  assert.equal(pode(a, "plataforma.permissoes", "editar"), true);
});

await caso("perfil segue a matriz; sem matriz não pode nada", () => {
  const coord = ator("coordenador", { "cadastros.fornecedores": ["ver", "criar"] });
  assert.equal(pode(coord, "cadastros.fornecedores", "ver"), true);
  assert.equal(pode(coord, "cadastros.fornecedores", "editar"), false);
  assert.equal(pode(coord, "cadastros.clientes", "ver"), false);
  assert.equal(pode(ator("visitante"), "eventos.calendario", "ver"), false);
  assert.equal(pode(null, "eventos.calendario", "ver"), false);
});

await caso("inativo não pode nada, nem sendo Admin", () => {
  assert.equal(pode(ator("admin", {}, false), "cadastros.clientes", "ver"), false);
  assert.equal(ehAdmin(ator("admin", {}, false)), false);
});

await caso("exigir lança SemPermissao com a mensagem da tela", () => {
  assert.throws(() => exigir(ator("staff"), "cadastros.usuarios", "criar", "Sem permissão para salvar usuários."), (e) => e instanceof SemPermissao && e.message === "Sem permissão para salvar usuários.");
});

await caso("menu do Admin: 4 módulos e 27 itens com a numeração do Gilmar", () => {
  const m = montarMenu(ator("admin"));
  assert.deepEqual(m.map((x) => `${x.num} ${x.nome}`), ["1 Plataforma", "2 Cadastros", "3 Eventos", "4 Financeiro"]);
  assert.equal(m.flatMap((x) => x.itens).length, 27);
  assert.equal(m[1].itens[3].num, "2.4");
  assert.equal(m[1].itens[3].codigo, "cadastros.patrocinadores");
});

await caso("menu de perfil comum: sem Plataforma mesmo se a matriz liberasse, numeração fixa", () => {
  const m = montarMenu(ator("staff", { "eventos.credenciamento": ["ver"], "plataforma.asaas": ["ver"], "cadastros.perfis": ["ver"] }));
  assert.deepEqual(m.map((x) => x.nome), ["Eventos"]);
  assert.deepEqual(m[0].itens, [{ codigo: "eventos.credenciamento", nome: "Credenciamento/Check-in", num: "3.8" }]);
  assert.deepEqual(montarMenu(ator("visitante")), []);
  assert.deepEqual(montarMenu(null), []);
});

await caso("carregarAtor: lê usuário e perfil; sem cadastro, excluído ou inativo não entra", async () => {
  const db = new FirestoreFalso();
  await semear(db);
  db.semear("usuarios/u1", { nome: "ANA", email: "ana@x.com", perfil: "coordenador", ativo: true });
  const a = await carregarAtor(db, "u1");
  assert.equal(a.perfilNome, "Coordenador(a)");
  assert.equal(pode(a, "eventos.kit", "editar"), true);
  assert.equal(pode(a, "eventos.kit", "aprovar"), false);
  assert.equal(await carregarAtor(db, "nao-existe"), null);
  db.semear("usuarios/u2", { nome: "B", email: "b@x.com", perfil: "admin", ativo: false });
  assert.equal(await carregarAtor(db, "u2"), null);
  db.semear("usuarios/u3", { nome: "C", email: "c@x.com", perfil: "admin", ativo: true, excluidoEm: new Date() });
  assert.equal(await carregarAtor(db, "u3"), null);
});

await caso("perfil inativo continua com o nome mas não libera nada", async () => {
  const db = new FirestoreFalso();
  await semear(db);
  db.semear("perfis/diretor", { ...db.ler("perfis/diretor"), ativo: false });
  db.semear("usuarios/u1", { nome: "D", email: "d@x.com", perfil: "diretor", ativo: true });
  const a = await carregarAtor(db, "u1");
  assert.equal(a.perfilNome, "Diretor(a)");
  assert.deepEqual(montarMenu(a), []);
});

console.log(`${casos} casos passaram`);
