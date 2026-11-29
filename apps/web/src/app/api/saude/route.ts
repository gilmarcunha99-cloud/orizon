import { NextResponse } from "next/server";
import { appEnv, appVersion } from "@/lib/env";
import { adminDb, firebaseAdminConfigurado } from "@/lib/firebase-admin";

export const dynamic = "force-dynamic";

/**
 * Saúde do site, para o host saber se a imagem subiu bem (HEALTHCHECK do Dockerfile) e para conferir a
 * publicação. Sem `completo`, só diz que o servidor responde. Com `?completo=1`, também faz uma leitura
 * mínima no Firestore (5 segundos de limite). Nunca devolve nome de projeto, credencial ou detalhe de erro.
 */
export async function GET(req: Request) {
  const base = { ok: true, ambiente: appEnv, versao: appVersion };
  if (!new URL(req.url).searchParams.has("completo")) return NextResponse.json(base);

  if (!firebaseAdminConfigurado()) return NextResponse.json({ ...base, ok: false, firebase: "sem credencial" }, { status: 503 });
  try {
    await Promise.race([
      adminDb().collection("termosVersao").limit(1).get(),
      new Promise((_, recusar) => setTimeout(() => recusar(new Error("tempo esgotado")), 5000)),
    ]);
    return NextResponse.json({ ...base, firebase: "ok" });
  } catch (e) {
    console.error("[saude] Firestore não respondeu:", e instanceof Error ? e.message : e);
    return NextResponse.json({ ...base, ok: false, firebase: "erro" }, { status: 503 });
  }
}
