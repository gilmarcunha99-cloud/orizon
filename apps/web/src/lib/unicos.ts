import type { DocumentReference, Firestore, Transaction } from "firebase-admin/firestore";

/**
 * Unicidade no Firestore (que não tem índice único): para cada valor que não pode repetir existe um
 * documento `unicos/<tipo>_<valor>` criado com `tx.create()` na mesma transação da gravação.
 * Se o documento já existe, o create falha e a transação inteira é desfeita.
 *
 * Tipos usados: cpf, celular, email, documento (CNPJ/CPF de empresa), item_<tipo>, subtipo_<perfil>, perfil_nome.
 */

export type Unico = { colecao: string; id: string; criadoEm: Date };

/** Nome comparado sem diferença de maiúsculas e espaços repetidos (igual ao lower(trim()) do Postgres). */
export const normalizarNome = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleLowerCase("pt-BR");

/** Id do documento de unicidade. O valor vai codificado para nunca conter "/" (proibido em id). */
export function chaveUnica(tipo: string, valor: string): string {
  return `${tipo}_${encodeURIComponent(valor)}`;
}

export function refUnico(db: Firestore, tipo: string, valor: string): DocumentReference {
  return db.collection("unicos").doc(chaveUnica(tipo, valor));
}

/** Lê quem ocupa um valor (ou null). Use dentro da transação, antes das gravações. */
export async function donoDe(tx: Transaction, db: Firestore, tipo: string, valor: string): Promise<Unico | null> {
  const s = await tx.get(refUnico(db, tipo, valor));
  return s.exists ? (s.data() as Unico) : null;
}

/**
 * Troca o valor único de um registro: apaga a chave antiga (se mudou) e cria a nova.
 * Chame só depois de conferir com `donoDe` que a nova chave está livre ou já é deste registro.
 */
export function trocarUnico(
  tx: Transaction,
  db: Firestore,
  tipo: string,
  antigo: string | null | undefined,
  novo: string | null | undefined,
  dono: { colecao: string; id: string },
  agora: Date,
) {
  if (antigo === novo) return;
  if (antigo) tx.delete(refUnico(db, tipo, antigo));
  if (novo) tx.create(refUnico(db, tipo, novo), { colecao: dono.colecao, id: dono.id, criadoEm: agora });
}
