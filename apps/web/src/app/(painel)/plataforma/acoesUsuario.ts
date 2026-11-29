"use server";

import { revalidatePath } from "next/cache";
import { executar } from "@/lib/acao";
import { depsUsuarios } from "@/lib/servidor";
import * as usuarios from "@/lib/usuarios";
import type { Resultado } from "./acoes";
import type { DadosUsuario } from "./usuarioRegras";

/** Cria (com convite por e-mail para a pessoa criar a senha) ou edita um usuário. */
export async function salvarUsuario(d: DadosUsuario): Promise<Resultado & { id?: string; convite?: "enviado" | "falhou" }> {
  const r = await executar(
    "usuario.salvar",
    (db, ator) => usuarios.salvarUsuario({ db, ...depsUsuarios() }, ator, d),
    "Você não tem permissão para salvar usuários.",
  );
  if (r.ok) revalidatePath("/m/cadastros.usuarios");
  return r;
}

/** Reenvia o convite para quem ainda não criou a senha. */
export async function reenviarConvite(id: string): Promise<Resultado> {
  return executar(
    "usuario.reenviar_convite",
    async (db, ator) => ({ mensagem: await usuarios.reenviarConvite({ db, ...depsUsuarios() }, ator, id) }),
    "Você não tem permissão para reenviar convites.",
  );
}
