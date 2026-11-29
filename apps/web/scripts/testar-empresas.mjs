// Trava o cadastro único de empresas (telas 2.2 Clientes, 2.3 Fornecedores, 2.4 Patrocinadores):
// um CNPJ/CPF por empresa, papéis somados, situação por papel, só os campos da tela, itens oferecidos.
//
// Uso (em apps/web): node scripts/testar-empresas.mjs
import assert from "node:assert/strict";
import { FirestoreFalso } from "./apoio/firestore-falso.mjs";

const E = await import("../src/lib/empresas.ts");
const { SemPermissao } = await import("../src/lib/acesso.ts");
const { CLIENTE_VAZIO } = await import("../src/app/(painel)/cadastros/clienteRegras.ts");
const { FORNECEDOR_VAZIO } = await import("../src/app/(painel)/cadastros/fornecedorRegras.ts");
const { PATROCINADOR_VAZIO } = await import("../src/app/(painel)/cadastros/patrocinadorRegras.ts");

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

const ator = (perm) => ({ uid: "u1", email: "a@x.com", nome: "A", perfil: "diretor", perfilNome: "D", ativo: true, permissoes: perm });
const gestor = ator({
  "cadastros.clientes": ["ver", "criar", "editar"],
  "cadastros.fornecedores": ["ver", "criar", "editar"],
  "cadastros.patrocinadores": ["ver", "criar", "editar"],
});

const contato = { contato_nome: "maria lima", email: "Maria@Acme.com ", celular: "(31) 99812-4410", telefone: "", cep: "30130-010" };
const cliente = (extra = {}) => ({
  ...CLIENTE_VAZIO,
  ...contato,
  documento: "11.222.333/0001-81",
  razao_social: "acme   eventos ltda",
  nome: "acme",
  inscricao_estadual: "123abc",
  email_financeiro: "Fin@Acme.com",
  logradouro: "rua a",
  ...extra,
});
const fornecedor = (extra = {}) => ({
  ...FORNECEDOR_VAZIO,
  ...contato,
  documento: "11.222.333/0001-81",
  razao_social: "acme eventos ltda",
  nome: "acme som",
  categorias: ["som_iluminacao"],
  descricao_servicos: "som e luz",
  pix_tipo: "email",
  pix_chave: "PIX@Acme.com",
  banco: "itaú",
  ...extra,
});
const patrocinador = (extra = {}) => ({
  ...PATROCINADOR_VAZIO,
  ...contato,
  documento: "11.444.777/0001-61",
  razao_social: "bebidas sa",
  nome: "bebidas",
  participacao: ["patrocinador"],
  ramo: "bebidas   esportivas",
  ...extra,
});

await caso("cliente novo: padroniza, reserva o CNPJ, loga", async () => {
  const db = new FirestoreFalso();
  const id = await E.salvarCliente(db, gestor, cliente());
  const e = db.ler(`empresas/${id}`);
  assert.equal(e.nome, "ACME");
  assert.equal(e.razaoSocial, "ACME EVENTOS LTDA");
  assert.equal(e.documento, "11222333000181");
  assert.equal(e.email, "maria@acme.com");
  assert.equal(e.emailFinanceiro, "fin@acme.com");
  assert.equal(e.celular, "31998124410");
  assert.equal(e.cep, "30130010");
  assert.equal(e.inscricaoEstadual, "123ABC");
  assert.equal(e.telefone, null, "vazio vira nulo");
  assert.deepEqual(e.tipos, ["cliente"]);
  assert.deepEqual(e.tiposInativos, []);
  assert.equal(db.ler("unicos/documento_11222333000181").id, id);
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "cliente.criar" && l.entidadeId === id));
});

await caso("mesmo documento no mesmo papel: recusa com o nome de quem já tem", async () => {
  const db = new FirestoreFalso();
  await E.salvarCliente(db, gestor, cliente());
  await rejeita(E.salvarCliente(db, gestor, cliente({ nome: "outra" })), "Esse CNPJ já está no cadastro de ACME.");
});

