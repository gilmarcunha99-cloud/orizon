import { cache } from "react";
import { montarMenu, type ItemMenu, type ModuloMenu } from "./acesso.ts";
import { usuarioAtual } from "./sessao.ts";

export { MODULOS } from "./funcionalidades.ts";

export type Item = ItemMenu;
export type Modulo = ModuloMenu;
export type Painel = {
  userId: string;
  email: string;
  nome: string;
  /** Perfil da pessoa (um só por pessoa desde 27/11/2026), em lista para as telas que já esperavam assim. */
  perfis: string[];
  /** Nome exibido do perfil, como o Admin definiu na tela 1.3. */
  perfisNomes: string[];
  modulos: Modulo[];
};

/**
 * Dados do painel do usuário logado: perfil e os módulos e funcionalidades que ele pode ver.
 * Admin vê tudo; os demais seguem a matriz perfil x funcionalidade x ação (ação "ver").
 */
export const carregarPainel = cache(async (): Promise<Painel | null> => {
  const ator = await usuarioAtual();
  if (!ator) return null;
  return {
    userId: ator.uid,
    email: ator.email,
    nome: ator.nome,
    perfis: ator.perfil ? [ator.perfil] : [],
    perfisNomes: ator.perfil ? [ator.perfilNome] : [],
    modulos: montarMenu(ator),
  };
});
