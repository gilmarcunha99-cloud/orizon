"use server";

import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { adminAuth, firebaseAdminConfigurado } from "@/lib/firebase-admin";
import { COOKIE_SESSAO } from "@/lib/sessao";

/** Encerra a sessão: revoga os tokens da pessoa (vale para outros navegadores também) e apaga o cookie. */
export async function sair() {
  const jar = await cookies();
  const valor = jar.get(COOKIE_SESSAO)?.value;
  if (valor && firebaseAdminConfigurado()) {
    try {
      const d = await adminAuth().verifySessionCookie(valor);
      await adminAuth().revokeRefreshTokens(d.sub);
    } catch {
      // Sessão já vencida ou inválida: basta apagar o cookie.
    }
  }
  jar.delete(COOKIE_SESSAO);
  redirect("/entrar");
}