await caso("cadastro único: o fornecedor com o CNPJ de um cliente vira a mesma empresa, sem apagar o que é do cliente", async () => {
  const db = new FirestoreFalso();
  const idC = await E.salvarCliente(db, gestor, cliente());
  const idF = await E.salvarFornecedor(db, gestor, fornecedor(), []);
  assert.equal(idF, idC);
  const e = db.ler(`empresas/${idC}`);
  assert.deepEqual(e.tipos, ["cliente", "fornecedor"]);
  assert.equal(e.nome, "ACME SOM", "campos da tela de fornecedor gravados");
  assert.equal(e.emailFinanceiro, "fin@acme.com", "campo só do cliente preservado");
  assert.equal(e.pixChave, "pix@acme.com");
  assert.equal(e.banco, "ITAÚ");
  assert.equal(e.descricaoServicos, "SOM E LUZ");
  assert.equal(db.listar("unicos").length, 1);
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "fornecedor.criar" && l.dados.cadastroUnico === true));
});

await caso("situação por papel: inativar como fornecedor não inativa como cliente", async () => {
  const db = new FirestoreFalso();
  const id = await E.salvarCliente(db, gestor, cliente());
  await E.salvarFornecedor(db, gestor, fornecedor(), []);
  await E.salvarFornecedor(db, gestor, fornecedor({ id, ativo: false }), []);
  const e = db.ler(`empresas/${id}`);
  assert.deepEqual(e.tiposInativos, ["fornecedor"]);
  const clientes = await E.listarEmpresas(db, gestor, "cliente");
  const fornecedores = await E.listarEmpresas(db, gestor, "fornecedor");
  assert.equal(clientes[0].ativo, true);
  assert.equal(fornecedores[0].ativo, false);
});

await caso("editar com outro CNPJ: libera o antigo; CNPJ de outra empresa recusa", async () => {
  const db = new FirestoreFalso();
  const a = await E.salvarCliente(db, gestor, cliente());
  await E.salvarPatrocinador(db, gestor, patrocinador());
  await rejeita(E.salvarCliente(db, gestor, cliente({ id: a, documento: "11444777000161" })), "Esse CNPJ já está no cadastro de BEBIDAS.");
  await E.salvarCliente(db, gestor, cliente({ id: a, tipo_pessoa: "pf", documento: "529.982.247-25", razao_social: "maria lima" }));
  const e = db.ler(`empresas/${a}`);
  assert.equal(e.documento, "52998224725");
  assert.equal(e.inscricaoEstadual, null, "pessoa física não tem inscrição estadual");
  assert.equal(db.ler("unicos/documento_11222333000181"), undefined);
  assert.equal(db.ler("unicos/documento_52998224725").id, a);
});

await caso("itens oferecidos: só das categorias marcadas, contagem nos itens sobe e desce", async () => {
  const db = new FirestoreFalso();
  db.semear("itens/item-som-1", { tipo: "equipamento", nome: "CAIXA", categoria: "som_iluminacao", fornecedoresQtd: 0 });
  db.semear("itens/item-som-2", { tipo: "servico", nome: "DJ", categoria: "som_iluminacao", fornecedoresQtd: 0 });
  db.semear("itens/item-agua-1", { tipo: "mercadoria", nome: "ÁGUA", categoria: "hidratacao_alimentacao", fornecedoresQtd: 0 });
  db.semear("itens/item-velho-1", { tipo: "servico", nome: "X", categoria: "som_iluminacao", excluidoEm: new Date(), fornecedoresQtd: 0 });
  const id = await E.salvarFornecedor(db, gestor, fornecedor(), ["item-som-1", "item-som-2", "item-agua-1", "item-velho-1", "nao-existe"]);
  assert.deepEqual(db.ler(`empresas/${id}`).itensOferecidos, ["item-som-1", "item-som-2"]);
  assert.equal(db.ler("itens/item-som-1").fornecedoresQtd, 1);
  assert.equal(db.ler("itens/item-agua-1").fornecedoresQtd, 0);
  await E.salvarFornecedor(db, gestor, fornecedor({ id }), ["item-som-2"]);
  assert.equal(db.ler("itens/item-som-1").fornecedoresQtd, 0);
  assert.equal(db.ler("itens/item-som-2").fornecedoresQtd, 1);
  assert.ok(db.listar("logAuditoria").some((l) => l.acao === "fornecedor.itens" && l.dados.retirados === 1));
  await rejeita(E.salvarFornecedor(db, gestor, fornecedor({ id }), ["../x"]), "Lista de itens inválida.");
});

