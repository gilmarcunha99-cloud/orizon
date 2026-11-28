import { randomUUID } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ErroRegra, exigirAdmin, type Ator } from "./acesso.ts";
import { registrarLog } from "./auditoria.ts";
import { ACOES, FUNCIONALIDADES, MODULOS, ehPlataforma } from "./funcionalidades.ts";
import { chaveUnica, donoDe, normalizarNome, trocarUnico } from "./unicos.ts";
import { idOpcional, lista, marca, texto, validarEntrada } from "./entrada.ts";
import { z } from "zod";

/**
 * Telas 1.3 Perfis, 1.4 Sub-Tipo e 1.5 Permissões (spec 03). Só o Admin grava.
 * Substitui as tabelas perfil, subtipo e permissao, o trigger proteger_perfil_sistema e salvar_permissoes.
 */

export const PARTICIPACOES = ["permanente", "eventual", "nao_se_aplica"] as const;
export type Participacao = (typeof PARTICIPACOES)[number];

export type Perfil = {
  codigo: string;
  nome: string;
  descricao: string;
  participacao: Participacao;
  sistema: boolean;
  ativo: boolean;
  usuarios: number;
  subtipos: number;
};
export type Subtipo = { id: string; perfil: string; nome: string; ativo: boolean; usuarios: number };
export type Func = { codigo: string; modulo: string; nome: string; num: string };

type DocPerfil = {
  nome: string;
  descricao: string;
  participacao: Participacao;
  sistema: boolean;
  ativo: boolean;
  ordem: number;
  permissoes?: Record<string, string[]>;
};

const contar = async (db: Firestore, campo: string, valor: string) =>
  (await db.collection("usuarios").where(campo, "==", valor).count().get()).data().count;

// ---------------------------------------------------------------- leituras

/** Lista de perfis com quantos usuários e sub-tipos cada um tem. Qualquer pessoa logada lê (o 2.1 usa). */
export async function listarPerfis(db: Firestore): Promise<Perfil[]> {
  const [p, st] = await Promise.all([db.collection("perfis").get(), db.collection("subtipos").get()]);
  const subs = st.docs.map((d) => (d.data() as { perfil: string }).perfil);
  const lista = await Promise.all(
    p.docs.map(async (d) => {
      const x = d.data() as DocPerfil;
      return {
        codigo: d.id,
        nome: x.nome,
        descricao: x.descricao ?? "",
        participacao: x.participacao,
        sistema: Boolean(x.sistema),
        ativo: x.ativo !== false,
        usuarios: await contar(db, "perfil", d.id),
        subtipos: subs.filter((s) => s === d.id).length,
        ordem: x.ordem ?? 100,
      };
    }),
  );
  lista.sort((a, b) => a.ordem - b.ordem || a.nome.localeCompare(b.nome, "pt-BR"));
  return lista.map((r) => ({
    codigo: r.codigo,
    nome: r.nome,
    descricao: r.descricao,
    participacao: r.participacao,
    sistema: r.sistema,
    ativo: r.ativo,
    usuarios: r.usuarios,
    subtipos: r.subtipos,
  }));
}

