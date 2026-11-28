"use server";

import { adminDb, firebaseAdminConfigurado } from "@/lib/firebase-admin";
import { buscarEmpresa as buscar, type BuscaEmpresa, type Papel } from "@/lib/empresas";
import { usuarioAtual } from "@/lib/sessao";

export type { BuscaEmpresa, Papel } from "@/lib/empresas";

/**
 * Cadastro único de empresas: ao digitar o CNPJ/CPF num cadastro novo, procura se ele já existe.
 * "mesmo" = já está cadastrado neste papel; "outro" = existe em outro papel (a tela aproveita os dados).
 */
export async function buscarEmpresa(papel: Papel, documento: string): Promise<BuscaEmpresa> {
  if (!firebaseAdminConfigurado()) return { situacao: "novo" };
  try {
    return await buscar(adminDb(), await usuarioAtual(), papel, String(documento ?? ""));
  } catch (e) {
    console.error("[buscarEmpresa]", e instanceof Error ? e.message : e);
    return { situacao: "novo" };
  }
}
