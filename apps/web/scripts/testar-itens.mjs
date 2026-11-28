// Trava o catálogo (2.6 Serviços, 2.7 Mercadorias, 2.8 Equipamentos; spec 07): nome único por tipo,
// patrimônio só no equipamento próprio, item novo pela ficha do fornecedor, contagem de fornecedores.
//
// Uso (em apps/web): node scripts/testar-itens.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const I = await import("../src/lib/itens.ts");
const E = await import("../src/lib/empresas.ts");
const { SemPermissao } = await import("../src/lib/acesso.ts");
const { itemVazio } = await import("../src/app/(painel)/cadastros/catalogoRegras.ts");
const { FORNECEDOR_VAZIO } = await import("../src/app/(painel)/cadastros/fornecedorRegras.ts");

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
const ator = (perm) => ({ uid: "u1", email: "a@x.com", nome: "A", perfil: "coordenador", perfilNome: "C", ativo: true, permissoes: perm });
const catalogo = ator({ "cadastros.servicos": ["ver", "criar", "editar"], "cadastros.mercadorias": ["ver", "criar", "editar"], "cadastros.equipamentos": ["ver", "criar", "editar"] });
const item = (tipo, extra = {}) => ({ ...itemVazio(tipo, "som_iluminacao"), nome: "caixa  de som", unidade: "diaria", ...extra });

await caso("criar: nome em caixa alta, único dentro do tipo, pode repetir em outro tipo", async () => {
  const db = new FirestoreFalso();
  const r = await I.salvarItem(db, catalogo, item("servico", { descricao: "com técnico" }));
  assert.equal(r.mensagem, "Serviço CAIXA DE SOM salvo.");
  const x = db.ler(`itens/${r.id}`);
  assert.equal(x.nome, "CAIXA DE SOM");
  assert.equal(x.descricao, "COM TÉCNICO");
  assert.equal(x.fornecedoresQtd, 0);
  assert.equal(x.proprio, false);
  await rejeita(I.salvarItem(db, catalogo, item("servico", { nome: "Caixa de Som" })), "Esse serviço já está no catálogo.");
  const m = await I.salvarItem(db, catalogo, item("mercadoria"));
  assert.equal(m.mensagem, "Mercadoria CAIXA DE SOM salva.");
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "servico.criar"));
});

await caso("equipamento: origem obrigatória, quantidade se próprio, patrimônio some quando deixa de ser próprio", async () => {
  const db = new FirestoreFalso();
  await rejeita(I.salvarItem(db, catalogo, item("equipamento")), "Marque a origem: próprio, alugado ou os dois.");
  await rejeita(I.salvarItem(db, catalogo, item("equipamento", { proprio: true })), "Informe a quantidade própria.");
  const r = await I.salvarItem(db, catalogo, item("equipamento", { nome: "gradil", proprio: true, alugado: true, qtd_propria: "120", estado: "bom", patrimonio: "pt-01", local_guarda: "galpão" }));
  let x = db.ler(`itens/${r.id}`);
  assert.equal(x.qtdPropria, 120);
  assert.equal(x.patrimonio, "PT-01");
  assert.equal(x.localGuarda, "GALPÃO");
  await I.salvarItem(db, catalogo, item("equipamento", { id: r.id, nome: "gradil", proprio: false, alugado: true, qtd_propria: "120", estado: "bom", patrimonio: "pt-01" }));
  x = db.ler(`itens/${r.id}`);
  assert.equal(x.qtdPropria, null);
  assert.equal(x.patrimonio, null);
  assert.equal(x.estado, null);
});

await caso("editar: o tipo não muda e renomear libera o nome antigo", async () => {
  const db = new FirestoreFalso();
  const r = await I.salvarItem(db, catalogo, item("servico", { nome: "dj" }));
  await I.salvarItem(db, catalogo, item("mercadoria", { id: r.id, nome: "dj residente" }));
  assert.equal(db.ler(`itens/${r.id}`).tipo, "servico");
  await I.salvarItem(db, catalogo, item("servico", { nome: "dj" }));
  await rejeita(I.salvarItem(db, catalogo, item("servico", { id: "nao-existe" })), "Item não encontrado.");
});

await caso("permissão por tipo; quem cadastra fornecedor cria item novo pela ficha, mas não edita", async () => {
  const db = new FirestoreFalso();
  const soServicos = ator({ "cadastros.servicos": ["ver", "criar", "editar"] });
  await rejeita(I.salvarItem(db, soServicos, item("mercadoria")), (e) => e instanceof SemPermissao);
  const fornecedores = ator({ "cadastros.fornecedores": ["ver", "editar"] });
  const r = await I.salvarItem(db, fornecedores, item("mercadoria", { nome: "água" }));
  assert.ok(r.id);
  await rejeita(I.salvarItem(db, fornecedores, item("mercadoria", { id: r.id, nome: "água mineral" })), (e) => e instanceof SemPermissao);
  await rejeita(I.listarCatalogo(db, fornecedores, "mercadoria"), (e) => e instanceof SemPermissao);
});

await caso("lista do catálogo mostra quantos fornecedores oferecem cada item; ficha do fornecedor lista e marca", async () => {
  const db = new FirestoreFalso();
  const todos = ator({ ...catalogo.permissoes, "cadastros.fornecedores": ["ver", "criar", "editar"] });
  const caixa = await I.salvarItem(db, todos, item("servico"));
  const dj = await I.salvarItem(db, todos, item("servico", { nome: "dj" }));
  const f = {
    ...FORNECEDOR_VAZIO,
    documento: "11222333000181",
    razao_social: "SOM LTDA",
    nome: "SOM",
    categorias: ["som_iluminacao"],
    contato_nome: "ANA LIMA",
    email: "ana@som.com",
    celular: "31998124410",
  };
  const idF = await E.salvarFornecedor(db, todos, f, [caixa.id]);
  await E.salvarFornecedor(db, todos, { ...f, documento: "11444777000161", nome: "SOM 2" }, [caixa.id, dj.id]);
  const lista = await I.listarCatalogo(db, todos, "servico");
  assert.deepEqual(lista.map((x) => [x.nome, x.fornecedores]), [["CAIXA DE SOM", 2], ["DJ", 1]]);
  const oferta = await I.itensDoFornecedor(db, todos, idF);
  assert.equal(oferta.itens.length, 2);
  assert.deepEqual(oferta.marcados, [caixa.id]);
  assert.deepEqual((await I.itensDoFornecedor(db, todos, null)).marcados, []);
});

console.log(`${casos} casos passaram`);