export async function listarSubtipos(db: Firestore): Promise<Subtipo[]> {
  const s = await db.collection("subtipos").get();
  const lista = await Promise.all(
    s.docs.map(async (d) => {
      const x = d.data() as { perfil: string; nome: string; ativo?: boolean };
      return { id: d.id, perfil: x.perfil, nome: x.nome, ativo: x.ativo !== false, usuarios: await contar(db, "subtipoId", d.id) };
    }),
  );
  return lista.sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

/** Matriz da tela 1.5: funcionalidades fora da Plataforma, com a numeração do menu, e as permissões de cada perfil. */
export async function carregarMatriz(db: Firestore): Promise<{ funcs: Func[]; permissoes: Record<string, string[]> }> {
  const funcs: Func[] = [];
  MODULOS.forEach((m, mi) => {
    FUNCIONALIDADES.filter((f) => f.modulo === m.nome).forEach((f, fi) => {
      if (m.nome !== "Plataforma") funcs.push({ codigo: f.codigo, modulo: m.nome, nome: f.nome, num: `${mi + 1}.${fi + 1}` });
    });
  });
  const permissoes: Record<string, string[]> = {};
  for (const d of (await db.collection("perfis").get()).docs) {
    const mapa = (d.data() as DocPerfil).permissoes ?? {};
    const itens = Object.entries(mapa).flatMap(([f, acoes]) => acoes.map((a) => `${f}:${a}`));
    if (itens.length) permissoes[d.id] = itens;
  }
  return { funcs, permissoes };
}

// ---------------------------------------------------------------- 1.3 Perfis

export type DadosPerfil = {
  codigo?: string;
  nome: string;
  descricao: string;
  participacao: Participacao;
  ativo: boolean;
  copiarDe?: string;
};

/** Entradas das telas 1.3, 1.4 e 1.5 (spec 03). */
export const perfilSchema = z.object({
  codigo: idOpcional(),
  nome: texto(),
  descricao: texto(),
  participacao: z.enum(PARTICIPACOES, { error: "Escolha Permanente, Eventual ou Não se aplica." }),
  ativo: marca(),
  copiarDe: idOpcional(),
});
export const subtipoSchema = z.object({ id: idOpcional(), perfil: texto(), nome: texto(), ativo: marca() });
export const permissoesSchema = z.object({ perfil: texto(), itens: lista() });

/** Código interno de um perfil livre, a partir do nome (sem acento, minúsculo, com _). */
export function codigoDoNome(nome: string): string {
  const base = nome
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 30);
  return base.length >= 2 ? base : `perfil_${base}`;
}

/** Cria ou edita um perfil. Devolve a mensagem de sucesso. */
export async function salvarPerfil(db: Firestore, ator: Ator | null, bruto: DadosPerfil, agora = new Date()): Promise<string> {
  exigirAdmin(ator);
  const d: DadosPerfil = validarEntrada(perfilSchema, bruto);
  const nome = d.nome.trim().replace(/\s+/g, " ");
  const descricao = d.descricao.trim();
  if (nome.length < 2 || nome.length > 60) throw new ErroRegra("Informe um nome com 2 a 60 letras.");
  if (descricao.length > 300) throw new ErroRegra("A descrição pode ter até 300 letras.");
  if (!PARTICIPACOES.includes(d.participacao)) throw new ErroRegra("Escolha Permanente, Eventual ou Não se aplica.");
  const chaveNome = normalizarNome(nome);

  if (d.codigo) {
    const codigo = d.codigo;
    if (!d.ativo && codigo === "admin") throw new ErroRegra("O perfil Admin não pode ser inativado.");
    if (!d.ativo && (await contar(db, "perfil", codigo)) > 0)
      throw new ErroRegra("Não dá para inativar um perfil que ainda tem usuários. Tire o perfil desses usuários antes.");
    const ref = db.collection("perfis").doc(codigo);
    await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) throw new ErroRegra("Perfil não encontrado.");
      const atual = s.data() as DocPerfil;
      const chaveAntiga = normalizarNome(atual.nome);
      if (chaveAntiga !== chaveNome) {
        const dono = await donoDe(tx, db, "perfil_nome", chaveNome);
        if (dono && dono.id !== codigo) throw new ErroRegra("Já existe um perfil com esse nome.");
      }
      tx.update(ref, { nome, descricao, participacao: d.participacao, ativo: d.ativo, atualizadoEm: agora });
      trocarUnico(tx, db, "perfil_nome", chaveAntiga, chaveNome, { colecao: "perfis", id: codigo }, agora);
      registrarLog(tx, db, ator.uid, "perfil.editar", "perfil", codigo, { nome, descricao, participacao: d.participacao, ativo: d.ativo }, agora);
    });
    return `Perfil ${nome} salvo.`;
  }

  // Perfil novo: escolhe um código livre (fotografo, fotografo_2...).
  const base = codigoDoNome(nome);
  let codigo = base;
  for (let i = 2; (await db.collection("perfis").doc(codigo).get()).exists; i++) codigo = `${base}_${i}`;
  await db.runTransaction(async (tx) => {
    const dono = await donoDe(tx, db, "perfil_nome", chaveNome);
    if (dono) throw new ErroRegra("Já existe um perfil com esse nome.");
    let permissoes: Record<string, string[]> = {};
    if (d.copiarDe && d.copiarDe !== "admin") {
      const origem = await tx.get(db.collection("perfis").doc(d.copiarDe));
      permissoes = ((origem.data() as DocPerfil | undefined)?.permissoes ?? {}) as Record<string, string[]>;
    }
    const doc: DocPerfil & { criadoEm: Date; atualizadoEm: Date } = {
      nome,
      descricao,
      participacao: d.participacao,
      sistema: false,
      ativo: d.ativo,
      ordem: 100,
      permissoes,
      criadoEm: agora,
      atualizadoEm: agora,
    };
    tx.create(db.collection("perfis").doc(codigo), doc);
    trocarUnico(tx, db, "perfil_nome", null, chaveNome, { colecao: "perfis", id: codigo }, agora);
    registrarLog(tx, db, ator.uid, "perfil.criar", "perfil", codigo, { nome, descricao, participacao: d.participacao, copiarDe: d.copiarDe ?? null }, agora);
  });
  return `Perfil ${nome} criado.`;
}

