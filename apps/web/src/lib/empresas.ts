import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { cnpjOk, CLIENTE_VAZIO, fixoOk, type DadosCliente } from "../app/(painel)/cadastros/clienteRegras.ts";
import { CATEGORIAS, CONTA_TIPOS, FORNECEDOR_VAZIO, MEIOS_PAGAMENTO, PIX_TIPOS, type DadosFornecedor } from "../app/(painel)/cadastros/fornecedorRegras.ts";
import { PARTICIPACOES, PATROCINADOR_VAZIO, type DadosPatrocinador } from "../app/(painel)/cadastros/patrocinadorRegras.ts";
import { cpfOk } from "../app/(painel)/plataforma/usuarioRegras.ts";
import { ErroRegra, exigir, pode, type Ator } from "./acesso.ts";
import { registrarLog } from "./auditoria.ts";
import { chaveUnica, donoDe, trocarUnico } from "./unicos.ts";
import { celularOk, EMAIL_RE } from "./validation.ts";
import { comRegra, idOpcional, lista, marca, texto, validarEntrada } from "./entrada.ts";
import { z } from "zod";

/**
 * Cadastro único de empresas (telas 2.2 Clientes, 2.3 Fornecedores, 2.4 Patrocinadores; specs 05, 06, 08).
 * Uma empresa por CNPJ/CPF (`unicos/documento_*`); a mesma empresa pode ter vários papéis e a situação
 * (ativo/inativo) é por papel. Salvar por uma tela só grava os campos daquela tela.
 * Substitui a tabela empresa, fornecedor_item, padronizar_empresa e as funções salvar_empresa,
 * salvar_cliente, salvar_fornecedor, salvar_patrocinador, empresa_por_documento e eventos_do_cliente.
 */

export type Papel = "cliente" | "fornecedor" | "patrocinador";
export const FUNC_PAPEL: Record<Papel, string> = {
  cliente: "cadastros.clientes",
  fornecedor: "cadastros.fornecedores",
  patrocinador: "cadastros.patrocinadores",
};
const PLURAL: Record<Papel, string> = { cliente: "clientes", fornecedor: "fornecedores", patrocinador: "patrocinadores" };

/** Documento de `empresas/{id}`: os campos das telas em camelCase, mais papéis e situação por papel. */
export type DocEmpresa = Record<string, unknown> & {
  tipos: string[];
  tiposInativos: string[];
  tipoPessoa: "pj" | "pf";
  documento: string;
  nome: string;
  itensOferecidos?: string[];
  excluidoEm?: unknown;
};

const paraCamel = (k: string) => k.replace(/_([a-z])/g, (_m, c: string) => c.toUpperCase());
const paraSnake = (k: string) => k.replace(/[A-Z]/g, (c) => `_${c.toLowerCase()}`);

/** Documento do Firestore no formato das telas (snake_case, como as linhas do Postgres). */
export function docParaLinha(id: string, d: DocEmpresa): Record<string, unknown> {
  const linha: Record<string, unknown> = { id };
  for (const [k, v] of Object.entries(d)) linha[paraSnake(k)] = paraTela(v);
  return linha;
}

/**
 * Datas viram texto ISO: o Timestamp do Firestore é uma classe e não atravessa a fronteira servidor/navegador
 * do Next (a busca pelo CNPJ quebrava ao aproveitar os dados de outro papel).
 */
function paraTela(v: unknown): unknown {
  if (v instanceof Date) return v.toISOString();
  if (v && typeof v === "object" && typeof (v as { toDate?: unknown }).toDate === "function") return (v as { toDate: () => Date }).toDate().toISOString();
  return v;
}

// ---------------------------------------------------------------- padronização e validação

const so = (s: unknown) => String(s ?? "").replace(/\D/g, "");
const colapsar = (s: unknown) => String(s ?? "").trim().replace(/\s+/g, " ");
const maiusc = (s: unknown) => colapsar(s).toLocaleUpperCase("pt-BR");
const maiuscSimples = (s: unknown) => String(s ?? "").trim().toLocaleUpperCase("pt-BR");

