import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ESTADOS, TIPOS_ITEM, UNIDADES, type DadosItem, type ItemCatalogo, type ItemOferta, type TipoItem } from "../app/(painel)/cadastros/catalogoRegras.ts";
import { CATEGORIAS } from "../app/(painel)/cadastros/fornecedorRegras.ts";
import { ErroRegra, exigir, pode, SemPermissao, type Ator } from "./acesso.ts";
import { registrarLog } from "./auditoria.ts";
import { donoDe, normalizarNome, trocarUnico } from "./unicos.ts";
import { comRegra, idOpcional, marca, texto, validarEntrada } from "./entrada.ts";
import { z } from "zod";

/**
 * Catálogo de itens: 2.6 Serviços, 2.7 Mercadorias e 2.8 Equipamentos (spec 07), e a lista de itens na ficha
 * do fornecedor. Substitui a tabela item, padronizar_item, funcionalidade_item, catalogo_itens e salvar_item.
 * O nome não repete dentro do mesmo tipo (`unicos/item_<tipo>_*`). Item não é excluído: é inativado.
 */

type DocItem = {
  tipo: TipoItem;
  nome: string;
  categoria: string;
  unidade: string;
  descricao: string | null;
  ativo: boolean;
  proprio: boolean;
  alugado: boolean;
  qtdPropria: number | null;
  estado: string | null;
  patrimonio: string | null;
  localGuarda: string | null;
  fornecedoresQtd: number;
  criadoEm?: Date;
  atualizadoEm?: Date;
  excluidoEm?: unknown;
};

export const funcionalidadeDoItem = (tipo: string): string | null => TIPOS_ITEM[tipo as TipoItem]?.codigo ?? null;

const maiusc = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
const ou = (s: string) => s || null;

