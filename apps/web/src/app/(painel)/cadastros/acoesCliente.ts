"use server";

import { revalidatePath } from "next/cache";
import { executar } from "@/lib/acao";
import { salvarCliente as salvar } from "@/lib/empresas";
import type { Resultado } from "../plataforma/acoes";
import type { DadosCliente } from "./clienteRegras";

/** Cria ou edita um cliente (2.2). A gravação e a auditoria ficam numa transação só. */
export async function salvarCliente(d: DadosCliente): Promise<Resultado & { id?: string }> {
  const r = await executar(
    "cliente.salvar",
    async (db, ator) => ({ mensagem: "Cliente salvo.", id: await salvar(db, ator, d) }),
    "Você não tem permissão para salvar clientes.",
  );
  if (r.ok) revalidatePath("/m/cadastros.clientes");
  return r;
}
