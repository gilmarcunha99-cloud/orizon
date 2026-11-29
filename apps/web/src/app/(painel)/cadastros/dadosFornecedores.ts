import "server-only";
import { contexto } from "@/lib/acao";
import { carregarEmpresa, listarEmpresas } from "@/lib/empresas";
import { FORNECEDOR_VAZIO, deLinha, type DadosFornecedor } from "./fornecedorRegras";

export type FornecedorLinha = {
  id: string;
  tipo_pessoa: "pj" | "pf";
  nome: string;
  razao_social: string | null;
  documento: string | null;
  contato_nome: string | null;
  email: string | null;
  celular: string | null;
  telefone: string | null;
  cidade: string | null;
  uf: string | null;
  categorias: string[];
  ativo: boolean;
  tambemCliente: boolean;
};

const t = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Lista 2.3: fornecedores não excluídos. */
export async function carregarFornecedores(): Promise<FornecedorLinha[]> {
  const { db, ator } = await contexto();
  return (await listarEmpresas(db, ator, "fornecedor")).map((r) => ({
    id: r.id,
    tipo_pessoa: r.tipo_pessoa === "pf" ? "pf" : "pj",
    nome: r.nome,
    razao_social: t(r.razao_social),
    documento: t(r.documento),
    contato_nome: t(r.contato_nome),
    email: t(r.email),
    celular: t(r.celular),
    telefone: t(r.telefone),
    cidade: t(r.cidade),
    uf: t(r.uf),
    categorias: Array.isArray(r.categorias) ? (r.categorias as string[]) : [],
    ativo: r.ativo,
    tambemCliente: r.tipos.includes("cliente"),
  }));
}

/** Ficha de um fornecedor. Retorna null se não existir. */
export async function carregarFornecedor(id: string): Promise<{ dados: DadosFornecedor; tambemCliente: boolean } | null> {
  const { db, ator } = await contexto();
  const r = await carregarEmpresa(db, ator, "fornecedor", id);
  if (!r) return null;
  return { dados: { ...deLinha(FORNECEDOR_VAZIO, r), id, ativo: r.ativo }, tambemCliente: r.tipos.includes("cliente") };
}