/** Mesma padronização do antigo gatilho padronizar_empresa: caixa alta, e-mail minúsculo, só dígitos. */
export function padronizar(d: Record<string, unknown>): Record<string, unknown> {
  const r: Record<string, unknown> = { ...d };
  const aplicar = (campos: string[], f: (v: unknown) => string) => {
    for (const c of campos) if (c in r) r[c] = f(r[c]);
  };
  aplicar(["nome", "razao_social", "contato_nome", "titular_nome", "ramo"], maiusc);
  aplicar(
    ["contato_cargo", "logradouro", "numero", "complemento", "bairro", "cidade", "uf", "inscricao_estadual", "descricao_servicos", "banco", "agencia", "conta", "descricao_comercial"],
    maiuscSimples,
  );
  aplicar(["email", "email_financeiro"], (v) => String(v ?? "").trim().toLowerCase());
  aplicar(["documento", "celular", "telefone", "cep"], so);
  aplicar(["site", "observacoes"], (v) => String(v ?? "").trim());
  if ("pix_chave" in r) {
    const t = String(r.pix_tipo ?? "");
    const k = String(r.pix_chave ?? "");
    r.pix_chave = ["cnpj", "cpf", "celular"].includes(t) ? so(k) : t === "email" ? k.trim().toLowerCase() : k.trim();
    if (!r.pix_chave) r.pix_tipo = "";
  }
  return r;
}

function validarComum(d: { tipo_pessoa: string; documento: string; razao_social: string; nome: string }): string | null {
  const pj = d.tipo_pessoa === "pj";
  if (d.tipo_pessoa !== "pj" && d.tipo_pessoa !== "pf") return "Escolha o tipo de pessoa.";
  if (pj ? !cnpjOk(d.documento) : !cpfOk(d.documento)) return pj ? "CNPJ inválido." : "CPF inválido.";
  if (d.razao_social.trim().length < 3) return pj ? "Informe a razão social." : "Informe o nome completo.";
  if (d.nome.trim().length < 2) return "Informe o nome fantasia.";
  return null;
}

function validarContato(d: { contato_nome: string; email: string; celular: string; telefone: string; cep: string }): string | null {
  if (d.contato_nome.trim().length < 3) return "Informe o nome do contato.";
  if (!EMAIL_RE.test(d.email.trim())) return "Informe um e-mail válido para o contato.";
  if (!celularOk(d.celular)) return "Celular inválido. Use DDD + 9 dígitos.";
  if (d.telefone && !fixoOk(d.telefone)) return "Telefone fixo inválido. Use DDD + 8 dígitos.";
  if (d.cep && so(d.cep).length !== 8) return "CEP inválido. Use 8 dígitos.";
  return null;
}

export function validarCliente(d: DadosCliente): string | null {
  return (
    validarComum(d) ??
    validarContato(d) ??
    (d.email_financeiro.trim() && !EMAIL_RE.test(d.email_financeiro.trim()) ? "E-mail financeiro inválido." : null)
  );
}

export function validarFornecedor(d: DadosFornecedor): string | null {
  const comum = validarComum(d);
  if (comum) return comum;
  if (!d.categorias.length) return "Marque pelo menos uma categoria em O que fornece.";
  if (d.categorias.some((c) => !CATEGORIAS.some((x) => x.v === c))) return "Categoria inválida.";
  const contato = validarContato(d);
  if (contato) return contato;
  if (d.meios_pagamento.some((m) => !MEIOS_PAGAMENTO.some((x) => x.v === m))) return "Meio de pagamento inválido.";
  if (d.pix_tipo && !PIX_TIPOS.some((x) => x.v === d.pix_tipo)) return "Tipo de chave PIX inválido.";
  if (d.pix_chave.trim() && !d.pix_tipo) return "Escolha o tipo da chave PIX.";
  if (d.pix_tipo && d.pix_chave.trim()) {
    const k = d.pix_chave.trim();
    if (d.pix_tipo === "cnpj" && !cnpjOk(k)) return "Chave PIX: CNPJ inválido.";
    if (d.pix_tipo === "cpf" && !cpfOk(k)) return "Chave PIX: CPF inválido.";
    if (d.pix_tipo === "email" && !EMAIL_RE.test(k)) return "Chave PIX: e-mail inválido.";
    if (d.pix_tipo === "celular" && !celularOk(k)) return "Chave PIX: celular inválido.";
  }
  if (d.conta_tipo && !CONTA_TIPOS.some((x) => x.v === d.conta_tipo)) return "Tipo de conta inválido.";
  return null;
}

