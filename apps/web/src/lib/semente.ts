import type { Firestore } from "firebase-admin/firestore";
import { FUNCIONALIDADES, type Acao } from "./funcionalidades.ts";
import { chaveUnica, normalizarNome } from "./unicos.ts";

/**
 * Dados de referência gravados uma vez em cada projeto (scripts/semear.mjs).
 * Reproduzem as cargas das migrações SQL de 26/11 e 27/11 (no histórico do git): os 10 perfis do sistema com as
 * permissões iniciais, os 6 sub-tipos e a versão 1.0 dos termos.
 * Rodar de novo não duplica nem desfaz o que o Admin mudou: só cria o que falta.
 */

export type Participacao = "permanente" | "eventual" | "nao_se_aplica";
export type PerfilSemente = {
  codigo: string;
  nome: string;
  descricao: string;
  participacao: Participacao;
  ordem: number;
  permissoes: Record<string, Acao[]>;
};

const TODAS: Acao[] = ["ver", "criar", "editar", "aprovar"];
const SEM_APROVAR: Acao[] = ["ver", "criar", "editar"];

function permissoesDe(filtro: (codigo: string, modulo: string) => boolean, acoes: Acao[]) {
  const p: Record<string, Acao[]> = {};
  for (const f of FUNCIONALIDADES) if (f.modulo !== "Plataforma" && filtro(f.codigo, f.modulo)) p[f.codigo] = [...acoes];
  return p;
}

const COORDENADOR_CADASTROS = [
  "cadastros.fornecedores",
  "cadastros.patrocinadores",
  "cadastros.servicos",
  "cadastros.mercadorias",
  "cadastros.equipamentos",
  "cadastros.locais",
  "financeiro.orcamento",
];

export const PERFIS_SISTEMA: PerfilSemente[] = [
  { codigo: "admin", nome: "Admin", descricao: "Acesso total. Configura a plataforma.", participacao: "permanente", ordem: 1, permissoes: {} },
  {
    codigo: "diretor",
    nome: "Diretor(a)",
    descricao: "Visão geral e aprovações de todos os eventos.",
    participacao: "permanente",
    ordem: 2,
    permissoes: permissoesDe(() => true, TODAS),
  },
  {
    codigo: "organizador",
    nome: "Organizador(a)",
    descricao: "Monta e conduz os eventos.",
    participacao: "permanente",
    ordem: 3,
    permissoes: permissoesDe(() => true, TODAS),
  },
  {
    codigo: "coordenador",
    nome: "Coordenador(a)",
    descricao: "Coordena uma área do evento.",
    participacao: "permanente",
    ordem: 4,
    permissoes: permissoesDe((c, m) => m === "Eventos" || COORDENADOR_CADASTROS.includes(c), SEM_APROVAR),
  },
  {
    codigo: "terceiros",
    nome: "Auxiliares",
    descricao: "Apoio fixo da Orizon nos eventos.",
    participacao: "permanente",
    ordem: 5,
    permissoes: { "eventos.calendario": ["ver"] },
  },
  {
    codigo: "staff",
    nome: "Staff",
    descricao: "Equipe contratada para o dia do evento.",
    participacao: "eventual",
    ordem: 6,
    permissoes: { "eventos.calendario": ["ver"], "eventos.credenciamento": ["ver", "criar"] },
  },
  { codigo: "arbitro", nome: "Árbitro(a)", descricao: "Arbitragem e resultados da prova.", participacao: "eventual", ordem: 7, permissoes: {} },
  { codigo: "atleta", nome: "Atleta", descricao: "Participa das provas. Entra pela planilha padrão.", participacao: "nao_se_aplica", ordem: 8, permissoes: {} },
  { codigo: "patrocinador", nome: "Patrocinador", descricao: "Acompanha as ações do seu patrocínio.", participacao: "nao_se_aplica", ordem: 9, permissoes: {} },
  { codigo: "visitante", nome: "Visitante", descricao: "Público. Cadastro pelo celular.", participacao: "nao_se_aplica", ordem: 10, permissoes: {} },
];

export const SUBTIPOS_SISTEMA = [
  { id: "coordenador-operacoes", perfil: "coordenador", nome: "Operações" },
  { id: "coordenador-marketing", perfil: "coordenador", nome: "Marketing" },
  { id: "coordenador-infraestrutura", perfil: "coordenador", nome: "Infraestrutura" },
  { id: "terceiros-auxiliar-mkt", perfil: "terceiros", nome: "Auxiliar de MKT" },
  { id: "terceiros-auxiliar-ope", perfil: "terceiros", nome: "Auxiliar de OPE" },
  { id: "terceiros-auxiliar-infra", perfil: "terceiros", nome: "Auxiliar de INFRA" },
];

export const TERMOS_INICIAIS = [
  { id: "termos_uso-1.0", tipo: "termos_uso", versao: "1.0", url: "/termos" },
  { id: "politica_privacidade-1.0", tipo: "politica_privacidade", versao: "1.0", url: "/privacidade" },
];

/** Grava o que falta. Devolve quantos documentos foram criados (0 na segunda execução). */
export async function semear(db: Firestore, agora = new Date()): Promise<number> {
  let criados = 0;
  for (const p of PERFIS_SISTEMA) {
    const ref = db.collection("perfis").doc(p.codigo);
    if ((await ref.get()).exists) continue;
    const lote = db.batch();
    lote.set(ref, {
      nome: p.nome,
      descricao: p.descricao,
      participacao: p.participacao,
      sistema: true,
      ativo: true,
      ordem: p.ordem,
      permissoes: p.permissoes,
      criadoEm: agora,
      atualizadoEm: agora,
    });
    lote.set(db.collection("unicos").doc(chaveUnica("perfil_nome", normalizarNome(p.nome))), { colecao: "perfis", id: p.codigo, criadoEm: agora });
    await lote.commit();
    criados++;
  }
  for (const s of SUBTIPOS_SISTEMA) {
    const ref = db.collection("subtipos").doc(s.id);
    if ((await ref.get()).exists) continue;
    const lote = db.batch();
    lote.set(ref, { perfil: s.perfil, nome: s.nome, ativo: true, criadoEm: agora });
    lote.set(db.collection("unicos").doc(chaveUnica(`subtipo_${s.perfil}`, normalizarNome(s.nome))), {
      colecao: "subtipos",
      id: s.id,
      criadoEm: agora,
    });
    await lote.commit();
    criados++;
  }
  for (const t of TERMOS_INICIAIS) {
    const ref = db.collection("termosVersao").doc(t.id);
    if ((await ref.get()).exists) continue;
    await ref.set({ tipo: t.tipo, versao: t.versao, url: t.url, publicadoEm: agora });
    criados++;
  }
  return criados;
}
