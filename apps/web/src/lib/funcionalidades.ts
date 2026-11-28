/**
 * Módulos e funcionalidades do menu (spec 02-tela-principal, lista do Gilmar de 27/11/2026).
 * Antes era a tabela `funcionalidade` do Postgres; agora é código versionado e testado
 * (scripts/testar-funcionalidades.mjs). Os códigos não mudam: as permissões gravadas usam eles.
 * Mudar a lista é uma alteração de produto: atualize o spec 02 no mesmo commit.
 */

export const MODULOS = [
  { nome: "Plataforma", descricao: "Configurações do App (exclusivo do Admin)" },
  { nome: "Cadastros", descricao: "Pessoas, empresas e itens" },
  { nome: "Eventos", descricao: "Do contrato ao resultado" },
  { nome: "Financeiro", descricao: "Orçamento, contas e prestação" },
] as const;

export type NomeModulo = (typeof MODULOS)[number]["nome"];
export type Funcionalidade = { codigo: string; modulo: NomeModulo; nome: string };

/** Na ordem do menu. A numeração (1.1, 2.3…) vem da posição dentro do módulo. */
export const FUNCIONALIDADES: readonly Funcionalidade[] = [
  { codigo: "plataforma.asaas", modulo: "Plataforma", nome: "ASAAS" },
  { codigo: "plataforma.email", modulo: "Plataforma", nome: "E-mail" },
  { codigo: "cadastros.perfis", modulo: "Plataforma", nome: "Perfis" },
  { codigo: "cadastros.subtipos", modulo: "Plataforma", nome: "Sub-Tipo" },
  { codigo: "plataforma.permissoes", modulo: "Plataforma", nome: "Permissões" },
  { codigo: "plataforma.whatsapp", modulo: "Plataforma", nome: "WhatsApp" },
  { codigo: "cadastros.usuarios", modulo: "Cadastros", nome: "Usuários" },
  { codigo: "cadastros.clientes", modulo: "Cadastros", nome: "Clientes" },
  { codigo: "cadastros.fornecedores", modulo: "Cadastros", nome: "Fornecedores" },
  { codigo: "cadastros.patrocinadores", modulo: "Cadastros", nome: "Patrocinadores" },
  { codigo: "cadastros.grupos", modulo: "Cadastros", nome: "Grupo/Assessoria" },
  { codigo: "cadastros.servicos", modulo: "Cadastros", nome: "Serviços" },
  { codigo: "cadastros.mercadorias", modulo: "Cadastros", nome: "Mercadorias" },
  { codigo: "cadastros.equipamentos", modulo: "Cadastros", nome: "Equipamentos" },
  { codigo: "cadastros.locais", modulo: "Cadastros", nome: "Locais/Arenas" },
  { codigo: "eventos.criacao", modulo: "Eventos", nome: "Criação" },
  { codigo: "eventos.contratos", modulo: "Eventos", nome: "Contratos" },
  { codigo: "eventos.inscricoes", modulo: "Eventos", nome: "Inscrições" },
  { codigo: "eventos.mapa_arena", modulo: "Eventos", nome: "Mapa da Arena" },
  { codigo: "eventos.resultados", modulo: "Eventos", nome: "Resultados" },
  { codigo: "eventos.calendario", modulo: "Eventos", nome: "Calendário" },
  { codigo: "eventos.kit", modulo: "Eventos", nome: "Kit" },
  { codigo: "eventos.credenciamento", modulo: "Eventos", nome: "Credenciamento/Check-in" },
  { codigo: "financeiro.orcamento", modulo: "Financeiro", nome: "Orçamento" },
  { codigo: "financeiro.pagar", modulo: "Financeiro", nome: "Contas à Pagar" },
  { codigo: "financeiro.receber", modulo: "Financeiro", nome: "Contas à Receber" },
  { codigo: "financeiro.prestacao", modulo: "Financeiro", nome: "Prestação de Contas" },
];

export const ACOES = ["ver", "criar", "editar", "aprovar"] as const;
export type Acao = (typeof ACOES)[number];

/** Numeração do menu: "2.3" para a terceira funcionalidade do segundo módulo. */
export function numeracao(codigo: string): string | null {
  const f = FUNCIONALIDADES.find((x) => x.codigo === codigo);
  if (!f) return null;
  const mi = MODULOS.findIndex((m) => m.nome === f.modulo);
  const fi = FUNCIONALIDADES.filter((x) => x.modulo === f.modulo).indexOf(f);
  return `${mi + 1}.${fi + 1}`;
}

export function moduloDe(codigo: string): NomeModulo | null {
  return FUNCIONALIDADES.find((x) => x.codigo === codigo)?.modulo ?? null;
}

/** Funcionalidades do módulo Plataforma: exclusivas do Admin, nunca entram na matriz de permissões. */
export const ehPlataforma = (codigo: string) => moduloDe(codigo) === "Plataforma";