export function validarPatrocinador(d: DadosPatrocinador): string | null {
  const comum = validarComum(d);
  if (comum) return comum;
  if (!d.participacao.length) return "Marque como participa dos eventos: patrocinador, expositor ou os dois.";
  if (d.participacao.some((p) => !PARTICIPACOES.some((x) => x.v === p))) return "Participação inválida.";
  if (d.ramo.trim().length < 2) return "Informe o ramo de atividade.";
  return validarContato(d) ?? (d.email_financeiro.trim() && !EMAIL_RE.test(d.email_financeiro.trim()) ? "E-mail do financeiro inválido." : null);
}

/** Campos que cada tela grava (as demais ficam como estão: cadastro único). */
const CAMPOS: Record<Papel, string[]> = {
  cliente: Object.keys(CLIENTE_VAZIO),
  fornecedor: Object.keys(FORNECEDOR_VAZIO),
  patrocinador: Object.keys(PATROCINADOR_VAZIO),
};
const CONTROLE = ["id", "ativo", "tipo_pessoa", "documento"];
const LISTAS = ["categorias", "meios_pagamento", "participacao"];

// ---------------------------------------------------------------- gravação

/**
 * Cria ou edita uma empresa no papel pedido, numa transação: cadastro único pelo CNPJ/CPF, só os campos
 * da tela, situação por papel, itens oferecidos (fornecedor) com a contagem desnormalizada nos itens, log.
 */
export async function salvarEmpresa(
  db: Firestore,
  ator: Ator | null,
  papel: Papel,
  entrada: Record<string, unknown> & { id?: string; ativo: boolean; tipo_pessoa: string; documento: string; nome: string },
  itens?: string[],
  agora = new Date(),
): Promise<string> {
  const id = entrada.id || null;
  exigir(ator, FUNC_PAPEL[papel], id ? "editar" : "criar", `Você não tem permissão para salvar ${PLURAL[papel]}.`);
  const d = padronizar(entrada);
  const tipoPessoa = String(d.tipo_pessoa);
  const documento = String(d.documento);
  const rotulo = tipoPessoa === "pj" ? "CNPJ" : "CPF";
  if (documento.length !== (tipoPessoa === "pj" ? 14 : 11)) throw new ErroRegra(`Informe o ${rotulo} completo.`);
  if (!String(d.nome)) throw new ErroRegra("Informe o nome fantasia.");

  return db.runTransaction(async (tx) => {
    // ---- leituras (todas antes das gravações)
    const dono = await donoDe(tx, db, "documento", documento);
    const refAtual = id ? db.collection("empresas").doc(id) : null;
    const atualSnap = refAtual ? await tx.get(refAtual) : null;
    if (refAtual && (!atualSnap?.exists || (atualSnap.data() as DocEmpresa).excluidoEm)) throw new ErroRegra("Cadastro não encontrado.");
    let alvoId = id;
    let alvo = atualSnap?.exists ? (atualSnap.data() as DocEmpresa) : null;
    let cadastroUnico = false;
    if (dono && dono.id !== id) {
      const outroSnap = await tx.get(db.collection("empresas").doc(dono.id));
      const outro = outroSnap.data() as DocEmpresa | undefined;
      if (outro && (outro.tipos.includes(papel) || id)) throw new ErroRegra(`Esse ${rotulo} já está no cadastro de ${outro.nome}.`);
      if (outro) {
        alvoId = dono.id;
        alvo = outro;
        cadastroUnico = true;
      }
    }
    // Itens oferecidos (só fornecedor): lê os itens pedidos e os que já estavam marcados.
    const antes = new Set(alvo?.itensOferecidos ?? []);
    const pedidos = itens ? [...new Set(itens)] : [];
    const idsItens = [...new Set([...pedidos, ...antes])];
    const docsItens = itens ? await Promise.all(idsItens.map((i) => tx.get(db.collection("itens").doc(i)))) : [];

    // ---- montagem
    const novo = !alvoId;
    const ref = db.collection("empresas").doc(alvoId ?? randomUUID());
    const campos: Record<string, unknown> = {};
    for (const k of CAMPOS[papel]) {
      if (CONTROLE.includes(k) || !(k in d)) continue;
      const v = d[k];
      campos[paraCamel(k)] = LISTAS.includes(k) ? (Array.isArray(v) ? v : []) : v === "" || v === undefined ? null : v;
    }
    if (tipoPessoa !== "pj") campos.inscricaoEstadual = null;
    const tipos = alvo ? (alvo.tipos.includes(papel) ? alvo.tipos : [...alvo.tipos, papel]) : [papel];
    const inativos0 = alvo?.tiposInativos ?? [];
    const tiposInativos = entrada.ativo ? inativos0.filter((t) => t !== papel) : inativos0.includes(papel) ? inativos0 : [...inativos0, papel];

    let itensDepois: string[] | undefined;
    if (itens) {
      const categorias = (campos.categorias as string[] | undefined) ?? ((alvo?.categorias as string[] | undefined) ?? []);
      itensDepois = pedidos.filter((i) => {
        const s = docsItens[idsItens.indexOf(i)];
        const it = s?.data() as { categoria?: string; excluidoEm?: unknown } | undefined;
        return s?.exists && it && !it.excluidoEm && categorias.includes(it.categoria ?? "");
      });
      campos.itensOferecidos = itensDepois;
    }

    // ---- gravações
    const comum = { ...campos, tipos, tiposInativos, tipoPessoa, documento, atualizadoEm: agora };
    if (novo) tx.create(ref, { ...comum, itensOferecidos: campos.itensOferecidos ?? [], criadoEm: agora, excluidoEm: null });
    else tx.update(ref, comum);
    const antigo = !novo && !cadastroUnico ? (alvo?.documento ?? null) : documento;
    trocarUnico(tx, db, "documento", novo ? null : antigo, documento, { colecao: "empresas", id: ref.id }, agora);
    registrarLog(tx, db, ator.uid, `${papel}.${id ? "editar" : "criar"}`, "empresa", ref.id, { nome: d.nome, documento, ativo: entrada.ativo, cadastroUnico }, agora);

    if (itensDepois) {
      const depois = new Set(itensDepois);
      const entraram = itensDepois.filter((i) => !antes.has(i));
      const sairam = [...antes].filter((i) => !depois.has(i));
      for (const i of [...entraram, ...sairam]) {
        const s = docsItens[idsItens.indexOf(i)];
        if (!s?.exists) continue;
        const qtd = Number((s.data() as { fornecedoresQtd?: number }).fornecedoresQtd ?? 0) + (depois.has(i) ? 1 : -1);
        tx.update(s.ref, { fornecedoresQtd: Math.max(0, qtd) });
      }
      if (entraram.length || sairam.length)
        registrarLog(tx, db, ator.uid, "fornecedor.itens", "empresa", ref.id, { nome: d.nome, itens: itensDepois, incluidos: entraram.length, retirados: sairam.length }, agora);
    }
    return ref.id;
  });
}

