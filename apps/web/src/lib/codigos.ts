import { createHmac, randomInt, timingSafeEqual } from "node:crypto";
import type { Firestore } from "firebase-admin/firestore";
import { ErroRegra } from "./acesso.ts";

/**
 * Código de 6 dígitos por e-mail (convite, esqueci minha senha), gerado no servidor porque o Firebase
 * Auth só manda link. Decisão de Adriano em 28/11/2026: manter o código da tela aprovada.
 *
 * Guarda só o HMAC do código (nunca o código), em `codigosAcesso/{e-mail}`. Um código ativo por e-mail:
 * pedir outro substitui o anterior. Vale 24 horas, aceita 5 tentativas erradas e só pode ser pedido de
 * novo depois de 60 segundos.
 */

export type TipoCodigo = "convite" | "recuperar" | "acesso";
export type DocCodigo = { hmac: string; tipo: TipoCodigo; expiraEm: Date; enviadoEm: Date; tentativas: number };

export const VALIDADE_MS = 24 * 60 * 60 * 1000;
export const REENVIO_MS = 60 * 1000;
export const MAX_TENTATIVAS = 5;

export const MSG_INVALIDO = "Código inválido ou expirado. Peça um novo.";
export const MSG_TENTATIVAS = "Muitas tentativas com código errado. Peça um novo código.";

const normalizarEmail = (e: string) => e.trim().toLowerCase();
const refCodigo = (db: Firestore, email: string) => db.collection("codigosAcesso").doc(encodeURIComponent(normalizarEmail(email)));

function hmac(segredo: string, email: string, codigo: string) {
  return createHmac("sha256", segredo).update(`${normalizarEmail(email)}:${codigo}`).digest("hex");
}

const emMs = (v: unknown) => (v instanceof Date ? v.getTime() : ((v as { toMillis?: () => number })?.toMillis?.() ?? 0));

/** Segredo do HMAC. Sem ele nenhum código é gerado nem conferido. */
export function segredoCodigo(): string {
  const s = (process.env.CODIGO_SEGREDO ?? "").replace(/^\uFEFF/, "").trim();
  if (s.length < 16) throw new ErroRegra("O envio de códigos ainda não está configurado neste ambiente. Avise o suporte técnico.");
  return s;
}

/**
 * Gera um código novo para o e-mail e devolve o código (para ir no e-mail; nunca é gravado).
 * Recusa se o último foi pedido há menos de 60 segundos, a não ser que `ignorarEspera` (convite feito pelo Admin).
 */
export async function gerarCodigo(
  db: Firestore,
  segredo: string,
  email: string,
  tipo: TipoCodigo,
  agora = new Date(),
  ignorarEspera = false,
): Promise<string> {
  const ref = refCodigo(db, email);
  const atual = await ref.get();
  if (atual.exists && !ignorarEspera) {
    const falta = REENVIO_MS - (agora.getTime() - emMs((atual.data() as DocCodigo).enviadoEm));
    if (falta > 0) throw new ErroRegra(`Aguarde ${Math.ceil(falta / 1000)} segundos para pedir outro código.`);
  }
  const codigo = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const doc: DocCodigo = { hmac: hmac(segredo, email, codigo), tipo, expiraEm: new Date(agora.getTime() + VALIDADE_MS), enviadoEm: agora, tentativas: 0 };
  await ref.set(doc);
  return codigo;
}

/**
 * Confere o código. Errado conta uma tentativa; na quinta, o código é apagado.
 * `consumir` apaga o código depois de aceito (último passo, quando a senha é gravada).
 */
export async function conferirCodigo(
  db: Firestore,
  segredo: string,
  email: string,
  codigo: string,
  agora = new Date(),
  consumir = false,
): Promise<TipoCodigo> {
  if (!/^\d{6}$/.test(codigo)) throw new ErroRegra("Digite os 6 números do código.");
  const ref = refCodigo(db, email);
  const r = await db.runTransaction(async (tx): Promise<{ erro: string } | { tipo: TipoCodigo }> => {
    const s = await tx.get(ref);
    if (!s.exists) return { erro: MSG_INVALIDO }
    const d = s.data() as DocCodigo;
    if (emMs(d.expiraEm) < agora.getTime()) {
      tx.delete(ref);
      return { erro: MSG_INVALIDO }
    }
    const esperado = Buffer.from(d.hmac, "hex");
    const recebido = Buffer.from(hmac(segredo, email, codigo), "hex");
    if (esperado.length !== recebido.length || !timingSafeEqual(esperado, recebido)) {
      const tentativas = (d.tentativas ?? 0) + 1;
      if (tentativas >= MAX_TENTATIVAS) {
        tx.delete(ref);
        return { erro: MSG_TENTATIVAS }
      }
      tx.update(ref, { tentativas });
      return { erro: MSG_INVALIDO }
    }
    if (consumir) tx.delete(ref);
    return { tipo: d.tipo };
  });
  // O erro sai depois da transação para a contagem de tentativas ficar gravada.
  if ("erro" in r) throw new ErroRegra(r.erro);
  return r.tipo;
}

/** Apaga o código do e-mail (ex.: usuário excluído antes de usar o convite). */
export async function invalidarCodigo(db: Firestore, email: string) {
  await refCodigo(db, email).delete();
}
