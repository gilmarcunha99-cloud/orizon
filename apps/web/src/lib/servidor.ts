import "server-only";
import { NextResponse } from "next/server";
import { ErroRegra, SemPermissao } from "./acesso.ts";
import { segredoCodigo } from "./codigos.ts";
import { firebaseWeb } from "./env.ts";
import { adminAuth, adminDb, firebaseAdminConfigurado } from "./firebase-admin.ts";
import { correioMailgrid } from "./mailgrid.ts";
import type { DepsSenha } from "./senha.ts";
import type { DepsUsuarios } from "./usuarios.ts";

/** Ligações de verdade (Firestore, Auth, Mailgrid) para as rotas e as server actions. */
export function depsSenha(): DepsSenha {
  if (!firebaseAdminConfigurado()) throw new ErroRegra("O acesso deste ambiente ainda não foi configurado. Avise o suporte técnico.");
  return { db: adminDb(), auth: adminAuth(), correio: correioMailgrid, segredo: segredoCodigo() };
}

/** Ligações para o cadastro de usuários. Sem CODIGO_SEGREDO o cadastro funciona e só o convite não sai. */
export function depsUsuarios(): Omit<DepsUsuarios, "db"> {
  const segredo = (process.env.CODIGO_SEGREDO ?? "").replace(/^\uFEFF/, "").trim();
  return { auth: adminAuth(), correio: correioMailgrid, segredo, siteUrl: siteUrl() };
}

/** Endereço público do site, para os links dos e-mails. */
export function siteUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL ?? "").trim() || "http://localhost:3000";
}

/**
 * Confere se a senha nova é a mesma da conta, tentando entrar com ela pela API REST do Firebase Auth.
 * Sem a chave pública configurada, não confere (devolve false).
 */
export async function mesmaSenha(email: string, senha: string): Promise<boolean> {
  if (!firebaseWeb.apiKey) return false;
  try {
    const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${encodeURIComponent(firebaseWeb.apiKey)}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password: senha, returnSecureToken: false }),
    });
    return r.ok;
  } catch {
    return false;
  }
}

/** Erro de regra vira 400 com a mensagem da tela; o resto vira 500 com mensagem genérica (e vai para o log). */
export function respostaDeErro(e: unknown, rotulo: string) {
  if (e instanceof ErroRegra || e instanceof SemPermissao) return NextResponse.json({ erro: e.message }, { status: e instanceof SemPermissao ? 403 : 400 });
  console.error(`[${rotulo}]`, e instanceof Error ? e.message : e);
  return NextResponse.json({ erro: "Não foi possível concluir agora. Tente de novo." }, { status: 500 });
}

/** Lê o corpo JSON sem lançar erro. */
export async function corpoJson(req: Request): Promise<Record<string, unknown>> {
  const c = await req.json().catch(() => ({}));
  return c && typeof c === "object" ? (c as Record<string, unknown>) : {};
}

export const texto = (v: unknown) => (typeof v === "string" ? v : "");