export async function excluirPerfil(db: Firestore, ator: Ator | null, codigo: string, agora = new Date()): Promise<string> {
  exigirAdmin(ator);
  const ref = db.collection("perfis").doc(codigo);
  const s = await ref.get();
  if (!s.exists) throw new ErroRegra("Perfil não encontrado.");
  const p = s.data() as DocPerfil;
  if (p.sistema) throw new ErroRegra("Perfil do sistema não pode ser excluído.");
  if ((await contar(db, "perfil", codigo)) > 0) throw new ErroRegra("Esse perfil ainda tem usuários. Tire o perfil deles antes de excluir.");
  if (!(await db.collection("subtipos").where("perfil", "==", codigo).limit(1).get()).empty)
    throw new ErroRegra("Esse perfil tem sub-tipos. Exclua ou mude os sub-tipos em 1.4 antes.");
  if (!(await db.collectionGroup("papeis").where("perfil", "==", codigo).limit(1).get()).empty)
    throw new ErroRegra("Esse perfil já foi usado em eventos e não pode ser excluído. Você pode inativá-lo.");
  const lote = db.batch();
  lote.delete(ref);
  lote.delete(db.collection("unicos").doc(chaveUnica("perfil_nome", normalizarNome(p.nome))));
  registrarLog(lote, db, ator.uid, "perfil.excluir", "perfil", codigo, { nome: p.nome }, agora);
  await lote.commit();
  return `Perfil ${p.nome} excluído.`;
}

// ---------------------------------------------------------------- 1.4 Sub-Tipo

export type DadosSubtipo = { id?: string; perfil: string; nome: string; ativo: boolean };

