import "server-only";
import { contexto } from "@/lib/acao";
import { itensDoFornecedor, listarCatalogo } from "@/lib/itens";
import type { ItemCatalogo, ItemOferta, TipoItem } from "./catalogoRegras";

/** Lista 2.6 / 2.7 / 2.8: itens do tipo, com quantos fornecedores oferecem cada um. */
export async function carregarCatalogo(tipo: TipoItem): Promise<ItemCatalogo[]> {
  const { db, ator } = await contexto();
  return listarCatalogo(db, ator, tipo);
}

/** Ficha do fornecedor: todos os itens do catálogo e os que este fornecedor já marcou. */
export async function carregarItensFornecedor(empresaId: string | null): Promise<{ itens: ItemOferta[]; marcados: string[] }> {
  const { db, ator } = await contexto();
  return itensDoFornecedor(db, ator, empresaId);
}
