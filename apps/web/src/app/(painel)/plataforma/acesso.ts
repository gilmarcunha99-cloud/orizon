import "server-only";
import { adminAuth, adminDb } from "@/lib/firebase-admin";
import { situacaoAcesso as situacao, type SituacaoAcesso } from "@/lib/usuarios";

export type { Acesso, SituacaoAcesso } from "@/lib/usuarios";

/** Situação de acesso da pessoa (para a ficha): já acessou, convite enviado (e se voltou) ou ainda sem convite. */
export async function situacaoAcesso(id: string): Promise<SituacaoAcesso> {
  return situacao(adminDb(), adminAuth(), id);
}