export async function salvarSubtipo(db: Firestore, ator: Ator | null, bruto: DadosSubtipo, agora = new Date()): Promise<string> {
  exigirAdmin(ator);
  const d: DadosSubtipo = validarEntrada(subtipoSchema, bruto);
  const nome = d.nome.trim().replace(/\s+/g, " ");
  if (!d.perfil) throw new ErroRegra("Escolha o perfil. Não existe sub-tipo sem perfil.");
  if (nome.length < 2 || nome.length > 60) throw new ErroRegra("Informe um nome com 2 a 60 letras.");
  if (!(await db.collection("perfis").doc(d.perfil).get()).exists) throw new ErroRegra("Perfil não encontrado.");
  const chave = normalizarNome(nome);

  if (d.id) {
    const id = d.id;
    const ref = db.collection("subtipos").doc(id);
    const antes = await ref.get();
    if (!antes.exists) throw new ErroRegra("Sub-tipo não encontrado.");
    const atual = antes.data() as { perfil: string; nome: string };
    if (atual.perfil !== d.perfil && (await contar(db, "subtipoId", id)) > 0)
      throw new ErroRegra("Esse sub-tipo já está em uso e não pode mudar de perfil.");
    await db.runTransaction(async (tx) => {
      const tipoNovo = `subtipo_${d.perfil}`;
      const tipoAntigo = `subtipo_${atual.perfil}`;
      const mudou = tipoNovo !== tipoAntigo || normalizarNome(atual.nome) !== chave;
      if (mudou) {
        const dono = await donoDe(tx, db, tipoNovo, chave);
        if (dono && dono.id !== id) throw new ErroRegra("Já existe um sub-tipo com esse nome nesse perfil.");
      }
      tx.update(ref, { perfil: d.perfil, nome, ativo: d.ativo });
      if (mudou) {
        tx.delete(db.collection("unicos").doc(chaveUnica(tipoAntigo, normalizarNome(atual.nome))));
        trocarUnico(tx, db, tipoNovo, null, chave, { colecao: "subtipos", id }, agora);
      }
      registrarLog(tx, db, ator.uid, "subtipo.editar", "subtipo", id, { perfil: d.perfil, nome, ativo: d.ativo }, agora);
    });
    return `Sub-tipo ${nome} salvo.`;
  }

  const id = randomUUID();
  await db.runTransaction(async (tx) => {
    if (await donoDe(tx, db, `subtipo_${d.perfil}`, chave)) throw new ErroRegra("Já existe um sub-tipo com esse nome nesse perfil.");
    tx.create(db.collection("subtipos").doc(id), { perfil: d.perfil, nome, ativo: d.ativo, criadoEm: agora });
    trocarUnico(tx, db, `subtipo_${d.perfil}`, null, chave, { colecao: "subtipos", id }, agora);
    registrarLog(tx, db, ator.uid, "subtipo.criar", "subtipo", id, { perfil: d.perfil, nome, ativo: d.ativo }, agora);
  });
  return `Sub-tipo ${nome} criado.`;
}

// ---------------------------------------------------------------- 1.5 Permissões

/** Grava a matriz de um perfil de uma vez (tudo ou nada). Plataforma nunca entra: é só do Admin. */
export async function salvarPermissoes(db: Firestore, ator: Ator | null, perfilBruto: string, itensBrutos: string[], agora = new Date()): Promise<string> {
  exigirAdmin(ator, "Somente o Admin altera permissões.");
  const { perfil, itens } = validarEntrada(permissoesSchema, { perfil: perfilBruto, itens: itensBrutos });
  if (!perfil || perfil === "admin") throw new ErroRegra("Escolha um perfil.");
  const validos = new Set(FUNCIONALIDADES.filter((f) => !ehPlataforma(f.codigo)).map((f) => f.codigo));
  const permissoes: Record<string, string[]> = {};
  for (const i of itens) {
    const [f, a] = i.split(":");
    if (!validos.has(f) || !(ACOES as readonly string[]).includes(a)) continue;
    const lista = (permissoes[f] ??= []);
    if (!lista.includes(a)) lista.push(a);
  }
  for (const f of Object.keys(permissoes)) permissoes[f].sort((x, y) => ACOES.indexOf(x as never) - ACOES.indexOf(y as never));
  const ref = db.collection("perfis").doc(perfil);
  await db.runTransaction(async (tx) => {
    if (!(await tx.get(ref)).exists) throw new ErroRegra("Perfil não encontrado.");
    tx.update(ref, { permissoes, atualizadoEm: agora });
    registrarLog(tx, db, ator.uid, "permissoes.salvar", "perfil", perfil, { itens }, agora);
  });
  return "Permissões salvas. Valem no próximo acesso de quem tem esse perfil.";
}
