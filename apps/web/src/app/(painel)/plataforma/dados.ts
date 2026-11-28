import "server-only";
import { contexto } from "@/lib/acao";
import { carregarUsuario as lerUsuario, listarUsuarios, type Inscricao, type UsuarioLinha } from "@/lib/usuarios";
import type { DadosUsuario } from "./usuarioRegras";
import { carregarMatriz as matriz, listarPerfis, listarSubtipos, type Func, type Perfil, type Subtipo } from "@/lib/perfis";

export type { Func, Perfil, Subtipo } from "@/lib/perfis";

export async function carregarPerfis(): Promise<Perfil[]> {
  const { db } = await contexto();
  return listarPerfis(db);
}

export async function carregarSubtipos(): Promise<Subtipo[]> {
  const { db } = await contexto();
  return listarSubtipos(db);
}

/** Funcionalidades da matriz de permissões (sem Plataforma, que é só do Admin), com a numeração do menu. */
export async function carregarMatriz(): Promise<{ funcs: Func[]; permissoes: Record<string, string[]> }> {
  const { db } = await contexto();
  return matriz(db);
}

export type { Inscricao, UsuarioLinha } from "@/lib/usuarios";

/** Lista 2.1: cada pessoa com o seu perfil e o sub-tipo. */
export async function carregarUsuarios(): Promise<UsuarioLinha[]> {
  const { db, ator } = await contexto();
  return listarUsuarios(db, ator);
}

export type UsuarioCompleto = { dados: DadosUsuario; inscricoes: Inscricao[] };

/** Ficha completa de uma pessoa para a tela de edição (2.1). Retorna null se não existir. */
export async function carregarUsuario(id: string): Promise<UsuarioCompleto | null> {
  const { db, ator } = await contexto();
  return lerUsuario(db, ator, id);
}
