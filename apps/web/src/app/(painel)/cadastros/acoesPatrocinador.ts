"use server";

import { revalidatePath } from "next/cache";
import { executar } from "@/lib/acao";
import { salvarPatrocinador as salvar } from "@/lib/empresas";
import type { Resultado } from "../plataforma/acoes";
import type { DadosPatrocinador } from "./patrocinadorRegras";

/** Cria ou edita um patrocinador (2.4). Se o CNPJ/CPF já for de um cliente ou fornecedor, junta os cadastros. */
export async function salvarPatrocinador(d: DadosPatrocinador): Promise<Resultado & { id?: string }> {
  const r = await executar(
    "patrocinador.salvar",
    async (db, ator) => ({ mensagem: "Patrocinador salvo.", id: await salvar(db, ator, d) }),
    "Você não tem permissão para salvar patrocinadores.",
  );
  if (r.ok) for (const c of ["patrocinadores", "clientes", "fornecedores"]) revalidatePath(`/m/cadastros.${c}`);
  return r;
}
