"use server";

import { revalidatePath } from "next/cache";
import { executar } from "@/lib/acao";
import { salvarFornecedor as salvar } from "@/lib/empresas";
import type { Resultado } from "../plataforma/acoes";
import type { DadosFornecedor } from "./fornecedorRegras";

/** Cria ou edita um fornecedor (2.3) com os itens que oferece. Se o CNPJ/CPF já for de um cliente, junta os cadastros. */
export async function salvarFornecedor(d: DadosFornecedor, itens: string[]): Promise<Resultado & { id?: string }> {
  const r = await executar(
    "fornecedor.salvar",
    async (db, ator) => ({ mensagem: "Fornecedor salvo.", id: await salvar(db, ator, d, itens) }),
    "Você não tem permissão para salvar fornecedores.",
  );
  if (r.ok) for (const c of ["fornecedores", "clientes", "servicos", "mercadorias", "equipamentos"]) revalidatePath(`/m/cadastros.${c}`);
  return r;
}
