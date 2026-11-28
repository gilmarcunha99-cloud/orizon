import "server-only";
import nodemailer, { type Transporter } from "nodemailer";
import type { Correio } from "./correio.ts";
import type { Mensagem } from "./emails.ts";
import { extrairIdDaFila } from "./fila.ts";
import { usandoEmulador } from "./firebase-admin.ts";

/**
 * Transporte SMTP do Mailgrid (conta da Laks), por Nodemailer. Mesmo desenho do Vinco, sem os pools
 * por cliente: o Orizon manda só e-mails de acesso, um por vez.
 */

// Remove BOM e espaços; variável vazia conta como ausente.
const v = (s: string | undefined, padrao = "") => (s ?? "").replace(/^\uFEFF/, "").trim() || padrao;

export const REMETENTE = v(process.env.MAILGRID_FROM) || v(process.env.MAILGRID_USER);
const NOME_REMETENTE = v(process.env.MAILGRID_FROM_NAME, "Orizon Pass");

export function mailgridConfigurado() {
  return Boolean(v(process.env.MAILGRID_USER) && v(process.env.MAILGRID_PASS) && REMETENTE);
}

let transporte: Transporter | undefined;
function smtp(): Transporter {
  if (!transporte) {
    const porta = parseInt(v(process.env.MAILGRID_PORT, "587"), 10);
    transporte = nodemailer.createTransport({
      host: v(process.env.MAILGRID_HOST, "cloud25.mailgrid.net.br"),
      port: porta,
      secure: porta === 465,
      auth: { user: v(process.env.MAILGRID_USER), pass: v(process.env.MAILGRID_PASS) },
    });
  }
  return transporte;
}

/** Correio de verdade. Lança erro se o Mailgrid não estiver configurado ou recusar a mensagem. */
export const correioMailgrid: Correio = {
  async enviar(m: Mensagem) {
    // Com os emuladores (desenvolvimento local) nenhum e-mail real sai, mesmo com o Mailgrid configurado:
    // a mensagem vai para o terminal do servidor. Regra da raiz: nunca disparar mensagem real em teste.
    if (usandoEmulador()) {
      console.log(`[correio local] para ${m.para} | ${m.assunto}\n${m.texto}`);
      return { filaId: `local-${Date.now()}`, resposta: null };
    }
    if (!mailgridConfigurado()) throw new Error("Mailgrid não configurado (MAILGRID_USER, MAILGRID_PASS, MAILGRID_FROM).");
    const info = await smtp().sendMail({
      from: `"${NOME_REMETENTE}" <${REMETENTE}>`,
      to: m.para,
      subject: m.assunto,
      html: m.html,
      text: m.texto,
    });
    // O webhook do Mailgrid usa o id da fila (resposta ao DATA), não o Message-ID. Ver lib/fila.ts.
    const resposta = typeof info.response === "string" ? info.response : null;
    return { filaId: extrairIdDaFila(resposta), resposta };
  },
};
