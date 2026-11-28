import { NextResponse } from "next/server";
import { adminDb, firebaseAdminConfigurado } from "@/lib/firebase-admin";
import { REMETENTE } from "@/lib/mailgrid";
import { processarWebhook } from "@/lib/webhookMailgrid";

/** Status de entrega do Mailgrid (entregue, bounce, soft bounce) dos e-mails de acesso. Ver lib/webhookMailgrid.ts. */
export async function POST(req: Request) {
  if (!firebaseAdminConfigurado()) return NextResponse.json({ erro: "Webhook não configurado" }, { status: 503 });
  const tamanho = Number(req.headers.get("content-length") ?? 0);
  if (tamanho > 512 * 1024) return NextResponse.json({ erro: "Payload muito grande" }, { status: 413 });
  const r = await processarWebhook(adminDb(), {
    segredo: process.env.MAILGRID_WEBHOOK_TOKEN ?? "",
    remetente: REMETENTE,
    autorizacao: req.headers.get("authorization"),
    corpo: await req.text(),
  });
  if (r.status === 401) {
    // Nunca o valor do token: só o esquema e o tamanho, para descobrir se o Mailgrid manda em outro formato.
    const a = req.headers.get("authorization") ?? "";
    console.warn("[webhook/mailgrid] 401, esquema:", a.split(/\s+/)[0] || "(sem Authorization)", "| tamanho:", a.replace(/^\s*Bearer\s+/i, "").trim().length);
  }
  return NextResponse.json(r.corpo, { status: r.status });
}
