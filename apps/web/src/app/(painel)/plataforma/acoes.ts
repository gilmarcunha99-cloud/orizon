"use server";

import { revalidatePath } from "next/cache";
import { executar, type Resultado } from "@/lib/acao";
import * as perfis from "@/lib/perfis";

export type { Resultado };
export type { DadosPerfil, DadosSubtipo } from "@/lib/perfis";

const SO_ADMIN = "Somente o Admin pode fazer essa alteração.";

// ---------------------------------------------------------------- 1.3 Perfis

export async function salvarPerfil(d: perfis.DadosPerfil): Promise<Resultado> {
  const r = await executar("perfil.salvar", async (db, ator) => ({ mensagem: await perfis.salvarPerfil(db, ator, d) }), SO_ADMIN);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

export async function excluirPerfil(codigo: string): Promise<Resultado> {
  const r = await executar("perfil.excluir", async (db, ator) => ({ mensagem: await perfis.excluirPerfil(db, ator, codigo) }), SO_ADMIN);
  if (r.ok) revalidatePath("/", "layout");
  return r;
}

// ---------------------------------------------------------------- 1.4 Sub-Tipo

export async function salvarSubtipo(d: perfis.DadosSubtipo): Promise<Resultado> {
  const r = await executar("subtipo.salvar", async (db, ator) => ({ mensagem: await perfis.salvarSubtipo(db, ator, d) }), SO_ADMIN);
  if (r.ok) revalidatePath("/m/cadastros.subtipos");
  return r;
}

// ---------------------------------------------------------------- 1.5 Permissões

export async function salvarPermissoes(perfil: string, itens: string[]): Promise<Resultado> {
  const r = await executar(
    "permissoes.salvar",
    async (db, ator) => ({ mensagem: await perfis.salvarPermissoes(db, ator, perfil, Array.isArray(itens) ? itens.map(String) : []) }),
    SO_ADMIN,
  );
  if (r.ok) revalidatePath("/", "layout");
  return r;
}
