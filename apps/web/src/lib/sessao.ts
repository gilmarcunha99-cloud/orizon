import "server-only";
import { cookies } from "next/headers";
import { cache } from "react";
import { carregarAtor, type Ator } from "./acesso.ts";
import { adminAuth, adminDb, firebaseAdminConfigurado } from "./firebase-admin.ts";

/** Cookie httpOnly com a sessão do Firebase (criado em /api/sessao). */
export const COOKIE_SESSAO = "__session";

/**
 * Usuário logado nesta requisição, já com as permissões do perfil. null = sem sessão válida,
 * sessão revogada, sem cadastro ou inativo. Calculado uma vez por requisição (cache do React).
 */
export const usuarioAtual = cache(async (): Promise<Ator | null> => {
  const valor = (await cookies()).get(COOKIE_SESSAO)?.value;
  if (!valor || !firebaseAdminConfigurado()) return null;
  try {
    const d = await adminAuth().verifySessionCookie(valor, true);
    return await carregarAtor(adminDb(), d.uid, d.email ?? "");
  } catch {
    return null;
  }
});
