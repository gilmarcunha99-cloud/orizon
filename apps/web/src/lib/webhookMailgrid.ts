import { timingSafeEqual } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import type { EmailEnviado, StatusEmail } from "./correio.ts";

/**
 * Webhook de status de entrega do Mailgrid (mesmo desenho do Vinco, decisão de Adriano em 28/11/2026).
 *
 * A conta Mailgrid da Laks atende vários sistemas e o Mailgrid NÃO filtra por remetente: manda os eventos
 * de todos para todos os endpoints. Por isso o filtro é nosso e roda antes de tocar o banco:
 * - evento de outro remetente responde 200 e só é contado (responder erro faria o Mailgrid reenviar para sempre);
 * - evento do nosso remetente exige o token Bearer (MAILGRID_WEBHOOK_TOKEN), comparado em tempo constante.
 */

export type EventoMailgrid = {
  msgid?: string;
  status?: number;
  email_de?: string;
  sender?: string;
  email_para?: string;
  mensagem?: string;
  data_entrega?: string;
};

export type Resposta = { status: number; corpo: Record<string, unknown> };

const STATUS: Record<number, StatusEmail> = { 0: "bounce", 1: "entregue", 2: "soft_bounce" };
/** Ordem de avanço: um evento atrasado ou repetido nunca faz o status voltar. */
const PESO: Record<StatusEmail, number> = { enviado: 0, soft_bounce: 1, entregue: 2, bounce: 2 };
const LIMITE_BYTES = 512 * 1024;

export function tokenValido(cabecalho: string | null, segredo: string): boolean {
  if (!cabecalho) return false;
  // Esquema sem diferenciar maiúsculas; espaços nas pontas ignorados (valor do .env costuma vir com sobra).
  const a = Buffer.from(cabecalho.replace(/^\s*Bearer\s+/i, "").trim());
  const b = Buffer.from(segredo);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function ehNosso(ev: EventoMailgrid, remetente: string): boolean {
  const de = String(ev.email_de ?? ev.sender ?? "").trim().toLowerCase();
  return Boolean(de && remetente && de === remetente.trim().toLowerCase());
}

export async function processarWebhook(
  db: Firestore,
  { segredo, remetente, autorizacao, corpo }: { segredo: string; remetente: string; autorizacao: string | null; corpo: string },
  agora = new Date(),
): Promise<Resposta> {
  const token = segredo.replace(/^\uFEFF/, "").trim();
  if (!token) return { status: 503, corpo: { erro: "Webhook não configurado" } };
  if (Buffer.byteLength(corpo) > LIMITE_BYTES) return { status: 413, corpo: { erro: "Payload muito grande" } };

  let dados: unknown;
  try {
    dados = JSON.parse(corpo);
  } catch {
    return { status: 400, corpo: { erro: "Payload inválido" } };
  }
  const eventos = (Array.isArray(dados) ? dados : [dados]).filter((e): e is EventoMailgrid => Boolean(e) && typeof e === "object");
  if (eventos.length > 1000) return { status: 413, corpo: { erro: "Eventos demais no mesmo payload" } };

  // Token só é exigido quando há evento nosso. Forjar o remetente nosso continua exigindo o token.
  if (eventos.some((e) => ehNosso(e, remetente)) && !tokenValido(autorizacao, token)) {
    return { status: 401, corpo: { erro: "Unauthorized" } };
  }

  let processados = 0;
  let ignorados = 0;
  let aplicados = 0;
  let semCorrespondencia = 0;
  for (const ev of eventos) {
    if (!ehNosso(ev, remetente)) {
      ignorados++;
      continue;
    }
    const msgid = typeof ev.msgid === "string" ? ev.msgid.trim() : "";
    const novo = typeof ev.status === "number" ? STATUS[ev.status] : undefined;
    if (!msgid || !novo) {
      ignorados++;
      continue;
    }
    processados++;
    const ref = db.collection("emailsEnviados").doc(msgid);
    const avancou = await db.runTransaction(async (tx) => {
      const s = await tx.get(ref);
      if (!s.exists) return null;
      const atual = (s.data() as EmailEnviado).status ?? "enviado";
      if (PESO[novo] <= PESO[atual]) return false;
      tx.update(ref, { status: novo, atualizadoEm: agora, motivo: ev.mensagem ? String(ev.mensagem).slice(0, 500) : null });
      return true;
    });
    if (avancou === null) semCorrespondencia++;
    else if (avancou) aplicados++;
  }
  // Sempre 200 daqui em diante: o Mailgrid reenvia enquanto o evento não for aceito.
  return { status: 200, corpo: { ok: true, processados, ignorados, aplicados, semCorrespondencia } };
}
