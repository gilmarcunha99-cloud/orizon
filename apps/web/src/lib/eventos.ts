import type { Firestore } from "firebase-admin/firestore";
import type { EventoCliente } from "../app/(painel)/cadastros/clienteRegras.ts";
import { pode, type Ator } from "./acesso.ts";

/**
 * Eventos, só o mínimo que as telas de hoje usam (o módulo Eventos ainda não tem tela):
 * a contagem e a lista de eventos na ficha do cliente e as inscrições como atleta na ficha do usuário.
 *
 * `eventos/{id}`: nome, clienteId, dataInicio e dataFim ("aaaa-mm-dd"), local, status, criadoEm, atualizadoEm, excluidoEm.
 * `eventos/{id}/papeis/{usuarioId}_{perfil}`: usuarioId, perfil, subtipoId, origem (manual, importacao, inscricao), criadoEm.
 *   O id composto garante um papel por pessoa e perfil em cada evento.
 * `eventos/{id}/importacoes/{id}`: histórico da planilha de atletas (3.3 Inscrições, quando for construída).
 */

export type DocEvento = {
  nome: string;
  clienteId: string | null;
  dataInicio: string;
  dataFim?: string | null;
  local?: string | null;
  status: "rascunho" | "inscricoes_abertas" | "encerrado" | "cancelado";
  excluidoEm?: unknown;
};
export type DocPapel = { usuarioId: string; perfil: string; subtipoId?: string | null; origem: "manual" | "importacao" | "inscricao"; criadoEm?: Date };

/** Id do papel de uma pessoa num evento: uma pessoa tem no máximo um papel de cada perfil por evento. */
export const idPapel = (usuarioId: string, perfil: string) => `${usuarioId}_${perfil}`;

const dataIso = (v: unknown) => {
  if (!v) return "";
  if (typeof v === "string") return v.slice(0, 10);
  const d = v instanceof Date ? v : (v as { toDate?: () => Date }).toDate?.();
  return d ? d.toISOString().slice(0, 10) : "";
};

/** Eventos ligados aos clientes. Quem vê Clientes vê esses eventos, mesmo sem acesso ao módulo Eventos. */
export async function eventosDoCliente(db: Firestore, ator: Ator | null, clienteId?: string): Promise<EventoCliente[]> {
  if (!pode(ator, "cadastros.clientes", "ver")) return [];
  const consulta = clienteId ? db.collection("eventos").where("clienteId", "==", clienteId) : db.collection("eventos");
  const s = await consulta.get();
  return s.docs
    .map((x) => ({ id: x.id, e: x.data() as DocEvento }))
    .filter(({ e }) => e.clienteId && !e.excluidoEm)
    .map(({ id, e }) => ({ cliente_id: e.clienteId as string, evento_id: id, nome: e.nome, data_inicio: dataIso(e.dataInicio), local: e.local ?? null }))
    .sort((a, b) => b.data_inicio.localeCompare(a.data_inicio) || a.nome.localeCompare(b.nome, "pt-BR"));
}

export type Inscricao = { evento: string; data: string; origem: string };

/** Inscrições da pessoa como atleta (consulta de grupo em `papeis`, com índice declarado em firestore.indexes.json). */
export async function inscricoesDaPessoa(db: Firestore, usuarioId: string): Promise<Inscricao[]> {
  const papeis = await db.collectionGroup("papeis").where("usuarioId", "==", usuarioId).where("perfil", "==", "atleta").get();
  const lista = await Promise.all(
    papeis.docs.map(async (p): Promise<Inscricao | null> => {
      const ev = p.ref.parent.parent ? await p.ref.parent.parent.get() : null;
      const e = ev?.data() as DocEvento | undefined;
      if (e?.excluidoEm) return null;
      return { evento: e?.nome ?? "Evento", data: dataIso(e?.dataInicio), origem: String((p.data() as DocPapel).origem ?? "manual") };
    }),
  );
  return lista.filter((x): x is Inscricao => x !== null).sort((a, b) => b.data.localeCompare(a.data));
}
