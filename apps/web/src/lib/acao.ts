import "server-only";
import type { Firestore } from "firebase-admin/firestore";
import { ErroRegra, SemPermissao, type Ator } from "./acesso.ts";
import { adminDb, firebaseAdminConfigurado } from "./firebase-admin.ts";
import { usuarioAtual } from "./sessao.ts";

/** Resultado das server actions das telas: mensagem de erro em português ou sucesso. */
export type Resultado = { ok: true; mensagem?: string } | { ok: false; erro: string };

/**
 * Caminho comum das server actions: pega o banco e o usuário logado, roda a regra de src/lib e traduz
 * o erro para a tela. Erro de regra e de permissão vão como estão; erro inesperado vai para o log e a
 * tela recebe uma mensagem genérica (nunca detalhe técnico).
 */
export async function executar<T extends { mensagem: string }>(
  rotulo: string,
  fn: (db: Firestore, ator: Ator) => Promise<T>,
  semPermissao = "Você não tem permissão para fazer isso.",
): Promise<({ ok: true } & T) | { ok: false; erro: string }> {
  try {
    if (!firebaseAdminConfigurado()) return { ok: false, erro: "O acesso deste ambiente ainda não foi configurado. Avise o suporte técnico." };
    const ator = await usuarioAtual();
    if (!ator) return { ok: false, erro: "Sua sessão terminou. Entre de novo." };
    return { ok: true, ...(await fn(adminDb(), ator)) };
  } catch (e) {
    if (e instanceof SemPermissao) return { ok: false, erro: e.message === "Você não tem permissão para fazer isso." ? semPermissao : e.message };
    if (e instanceof ErroRegra) return { ok: false, erro: e.message };
    console.error(`[${rotulo}]`, e instanceof Error ? e.message : e);
    return { ok: false, erro: "Não foi possível salvar. Tente de novo em instantes." };
  }
}

/** Para leituras das telas: banco e usuário logado, ou erro (o layout já garante a sessão). */
export async function contexto(): Promise<{ db: Firestore; ator: Ator }> {
  const ator = await usuarioAtual();
  if (!ator) throw new Error("Sessão ausente.");
  return { db: adminDb(), ator };
}
