"use server";

import { revalidatePath } from "next/cache";
import { executar } from "@/lib/acao";
import { salvarItem as salvar } from "@/lib/itens";
import type { Resultado } from "../plataforma/acoes";
import { TIPOS_ITEM, type DadosItem } from "./catalogoRegras";

/** Cria ou edita um item do catálogo (2.6, 2.7, 2.8). Também usado na ficha do fornecedor para um item novo. */
export async function salvarItem(d: DadosItem): Promise<Resultado & { id?: string }> {
  const r = await executar("item.salvar", (db, ator) => salvar(db, ator, d), "Você não tem permissão para salvar este item.");
  if (r.ok && TIPOS_ITEM[d.tipo]) revalidatePath(`/m/${TIPOS_ITEM[d.tipo].codigo}`);
  return r;
}
