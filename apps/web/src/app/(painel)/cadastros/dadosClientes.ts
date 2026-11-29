import "server-only";
import { contexto } from "@/lib/acao";
import { carregarEmpresa, eventosDoCliente, listarEmpresas } from "@/lib/empresas";
import { CLIENTE_VAZIO, type DadosCliente, type EventoCliente } from "./clienteRegras";
import { deLinha } from "./fornecedorRegras";

export type ClienteLinha = {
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
  ativo: boolean;
  eventos: number;
};

const t = (v: unknown) => (v === null || v === undefined || v === "" ? null : String(v));

/** Lista 2.2: clientes não excluídos, com a quantidade de eventos ligados. */
export async function carregarClientes(): Promise<ClienteLinha[]> {
  const { db, ator } = await contexto();
  const [lista, eventos] = await Promise.all([listarEmpresas(db, ator, "cliente"), eventosDoCliente(db, ator)]);
  const conta = new Map<string, number>();
  for (const e of eventos) conta.set(e.cliente_id, (conta.get(e.cliente_id) ?? 0) + 1);
  return lista.map((r) => ({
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
    ativo: r.ativo,
    eventos: conta.get(r.id) ?? 0,
  }));
}

/** Ficha de um cliente com os eventos ligados. Retorna null se não existir. */
export async function carregarCliente(id: string): Promise<{ dados: DadosCliente; eventos: EventoCliente[] } | null> {
  const { db, ator } = await contexto();
  const r = await carregarEmpresa(db, ator, "cliente", id);
  if (!r) return null;
  return { dados: { ...deLinha(CLIENTE_VAZIO, r), id, ativo: r.ativo }, eventos: await eventosDoCliente(db, ator, id) };
}