// ---------------------------------------------------------------- leituras

export type BuscaEmpresa =
  | { situacao: "novo" }
  | { situacao: "mesmo"; id: string; nome: string }
  | { situacao: "outro"; nome: string; papeis: string[]; linha: Record<string, unknown> };

/** Ao digitar o CNPJ/CPF num cadastro novo: já existe neste papel, em outro papel (aproveita os dados) ou é novo. */
export async function buscarEmpresa(db: Firestore, ator: Ator | null, papel: Papel, documento: string): Promise<BuscaEmpresa> {
  const doc = so(documento);
  if ((doc.length !== 11 && doc.length !== 14) || !pode(ator, FUNC_PAPEL[papel], "criar")) return { situacao: "novo" };
  const dono = await db.collection("unicos").doc(chaveUnica("documento", doc)).get();
  if (!dono.exists) return { situacao: "novo" };
  const id = (dono.data() as { id: string }).id;
  const s = await db.collection("empresas").doc(id).get();
  const e = s.data() as DocEmpresa | undefined;
  if (!e || e.excluidoEm) return { situacao: "novo" };
  if (e.tipos.includes(papel)) return { situacao: "mesmo", id, nome: e.nome };
  return { situacao: "outro", nome: e.nome, papeis: e.tipos, linha: docParaLinha(id, e) };
}

/** Empresas de um papel, não excluídas, no formato das telas. */
export type LinhaEmpresa = Record<string, unknown> & { id: string; nome: string; ativo: boolean; tipos: string[] };

