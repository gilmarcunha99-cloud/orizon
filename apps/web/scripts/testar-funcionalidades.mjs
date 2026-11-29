// Trava a lista do menu (spec 02-tela-principal) e os dados de referência da semente.
//
// Uso (em apps/web): node scripts/testar-funcionalidades.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const { FUNCIONALIDADES, MODULOS, numeracao, ehPlataforma } = await import("../src/lib/funcionalidades.ts");
const { semear, PERFIS_SISTEMA, SUBTIPOS_SISTEMA } = await import("../src/lib/semente.ts");

let casos = 0;
async function caso(nome, fn) {
  casos++;
  try {
    await fn();
  } catch (e) {
    console.error(`FALHOU: ${nome}\n  ${e.message}`);
    process.exit(1);
  }
}

await caso("27 funcionalidades em 4 módulos, códigos sem repetir", () => {
  assert.equal(FUNCIONALIDADES.length, 27);
  assert.deepEqual(MODULOS.map((m) => m.nome), ["Plataforma", "Cadastros", "Eventos", "Financeiro"]);
  assert.equal(new Set(FUNCIONALIDADES.map((f) => f.codigo)).size, 27);
  const porModulo = Object.fromEntries(MODULOS.map((m) => [m.nome, FUNCIONALIDADES.filter((f) => f.modulo === m.nome).length]));
  assert.deepEqual(porModulo, { Plataforma: 6, Cadastros: 9, Eventos: 8, Financeiro: 4 });
});

await caso("numeração igual à tabela do spec 02", () => {
  const esperado = {
    "plataforma.asaas": "1.1",
    "plataforma.email": "1.2",
    "cadastros.perfis": "1.3",
    "cadastros.subtipos": "1.4",
    "plataforma.permissoes": "1.5",
    "plataforma.whatsapp": "1.6",
    "cadastros.usuarios": "2.1",
    "cadastros.clientes": "2.2",
    "cadastros.fornecedores": "2.3",
    "cadastros.patrocinadores": "2.4",
    "cadastros.grupos": "2.5",
    "cadastros.servicos": "2.6",
    "cadastros.mercadorias": "2.7",
    "cadastros.equipamentos": "2.8",
    "cadastros.locais": "2.9",
    "eventos.criacao": "3.1",
    "eventos.credenciamento": "3.8",
    "financeiro.orcamento": "4.1",
    "financeiro.prestacao": "4.4",
  };
  for (const [c, n] of Object.entries(esperado)) assert.equal(numeracao(c), n, c);
  assert.equal(numeracao("cadastros.expositores"), null, "Expositores saiu do menu em 27/11");
});

await caso("nomes exibidos conforme a lista do Gilmar", () => {
  const nome = (c) => FUNCIONALIDADES.find((f) => f.codigo === c).nome;
  assert.equal(nome("cadastros.subtipos"), "Sub-Tipo");
  assert.equal(nome("financeiro.pagar"), "Contas à Pagar");
  assert.equal(nome("eventos.credenciamento"), "Credenciamento/Check-in");
  assert.equal(ehPlataforma("cadastros.perfis"), true, "Perfis foi para a Plataforma");
  assert.equal(ehPlataforma("cadastros.usuarios"), false);
});

await caso("semente: 10 perfis do sistema, nenhuma permissão de Plataforma", () => {
  assert.equal(PERFIS_SISTEMA.length, 10);
  for (const p of PERFIS_SISTEMA) for (const c of Object.keys(p.permissoes)) assert.equal(ehPlataforma(c), false, `${p.codigo}: ${c}`);
  const diretor = PERFIS_SISTEMA.find((p) => p.codigo === "diretor");
  assert.equal(Object.keys(diretor.permissoes).length, 21, "tudo em Cadastros, Eventos e Financeiro");
  const coord = PERFIS_SISTEMA.find((p) => p.codigo === "coordenador");
  assert.deepEqual(coord.permissoes["eventos.kit"], ["ver", "criar", "editar"]);
  assert.equal(coord.permissoes["cadastros.clientes"], undefined, "coordenador não vê clientes");
  assert.deepEqual(coord.permissoes["cadastros.locais"], ["ver", "criar", "editar"]);
  const staff = PERFIS_SISTEMA.find((p) => p.codigo === "staff");
  assert.deepEqual(staff.permissoes, { "eventos.calendario": ["ver"], "eventos.credenciamento": ["ver", "criar"] });
  assert.equal(SUBTIPOS_SISTEMA.length, 6);
});

await caso("semear duas vezes não duplica nem desfaz mudança do Admin", async () => {
  const db = new FirestoreFalso();
  const primeira = await semear(db);
  assert.equal(primeira, 18, "10 perfis + 6 sub-tipos + 2 termos");
  db.semear("perfis/staff", { ...db.ler("perfis/staff"), nome: "Equipe do dia" });
  const segunda = await semear(db);
  assert.equal(segunda, 0);
  assert.equal(db.ler("perfis/staff").nome, "Equipe do dia");
  assert.equal(db.listar("perfis").length, 10);
  assert.equal(db.listar("subtipos").length, 6);
  assert.equal(db.listar("unicos").length, 16, "nome de cada perfil e de cada sub-tipo reservado");
  assert.equal(db.ler("perfis/admin").sistema, true);
});

console.log(`${casos} casos passaram`);
