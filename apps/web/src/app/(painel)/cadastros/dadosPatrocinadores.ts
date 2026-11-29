import "server-only";
import { contexto } from "@/lib/acao";
import { carregarEmpresa, listarEmpresas } from "@/lib/empresas";
import { deLinha } from "./fornecedorRegras";
import { PATROCINADOR_VAZIO, type DadosPatrocinador } from "./patrocinadorRegras";

export type PatrocinadorLinha = {
  id: string;
  tipo_pessoa: "pj" | "pf";
  nome: string;
  razao_social: string | null;
  documento: string | null;
  contato_nome: string | null;
  email: string | null;
  ramo: string | null;
  participacao: string[];
  ativo: boolean;
  equipe: number;
};

const t = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Lista 2.4: patrocinadores não excluídos. A equipe (staff por evento) chega com o módulo Eventos. */
export async function carregarPatrocinadores(): Promise<PatrocinadorLinha[]> {
  const { db, ator } = await contexto();
  return (await listarEmpresas(db, ator, "patrocinador")).map((r) => ({
    id: r.id,
    tipo_pessoa: r.tipo_pessoa === "pf" ? "pf" : "pj",
    nome: r.nome,
    razao_social: t(r.razao_social),
    documento: t(r.documento),
    contato_nome: t(r.contato_nome),
    email: t(r.email),
    ramo: t(r.ramo),
    participacao: Array.isArray(r.participacao) ? (r.participacao as string[]) : [],
    ativo: r.ativo,
    equipe: 0,
  }));
}

/** Ficha de um patrocinador. Retorna null se não existir. */
export async function carregarPatrocinador(id: string): Promise<{ dados: DadosPatrocinador; outrosPapeis: string[] } | null> {
  const { db, ator } = await contexto();
  const r = await carregarEmpresa(db, ator, "patrocinador", id);
  if (!r) return null;
  return {
    dados: { ...deLinha(PATROCINADOR_VAZIO, r), id, ativo: r.ativo },
    outrosPapeis: r.tipos.filter((x) => x === "cliente" || x === "fornecedor"),
  };
}
