import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { carregarAtor } from "@/lib/acesso";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { COOKIE_SESSAO } from "@/lib/sessao";

/** Máximo que o Firebase aceita para cookie de sessão: 14 dias. */
const VALIDADE_MS = 14 * 24 * 60 * 60 * 1000;

/**
 * Troca o ID token recém-emitido no navegador (login com e-mail e senha) por um cookie de sessão
 * httpOnly. "Manter conectado" desligado = cookie de sessão do navegador (some ao fechar).
 */
export async function POST(req: Request) {
  const corpo = (await req.json().catch(() => ({}))) as { idToken?: unknown; manter?: unknown };
  if (typeof corpo.idToken !== "string" || !corpo.idToken) return NextResponse.json({ erro: "Faça login novamente." }, { status: 400 });

  try {
    const auth = adminAuth();
    const d = await auth.verifyIdToken(corpo.idToken, true);
    // Só aceita token de um login feito agora (padrão do Firebase para cookie de sessão).
    if (Date.now() / 1000 - d.auth_time > 5 * 60) return NextResponse.json({ erro: "Faça login novamente." }, { status: 401 });
    const ator = await carregarAtor(adminDb(), d.uid, d.email ?? "");
    if (!ator) return NextResponse.json({ erro: "Usuario inativo" }, { status: 403 });

    const valor = await auth.createSessionCookie(corpo.idToken, { expiresIn: VALIDADE_MS });
    await adminDb().collection("usuarios").doc(d.uid).update({ ultimoAcessoEm: new Date() });
    (await cookies()).set(COOKIE_SESSAO, valor, {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      path: "/",
      ...(corpo.manter === false ? {} : { maxAge: VALIDADE_MS / 1000 }),
    });
    return NextResponse.json({ ok: true });
  } catch (e) {
    console.error("[sessao] falha ao criar a sessão:", e instanceof Error ? e.message : e);
    return NextResponse.json({ erro: "Faça login novamente." }, { status: 401 });
  }
}
