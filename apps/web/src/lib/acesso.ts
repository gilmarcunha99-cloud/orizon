import type { Firestore } from "firebase-admin/firestore";
import { FUNCIONALIDADES, MODULOS, type Acao } from "./funcionalidades.ts";

/**
 * Quem está fazendo a ação e o que pode fazer. Substitui as funções do Postgres tem_perfil, eh_admin e
 * pode e as 31 políticas de RLS: no Firestore só o servidor grava, e toda função pública de
 * src/lib/*.ts recebe o ator e confere `pode()` antes de ler ou gravar.
 *
 * As permissões do perfil são lidas uma vez por requisição (em carregarAtor) e ficam no próprio ator,
 * por isso `pode()` é síncrona e testável sem banco.
 */

export type Ator = {
  uid: string;
  email: string;
  nome: string;
  /** Código do perfil (um por pessoa, regra de 27/11/2026) ou null se ainda não tiver. */
  perfil: string | null;
  /** Nome do perfil como o Admin definiu na tela 1.3. */
  perfilNome: string;
  ativo: boolean;
  /** Matriz do perfil: funcionalidade para lista de ações. Vazia para o Admin (que pode tudo). */
  permissoes: Record<string, string[]>;
};

export class SemPermissao extends Error {
  constructor(mensagem = "Você não tem permissão para fazer isso.") {
    super(mensagem);
    this.name = "SemPermissao";
  }
}

/** Erro de regra de negócio com mensagem pronta para a tela. */
export class ErroRegra extends Error {
  constructor(mensagem: string) {
    super(mensagem);
    this.name = "ErroRegra";
  }
}

export function ehAdmin(ator: Ator | null): boolean {
  return Boolean(ator && ator.ativo && ator.perfil === "admin");
}

/** Igual ao pode(f, a) do Postgres: Admin sempre pode; os demais seguem a matriz do perfil. */
export function pode(ator: Ator | null, funcionalidade: string, acao: Acao): boolean {
  if (!ator || !ator.ativo) return false;
  if (ehAdmin(ator)) return true;
  return (ator.permissoes[funcionalidade] ?? []).includes(acao);
}

/** Lança SemPermissao com a mensagem da tela quando o ator não pode. */
export function exigir(ator: Ator | null, funcionalidade: string, acao: Acao, mensagem?: string): asserts ator is Ator {
  if (!pode(ator, funcionalidade, acao)) throw new SemPermissao(mensagem);
}

export function exigirAdmin(ator: Ator | null, mensagem = "Somente o Admin pode fazer essa alteração."): asserts ator is Ator {
  if (!ehAdmin(ator)) throw new SemPermissao(mensagem);
}

/**
 * Carrega o ator a partir do usuário do Firebase Auth: o documento usuarios/{uid} e o perfil dele.
 * Retorna null quando a pessoa não tem cadastro (conta criada fora do painel), foi excluída ou está inativa:
 * nesses casos o painel não abre.
 */
export async function carregarAtor(db: Firestore, uid: string, email = ""): Promise<Ator | null> {
  const u = await db.collection("usuarios").doc(uid).get();
  if (!u.exists) return null;
  const d = u.data() as { nome?: string; email?: string; perfil?: string | null; ativo?: boolean; excluidoEm?: unknown };
  if (d.excluidoEm || d.ativo === false) return null;
  const perfil = d.perfil || null;
  let permissoes: Record<string, string[]> = {};
  let perfilNome = "";
  if (perfil) {
    const p = await db.collection("perfis").doc(perfil).get();
    const pd = p.data() as { nome?: string; ativo?: boolean; permissoes?: Record<string, string[]> } | undefined;
    perfilNome = pd?.nome ?? perfil;
    // Perfil inativo continua com o nome na tela, mas não libera nada.
    permissoes = pd && pd.ativo !== false ? (pd.permissoes ?? {}) : {};
  }
  return { uid, email: d.email ?? email, nome: d.nome ?? "", perfil, perfilNome, ativo: true, permissoes };
}

export type ItemMenu = { codigo: string; nome: string; num: string };
export type ModuloMenu = { nome: string; descricao: string; num: string; itens: ItemMenu[] };

/**
 * Menu do ator: módulos e funcionalidades que ele pode ver, com a numeração da lista do Gilmar (27/11).
 * Plataforma é exclusiva do Admin, mesmo que a matriz liberasse algo.
 */
export function montarMenu(ator: Ator | null): ModuloMenu[] {
  const admin = ehAdmin(ator);
  return MODULOS.map((m, mi) => ({
    nome: m.nome,
    descricao: m.descricao,
    num: String(mi + 1),
    itens: FUNCIONALIDADES.filter((f) => f.modulo === m.nome)
      .map((f, fi) => ({ codigo: f.codigo, nome: f.nome, num: `${mi + 1}.${fi + 1}` }))
      .filter((f) => (m.nome === "Plataforma" ? admin : pode(ator, f.codigo, "ver"))),
  })).filter((m) => m.itens.length);
}