await caso("validações por tela", async () => {
  const db = new FirestoreFalso();
  await rejeita(E.salvarCliente(db, gestor, cliente({ documento: "11222333000180" })), "CNPJ inválido.");
  await rejeita(E.salvarFornecedor(db, gestor, fornecedor({ categorias: [] }), []), "Marque pelo menos uma categoria em O que fornece.");
  await rejeita(E.salvarFornecedor(db, gestor, fornecedor({ pix_tipo: "cpf", pix_chave: "123" }), []), "Chave PIX: CPF inválido.");
  await rejeita(E.salvarPatrocinador(db, gestor, patrocinador({ participacao: [] })), "Marque como participa dos eventos: patrocinador, expositor ou os dois.");
  await rejeita(E.salvarPatrocinador(db, gestor, patrocinador({ ramo: "" })), "Informe o ramo de atividade.");
  await rejeita(E.salvarCliente(db, gestor, cliente({ celular: "3133334444" })), "Celular inválido. Use DDD + 9 dígitos.");
  const id = await E.salvarPatrocinador(db, gestor, patrocinador());
  assert.equal(db.ler(`empresas/${id}`).ramo, "BEBIDAS ESPORTIVAS");
});

await caso("permissões por papel; busca pelo documento só para quem pode criar", async () => {
  const db = new FirestoreFalso();
  const so = ator({ "cadastros.clientes": ["ver"] });
  await rejeita(E.salvarCliente(db, so, cliente()), (e) => e instanceof SemPermissao && e.message === "Você não tem permissão para salvar clientes.");
  const id = await E.salvarCliente(db, gestor, cliente());
  assert.deepEqual(await E.buscarEmpresa(db, gestor, "cliente", "11.222.333/0001-81"), { situacao: "mesmo", id, nome: "ACME" });
  const outro = await E.buscarEmpresa(db, gestor, "fornecedor", "11222333000181");
  assert.equal(outro.situacao, "outro");
  assert.equal(outro.linha.razao_social, "ACME EVENTOS LTDA", "linha no formato da tela");
  assert.deepEqual(await E.buscarEmpresa(db, so, "fornecedor", "11222333000181"), { situacao: "novo" });
  assert.deepEqual(await E.buscarEmpresa(db, gestor, "cliente", "123"), { situacao: "novo" });
  await rejeita(E.listarEmpresas(db, so, "fornecedor"), (e) => e instanceof SemPermissao);
  assert.equal(await E.carregarEmpresa(db, gestor, "patrocinador", id), null, "sem o papel não abre");
});

await caso("eventos do cliente: mais recentes primeiro, sem excluídos; quem não vê Clientes não vê", async () => {
  const db = new FirestoreFalso();
  const id = await E.salvarCliente(db, gestor, cliente());
  db.semear("eventos/a", { nome: "CORRIDA A", clienteId: id, dataInicio: "2026-10-01", local: "BH" });
  db.semear("eventos/b", { nome: "CORRIDA B", clienteId: id, dataInicio: "2026-12-01", local: null });
  db.semear("eventos/c", { nome: "CORRIDA C", clienteId: id, dataInicio: "2026-11-01", excluidoEm: new Date() });
  db.semear("eventos/d", { nome: "SEM CLIENTE", clienteId: null, dataInicio: "2026-11-01" });
  const ev = await E.eventosDoCliente(db, gestor, id);
  assert.deepEqual(ev.map((e) => e.nome), ["CORRIDA B", "CORRIDA A"]);
  assert.equal((await E.eventosDoCliente(db, gestor)).length, 2);
  assert.deepEqual(await E.eventosDoCliente(db, ator({})), []);
});

await caso("linha para a tela: datas do Firestore viram texto (Timestamp não atravessa para o navegador)", () => {
  const ts = { toDate: () => new Date("2026-11-28T12:00:00Z"), _seconds: 1 };
  const l = E.docParaLinha("x1", { tipos: ["cliente"], tiposInativos: [], tipoPessoa: "pj", documento: "1", nome: "A", criadoEm: ts, atualizadoEm: new Date("2026-11-28T13:00:00Z"), excluidoEm: null });
  assert.equal(l.criado_em, "2026-11-28T12:00:00.000Z");
  assert.equal(l.atualizado_em, "2026-11-28T13:00:00.000Z");
  assert.equal(l.excluido_em, null);
  assert.equal(l.tipo_pessoa, "pj");
});

console.log(`${casos} casos passaram`);
