import type { Firestore } from "firebase-admin/firestore";
import type { Mensagem } from "./emails.ts";

/**
 * Envio de e-mail e o registro de cada envio em `emailsEnviados/{filaId}`, que o webhook do Mailgrid
 * atualiza com entregue, bounce ou soft bounce. O transporte de verdade (Nodemailer + Mailgrid) fica em
 * lib/mailgrid.ts; aqui ele chega como parâmetro, para os testes usarem um correio falso.
 */

export type Correio = { enviar(m: Mensagem): Promise<{ filaId: string | null; resposta?: string | null }> };

export type StatusEmail = "enviado" | "entregue" | "bounce" | "soft_bounce";
export type EmailEnviado = {
  para: string;
  tipo: Mensagem["tipo"];
  usuarioId: string | null;
  status: StatusEmail;
  enviadoEm: Date;
  atualizadoEm: Date;
  motivo?: string | null;
};

/**
 * Envia e registra. Devolve true quando o servidor SMTP aceitou a mensagem.
 * Falha de envio não lança: quem chama decide o que dizer à pessoa (ex.: "convite não saiu, reenvie").
 */
export async function enviarRegistrando(db: Firestore, correio: Correio, m: Mensagem, usuarioId: string | null): Promise<boolean> {
  try {
    const { filaId } = await correio.enviar(m);
    const agora = new Date();
    const registro: EmailEnviado = { para: m.para, tipo: m.tipo, usuarioId, status: "enviado", enviadoEm: agora, atualizadoEm: agora };
    // Sem id da fila o webhook não tem como casar o evento; registra mesmo assim, com id próprio.
    await (filaId ? db.collection("emailsEnviados").doc(filaId) : db.collection("emailsEnviados").doc()).set(registro);
    return true;
  } catch (e) {
    console.error(`[correio] falha ao enviar ${m.tipo}:`, e instanceof Error ? e.message : e);
    return false;
  }
}

/** Situação do último e-mail de um tipo enviado a um usuário (para a ficha mostrar "não entregue"). */
export async function ultimoEmail(db: Firestore, usuarioId: string, tipo: Mensagem["tipo"]): Promise<EmailEnviado | null> {
  const s = await db.collection("emailsEnviados").where("usuarioId", "==", usuarioId).where("tipo", "==", tipo).get();
  const lista = s.docs.map((d) => d.data() as EmailEnviado);
  const data = (v: unknown) => (v instanceof Date ? v.getTime() : (v as { toMillis?: () => number })?.toMillis?.() ?? 0);
  lista.sort((a, b) => data(b.enviadoEm) - data(a.enviadoEm));
  return lista[0] ?? null;
}