export async function listarEmpresas(db: Firestore, ator: Ator | null, papel: Papel): Promise<LinhaEmpresa[]> {
  exigir(ator, FUNC_PAPEL[papel], "ver");
  const s = await db.collection("empresas").where("tipos", "array-contains", papel).get();
  return s.docs
    .map((x) => ({ id: x.id, e: x.data() as DocEmpresa }))
    .filter(({ e }) => !e.excluidoEm)
    .map(({ id, e }) => ({ ...docParaLinha(id, e), id, nome: e.nome, ativo: !(e.tiposInativos ?? []).includes(papel), tipos: e.tipos }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Uma empresa no papel pedido (null se não existir, foi excluída ou não tem esse papel). */
export async function carregarEmpresa(db: Firestore, ator: Ator | null, papel: Papel, id: string): Promise<(Record<string, unknown> & { ativo: boolean; tipos: string[] }) | null> {
  exigir(ator, FUNC_PAPEL[papel], "ver");
  const s = await db.collection("empresas").doc(id).get();
  const e = s.data() as DocEmpresa | undefined;
  if (!e || e.excluidoEm || !e.tipos.includes(papel)) return null;
  return { ...docParaLinha(id, e), ativo: !(e.tiposInativos ?? []).includes(papel), tipos: e.tipos };
}

export { eventosDoCliente } from "./eventos.ts";

// ---------------------------------------------------------------- por tela

const empresaBase = {
  id: idOpcional(),
  tipo_pessoa: z.enum(["pj", "pf"], { error: "Escolha o tipo de pessoa." }),
  documento: texto(),
  razao_social: texto(),
  nome: texto(),
  inscricao_estadual: texto(),
  ativo: marca(),
  contato_nome: texto(),
  contato_cargo: texto(),
  email: texto(),
  celular: texto(),
  telefone: texto(),
  cep: texto(),
  logradouro: texto(),
  numero: texto(),
  complemento: texto(),
  bairro: texto(),
  cidade: texto(),
  uf: texto(),
  observacoes: texto(),
};

/** Entradas das telas 2.2, 2.3 e 2.4 (formato e regras dos specs 05, 06 e 08). Campos a mais são descartados. */
export const clienteSchema = comRegra(z.object({ ...empresaBase, email_financeiro: texto() }), validarCliente);
export const fornecedorSchema = comRegra(
  z.object({
    ...empresaBase,
    categorias: lista(),
    descricao_servicos: texto(),
    site: texto(),
    meios_pagamento: lista(),
    pix_tipo: texto(),
    pix_chave: texto(),
    banco: texto(),
    agencia: texto(),
    conta: texto(),
    conta_tipo: texto(),
    titular_nome: texto(),
  }),
  validarFornecedor,
);
export const patrocinadorSchema = comRegra(
  z.object({ ...empresaBase, participacao: lista(), ramo: texto(), descricao_comercial: texto(), site: texto(), email_financeiro: texto() }),
  validarPatrocinador,
);

const ID_ITEM = /^[A-Za-z0-9_-]{6,128}$/;

function conferir(ator: Ator | null, papel: Papel, bruto: unknown): asserts ator is Ator {
  const novo = !(bruto as { id?: unknown } | null)?.id;
  exigir(ator, FUNC_PAPEL[papel], novo ? "criar" : "editar", `Você não tem permissão para salvar ${PLURAL[papel]}.`);
}

/** 2.2 Clientes. Devolve o id. */
export async function salvarCliente(db: Firestore, ator: Ator | null, bruto: DadosCliente, agora = new Date()) {
  conferir(ator, "cliente", bruto);
  return salvarEmpresa(db, ator, "cliente", validarEntrada(clienteSchema, bruto), undefined, agora);
}

/** 2.3 Fornecedores, com os itens do catálogo que oferece (só os das categorias marcadas ficam). */
export async function salvarFornecedor(db: Firestore, ator: Ator | null, bruto: DadosFornecedor, itens: string[], agora = new Date()) {
  conferir(ator, "fornecedor", bruto);
  const d = validarEntrada(fornecedorSchema, bruto);
  if (!Array.isArray(itens) || itens.some((i) => typeof i !== "string" || !ID_ITEM.test(i))) throw new ErroRegra("Lista de itens inválida.");
  return salvarEmpresa(db, ator, "fornecedor", d, itens, agora);
}

/** 2.4 Patrocinadores. */
export async function salvarPatrocinador(db: Firestore, ator: Ator | null, bruto: DadosPatrocinador, agora = new Date()) {
  conferir(ator, "patrocinador", bruto);
  return salvarEmpresa(db, ator, "patrocinador", validarEntrada(patrocinadorSchema, bruto), undefined, agora);
}