/** Lista do catálogo de um tipo, com quantos fornecedores oferecem cada item. */
export async function listarCatalogo(db: Firestore, ator: Ator | null, tipo: TipoItem): Promise<ItemCatalogo[]> {
  exigir(ator, TIPOS_ITEM[tipo].codigo, "ver");
  const s = await db.collection("itens").where("tipo", "==", tipo).get();
  return s.docs
    .map((d) => ({ id: d.id, x: d.data() as DocItem }))
    .filter(({ x }) => !x.excluidoEm)
    .map(({ id, x }) => ({
      id,
      nome: x.nome,
      categoria: x.categoria,
      unidade: x.unidade,
      descricao: x.descricao ?? "",
      ativo: x.ativo !== false,
      proprio: Boolean(x.proprio),
      alugado: Boolean(x.alugado),
      qtd_propria: x.qtdPropria ?? null,
      estado: x.estado ?? "",
      patrimonio: x.patrimonio ?? "",
      local_guarda: x.localGuarda ?? "",
      fornecedores: Number(x.fornecedoresQtd ?? 0),
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Ficha do fornecedor: todos os itens do catálogo e os que este fornecedor já marcou. */
export async function itensDoFornecedor(db: Firestore, ator: Ator | null, empresaId: string | null): Promise<{ itens: ItemOferta[]; marcados: string[] }> {
  exigir(ator, "cadastros.fornecedores", "ver");
  const [s, e] = await Promise.all([db.collection("itens").get(), empresaId ? db.collection("empresas").doc(empresaId).get() : Promise.resolve(null)]);
  const itens = s.docs
    .map((d) => ({ id: d.id, x: d.data() as DocItem }))
    .filter(({ x }) => !x.excluidoEm)
    .map(({ id, x }) => ({ id, tipo: x.tipo, nome: x.nome, categoria: x.categoria, ativo: x.ativo !== false }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  const marcados = ((e?.data() as { itensOferecidos?: string[] } | undefined)?.itensOferecidos ?? []) as string[];
  return { itens, marcados };
}

/** Mesma validação da tela. */
export function validarItem(d: DadosItem): string | null {
  const t = TIPOS_ITEM[d.tipo];
  if (!t) return "Escolha o tipo do item.";
  if (maiusc(d.nome).length < 2) return `Informe o nome do ${t.nome.toLowerCase()}.`;
  if (!CATEGORIAS.some((c) => c.v === d.categoria)) return "Escolha a categoria.";
  if (!UNIDADES.some((u) => u.v === d.unidade)) return "Escolha a unidade de cobrança.";
  if (d.tipo === "equipamento") {
    if (!d.proprio && !d.alugado) return "Marque a origem: próprio, alugado ou os dois.";
    if (d.proprio && !/^\d{1,6}$/.test(d.qtd_propria.trim())) return "Informe a quantidade própria.";
    if (d.proprio && d.estado && !ESTADOS.some((e) => e.v === d.estado)) return "Estado de conservação inválido.";
  }
  return null;
}

/** Entrada das telas 2.6 a 2.8 e do item novo na ficha do fornecedor (spec 07). */
export const itemSchema = comRegra(
  z.object({
    id: idOpcional(),
    tipo: z.enum(["servico", "mercadoria", "equipamento"], { error: "Escolha o tipo do item." }),
    nome: texto(),
    categoria: texto(),
    unidade: texto(),
    descricao: texto(),
    ativo: marca(),
    proprio: marca(),
    alugado: marca(),
    qtd_propria: texto(),
    estado: texto(),
    patrimonio: texto(),
    local_guarda: texto(),
  }),
  validarItem,
);

/**
 * Cria ou edita um item. Quem cadastra fornecedores também pode criar um item novo direto da ficha do
 * fornecedor ("Item que não está no catálogo"). Devolve o id e a mensagem da tela.
 */
export async function salvarItem(db: Firestore, ator: Ator | null, bruto: DadosItem, agora = new Date()): Promise<{ id: string; mensagem: string }> {
  if (!ator) throw new SemPermissao("Você não tem permissão para salvar este item.");
  // Formato primeiro; a regra completa roda de novo depois que o tipo gravado é conhecido.
  const entrada: DadosItem = validarEntrada(itemSchema, bruto);
  let tipo = entrada.tipo;
  if (entrada.id) {
    const s = await db.collection("itens").doc(entrada.id).get();
    const x = s.data() as DocItem | undefined;
    if (!x || x.excluidoEm) throw new ErroRegra("Item não encontrado.");
    tipo = x.tipo; // o tipo não muda depois de criado
  }
  const d = { ...entrada, tipo };
  const func = funcionalidadeDoItem(tipo);
  if (!func) throw new ErroRegra("Escolha o tipo do item.");
  let ok = pode(ator, func, d.id ? "editar" : "criar");
  if (!ok && !d.id) ok = pode(ator, "cadastros.fornecedores", "editar") || pode(ator, "cadastros.fornecedores", "criar");
  if (!ok) throw new SemPermissao("Você não tem permissão para salvar este item.");
  const erro = validarItem(d);
  if (erro) throw new ErroRegra(erro);

  const equip = tipo === "equipamento";
  const proprio = equip && d.proprio;
  const nome = maiusc(d.nome);
  const chave = normalizarNome(nome);
  const rotulo = tipo === "servico" ? "serviço" : tipo;
  const dados = {
    tipo,
    nome,
    categoria: d.categoria,
    unidade: d.unidade,
    descricao: ou(maiusc(d.descricao)),
    ativo: d.ativo,
    proprio,
    alugado: equip && d.alugado,
    qtdPropria: proprio ? Number(d.qtd_propria.trim()) : null,
    estado: proprio ? ou(d.estado) : null,
    patrimonio: proprio ? ou(maiusc(d.patrimonio)) : null,
    localGuarda: proprio ? ou(maiusc(d.local_guarda)) : null,
    atualizadoEm: agora,
  };
  const id = d.id ?? randomUUID();
  const ref = db.collection("itens").doc(id);
  await db.runTransaction(async (tx) => {
    const atualSnap = d.id ? await tx.get(ref) : null;
    const nomeAntigo = atualSnap?.exists ? normalizarNome((atualSnap.data() as DocItem).nome) : null;
    if (nomeAntigo !== chave) {
      const dono = await donoDe(tx, db, `item_${tipo}`, chave);
      if (dono && dono.id !== id) throw new ErroRegra(`Esse ${rotulo} já está no catálogo.`);
    }
    if (d.id) tx.update(ref, dados);
    else tx.create(ref, { ...dados, fornecedoresQtd: 0, criadoEm: agora, excluidoEm: null });
    trocarUnico(tx, db, `item_${tipo}`, nomeAntigo, chave, { colecao: "itens", id }, agora);
    registrarLog(tx, db, ator.uid, `${tipo}.${d.id ? "editar" : "criar"}`, "item", id, { nome, categoria: d.categoria, ativo: d.ativo }, agora);
  });
  const genero = tipo === "servico" || tipo === "equipamento" ? "o" : "a";
  return { id, mensagem: `${TIPOS_ITEM[tipo].nome} ${nome} salv${genero}.` };
}
