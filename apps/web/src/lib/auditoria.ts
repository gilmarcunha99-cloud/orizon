import type { Firestore, Transaction, WriteBatch } from "firebase-admin/firestore";

/**
 * Log de auditoria: toda ação sensível, quem fez, o quê e quando. Só o servidor grava (Admin SDK);
 * as regras do Firestore negam tudo ao cliente. Substitui registrar_log do Postgres.
 *
 * Passe a transação (ou o lote) da gravação para o log entrar junto: se a gravação falhar, o log some.
 */
export type Registro = {
  usuarioId: string | null;
  acao: string;
  entidade: string;
  entidadeId: string | null;
  dados: Record<string, unknown> | null;
  criadoEm: Date;
};

export function registrarLog(
  escritor: Transaction | WriteBatch,
  db: Firestore,
  usuarioId: string | null,
  acao: string,
  entidade: string,
  entidadeId: string | null,
  dados: Record<string, unknown> | null = null,
  agora = new Date(),
) {
  const registro: Registro = { usuarioId, acao, entidade, entidadeId, dados, criadoEm: agora };
  escritor.create(db.collection("logAuditoria").doc(), registro);
}

/** Log fora de transação (ações que não gravam outra coisa, como reenviar convite). */
export async function registrarLogAvulso(
  db: Firestore,
  usuarioId: string | null,
  acao: string,
  entidade: string,
  entidadeId: string | null,
  dados: Record<string, unknown> | null = null,
) {
  const lote = db.batch();
  registrarLog(lote, db, usuarioId, acao, entidade, entidadeId, dados);
  await lote.commit();
}
