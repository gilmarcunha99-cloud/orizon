import { randomUUID } from "node:crypto";
import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { cpfOk, idade, type DadosUsuario, type FichaAtleta } from "../app/(painel)/plataforma/usuarioRegras.ts";
import { ehAdmin, ErroRegra, exigir, type Ator } from "./acesso.ts";
import { registrarLog, registrarLogAvulso } from "./auditoria.ts";
import { gerarCodigo } from "./codigos.ts";
import { enviarRegistrando, ultimoEmail, type Correio } from "./correio.ts";
import { emailConvite } from "./emails.ts";
import { inscricoesDaPessoa, type Inscricao } from "./eventos.ts";
import { chaveUnica, donoDe, trocarUnico } from "./unicos.ts";
import { celularOk, EMAIL_RE, nascimentoOk } from "./validation.ts";
import { comRegra, idOpcional, marca, texto, validarEntrada } from "./entrada.ts";
import { z } from "zod";

/**
 * Tela 2.1 Usuários (spec 04). Substitui usuario + usuario_perfil + ficha_atleta, a função
 * salvar_usuario, os gatilhos de padronização e de celular único e o convite do provedor antigo.
 * Um documento por pessoa em `usuarios/{uid}`, com o perfil e a ficha do atleta embutidos.
 */

export type DepsUsuarios = { db: Firestore; auth: Auth; correio: Correio; segredo: string; siteUrl: string; agora?: Date };

type DocFicha = {
  cidade: string;
  uf: string;
  camiseta: string;
  grupo: string;
  emergenciaNome: string;
  emergenciaCelular: string;
  tipoSanguineo: string;
  saudeObs: string;
  responsavelNome: string;
  responsavelCpf: string;
  responsavelCelular: string;
};
export type DocUsuario = {
  nome: string;
  email: string;
  cpf: string | null;
  celular: string | null;
  dataNascimento: string | null;
  genero: string | null;
  ativo: boolean;
  perfil: string | null;
  subtipoId: string | null;
  fichaAtleta?: DocFicha | null;
  conviteEnviadoEm?: Date | null;
  /** Último login no site, gravado por /api/sessao. */
  ultimoAcessoEm?: Date | null;
  criadoEm: Date;
  atualizadoEm: Date;
  excluidoEm?: Date | null;
};

const maiusc = (s: string) => s.trim().replace(/\s+/g, " ").toLocaleUpperCase("pt-BR");
const so = (s: string | undefined) => (s ?? "").replace(/\D/g, "");
const ou = (s: string) => s || null;

// ---------------------------------------------------------------- validação e padronização

/** Mesma validação da tela, repetida no servidor (a tela pode ser contornada). */
export function validarUsuario(d: DadosUsuario): string | null {
  if (d.nome.trim().length < 3) return "Informe o nome completo.";
  if (!EMAIL_RE.test(d.email.trim())) return "Informe um e-mail válido.";
  if (!cpfOk(d.cpf)) return "CPF inválido.";
  if (!celularOk(d.celular)) return "Celular inválido. Use DDD + 9 dígitos.";
  if (!nascimentoOk(d.data_nascimento)) return "Data de nascimento inválida.";
  if (!d.genero) return "Escolha o sexo.";
  if (!d.perfil) return "Escolha o perfil.";
  if (d.perfil === "atleta" && !d.id) return "O perfil Atleta só entra pelo cadastro no celular ou pela planilha em 3.3 Inscrições.";
  if (d.perfil === "visitante" && !d.id) return "O perfil Visitante só entra pelo cadastro no celular.";
  if (d.ficha) {
    const f = d.ficha;
    if (!f.cidade.trim() || !f.uf) return "Na ficha do atleta, informe cidade e UF.";
    if (!f.camiseta) return "Na ficha do atleta, escolha o tamanho da camiseta.";
    if (!f.emergencia_nome.trim() || !celularOk(f.emergencia_celular)) return "Na ficha do atleta, informe o contato de emergência com celular válido.";
    if (idade(d.data_nascimento) < 18) {
      if (!f.responsavel_nome.trim() || !cpfOk(f.responsavel_cpf) || !celularOk(f.responsavel_celular))
        return "Atleta menor de 18 anos: informe nome, CPF e celular do responsável legal.";
    }
  }
  return null;
}

/** Nomes em caixa alta, e-mail minúsculo, documentos só com dígitos (regra de 27/11/2026). */
export function fichaParaDoc(f: FichaAtleta, nascimento: string): DocFicha {
  const menor = idade(nascimento) < 18;
  return {
    cidade: maiusc(f.cidade),
    uf: f.uf,
    camiseta: f.camiseta,
    grupo: maiusc(f.grupo),
    emergenciaNome: maiusc(f.emergencia_nome),
    emergenciaCelular: so(f.emergencia_celular),
    tipoSanguineo: f.tipo_sanguineo,
    saudeObs: f.saude_obs.trim(),
    responsavelNome: menor ? maiusc(f.responsavel_nome) : "",
    responsavelCpf: menor ? so(f.responsavel_cpf) : "",
    responsavelCelular: menor ? so(f.responsavel_celular) : "",
  };
}

function docParaFicha(f: DocFicha): FichaAtleta {
  return {
    cidade: f.cidade ?? "",
    uf: f.uf ?? "",
    camiseta: f.camiseta ?? "",
    grupo: f.grupo ?? "",
    emergencia_nome: f.emergenciaNome ?? "",
    emergencia_celular: f.emergenciaCelular ?? "",
    tipo_sanguineo: f.tipoSanguineo ?? "",
    saude_obs: f.saudeObs ?? "",
    responsavel_nome: f.responsavelNome ?? "",
    responsavel_cpf: f.responsavelCpf ?? "",
    responsavel_celular: f.responsavelCelular ?? "",
  };
}

const fichaSchema = z.object({
  cidade: texto(),
  uf: texto(),
  camiseta: texto(),
  grupo: texto(),
  emergencia_nome: texto(),
  emergencia_celular: texto(),
  tipo_sanguineo: texto(),
  saude_obs: texto(),
  responsavel_nome: texto(),
  responsavel_cpf: texto(),
  responsavel_celular: texto(),
});

/** Entrada da tela 2.1 (formato e regras do spec 04). */
export const usuarioSchema = comRegra(
  z.object({
    id: idOpcional(),
    nome: texto(),
    email: texto(),
    cpf: texto(),
    celular: texto(),
    data_nascimento: texto(),
    genero: texto(),
    ativo: marca(),
    perfil: texto(),
    subtipo_id: texto(),
    ficha: fichaSchema.nullable(),
  }),
  validarUsuario,
);

// ---------------------------------------------------------------- leituras

export type UsuarioLinha = {
  id: string;
  nome: string;
  email: string;
  cpf: string | null;
  celular: string | null;
  ativo: boolean;
  perfil: string | null;
  subtipo: string | null;
};

export async function listarUsuarios(db: Firestore, ator: Ator | null): Promise<UsuarioLinha[]> {
  exigir(ator, "cadastros.usuarios", "ver");
  const [u, st] = await Promise.all([db.collection("usuarios").get(), db.collection("subtipos").get()]);
  const nomeSub = new Map(st.docs.map((d) => [d.id, (d.data() as { nome: string }).nome]));
  return u.docs
    .map((d) => ({ id: d.id, x: d.data() as DocUsuario }))
    .filter(({ x }) => !x.excluidoEm)
    .map(({ id, x }) => ({
      id,
      nome: x.nome,
      email: x.email,
      cpf: x.cpf ?? null,
      celular: x.celular ?? null,
      ativo: x.ativo !== false,
      perfil: x.perfil ?? null,
      subtipo: x.subtipoId ? (nomeSub.get(x.subtipoId) ?? null) : null,
    }))
    .sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
}

export type { Inscricao } from "./eventos.ts";

/** Ficha da pessoa para a edição (2.1), com as inscrições como atleta. null se não existir. */
export async function carregarUsuario(db: Firestore, ator: Ator | null, id: string): Promise<{ dados: DadosUsuario; inscricoes: Inscricao[] } | null> {
  if (!ator) return null;
  // A própria pessoa sempre vê a sua ficha; a de outra pessoa exige a permissão de ver usuários.
  if (ator.uid !== id) exigir(ator, "cadastros.usuarios", "ver");
  const s = await db.collection("usuarios").doc(id).get();
  if (!s.exists) return null;
  const x = s.data() as DocUsuario;
  if (x.excluidoEm) return null;
  const inscricoes = await inscricoesDaPessoa(db, id);
  return {
    dados: {
      id,
      nome: x.nome,
      email: x.email,
      cpf: x.cpf ?? "",
      celular: x.celular ?? "",
      data_nascimento: x.dataNascimento ?? "",
      genero: x.genero ?? "",
      ativo: x.ativo !== false,
      perfil: x.perfil ?? "",
      subtipo_id: x.subtipoId ?? "",
      ficha: x.fichaAtleta ? docParaFicha(x.fichaAtleta) : null,
    },
    inscricoes,
  };
}

export type Acesso = "acessou" | "convite_enviado" | "sem_convite" | "desconhecido";
export type SituacaoAcesso = { acesso: Acesso; quando: string | null; naoEntregue?: string | null };

/**
 * Último acesso de verdade. O registro próprio (`ultimoAcessoEm`, gravado a cada login no site) vale primeiro.
 * O do Firebase Auth só conta quando é diferente da criação da conta: o Auth (e o emulador) pode trazer a
 * hora de criação como último acesso, e aí uma pessoa recém-convidada aparecia como "Já acessou".
 */
export function ultimoAcesso(metadata: { lastSignInTime?: string | null; creationTime?: string | null }, doc?: Pick<DocUsuario, "ultimoAcessoEm"> | null): string | null {
  const proprio = dataIsoCompleta(doc?.ultimoAcessoEm);
  if (proprio) return proprio;
  const login = metadata.lastSignInTime ? new Date(metadata.lastSignInTime).getTime() : 0;
  const criacao = metadata.creationTime ? new Date(metadata.creationTime).getTime() : 0;
  return login && Math.abs(login - criacao) > 5000 ? new Date(login).toISOString() : null;
}

/** Situação de acesso para a ficha: já acessou, convite enviado ou sem convite; e se o último convite voltou. */
export async function situacaoAcesso(db: Firestore, auth: Auth, id: string): Promise<SituacaoAcesso> {
  let metadata: { lastSignInTime?: string | null; creationTime?: string | null };
  try {
    metadata = (await auth.getUser(id)).metadata;
  } catch {
    return { acesso: "desconhecido", quando: null };
  }
  const u = (await db.collection("usuarios").doc(id).get()).data() as DocUsuario | undefined;
  const acessou = ultimoAcesso(metadata, u);
  if (acessou) return { acesso: "acessou", quando: acessou };
  const enviado = u?.conviteEnviadoEm;
  if (!enviado) return { acesso: "sem_convite", quando: null };
  const email = await ultimoEmail(db, id, "convite");
  const naoEntregue = email && (email.status === "bounce" || email.status === "soft_bounce") ? (email.motivo ?? "sem motivo informado") : null;
  return { acesso: "convite_enviado", quando: dataIsoCompleta(enviado), naoEntregue };
}

const dataIsoCompleta = (v: unknown) => {
  const d = v instanceof Date ? v : (v as { toDate?: () => Date })?.toDate?.();
  return d ? d.toISOString() : null;
};

// ---------------------------------------------------------------- convite

async function mandarConvite({ db, correio, segredo, siteUrl, agora = new Date() }: DepsUsuarios, uid: string, email: string): Promise<boolean> {
  // Sem o segredo dos códigos (ambiente ainda não configurado) o convite não sai; o cadastro fica e reenvia depois.
  if (segredo.length < 16) return false;
  const codigo = await gerarCodigo(db, segredo, email, "convite", agora, true);
  const ok = await enviarRegistrando(db, correio, emailConvite(email, codigo, siteUrl), uid);
  if (ok) await db.collection("usuarios").doc(uid).update({ conviteEnviadoEm: agora });
  return ok;
}

/** Reenvia o convite a quem ainda não criou a senha. */
export async function reenviarConvite(deps: DepsUsuarios, ator: Ator | null, id: string): Promise<string> {
  exigir(ator, "cadastros.usuarios", "editar", "Você não tem permissão para reenviar convites.");
  const { db, auth } = deps;
  let email: string | undefined;
  let ultimoLogin: string | null;
  try {
    const u = await auth.getUser(id);
    email = u.email;
    ultimoLogin = ultimoAcesso(u.metadata, (await db.collection("usuarios").doc(id).get()).data() as DocUsuario | undefined);
  } catch {
    throw new ErroRegra("Usuário não encontrado.");
  }
  if (!email) throw new ErroRegra("Usuário não encontrado.");
  if (ultimoLogin) throw new ErroRegra('Essa pessoa já criou a senha e acessou o sistema. Se esqueceu a senha, ela usa "Esqueci minha senha".');
  if (!(await mandarConvite(deps, id, email))) throw new ErroRegra("Não foi possível enviar o convite agora. Tente de novo em instantes.");
  await registrarLogAvulso(db, ator.uid, "usuario.reenviar_convite", "usuario", id);
  return `Convite reenviado para ${email}.`;
}

// ---------------------------------------------------------------- salvar

export type ResultadoUsuario = { mensagem: string; id: string; convite?: "enviado" | "falhou" };

/**
 * Cria (com convite por e-mail) ou edita uma pessoa. A gravação, a unicidade de CPF, celular e e-mail
 * e o log vão numa transação só. Na criação, a conta do Auth nasce antes; se a transação falhar, ela é apagada.
 */
export async function salvarUsuario(deps: DepsUsuarios, ator: Ator | null, bruto: DadosUsuario): Promise<ResultadoUsuario> {
  const { db, auth, agora = new Date() } = deps;
  const novo = !(bruto as { id?: unknown } | null)?.id;
  exigir(ator, "cadastros.usuarios", novo ? "criar" : "editar", novo ? "Você não tem permissão para cadastrar usuários." : "Você não tem permissão para salvar usuários.");
  const d: DadosUsuario = validarEntrada(usuarioSchema, bruto);

  const email = d.email.trim().toLowerCase();
  const nome = maiusc(d.nome);
  const cpf = so(d.cpf);
  const celular = so(d.celular);
  const subtipoId = d.subtipo_id || null;
  const ficha = d.ficha ? fichaParaDoc(d.ficha, d.data_nascimento) : undefined;

  if (subtipoId) {
    const st = await db.collection("subtipos").doc(subtipoId).get();
    if (!st.exists || (st.data() as { perfil: string }).perfil !== d.perfil) throw new ErroRegra("O sub-tipo não pertence a esse perfil.");
  }
  if (!(await db.collection("perfis").doc(d.perfil).get()).exists) throw new ErroRegra("Escolha o perfil.");

  let uid = d.id ?? "";
  if (novo) {
    // Confere o e-mail antes de criar a conta, para não criar e apagar à toa.
    if ((await db.collection("unicos").doc(chaveUnica("email", email)).get()).exists) throw new ErroRegra("Já existe um usuário com esse e-mail.");
    uid = randomUUID();
    try {
      await auth.createUser({ uid, email, displayName: nome, emailVerified: false });
    } catch (e) {
      const code = (e as { code?: string }).code ?? "";
      if (code.includes("email-already-exists")) throw new ErroRegra("Já existe uma conta com esse e-mail.");
      throw e;
    }
  }

  try {
    await db.runTransaction(async (tx) => {
      const ref = db.collection("usuarios").doc(uid);
      const s = await tx.get(ref);
      if (!novo && !s.exists) throw new ErroRegra("Usuário não encontrado.");
      const atual = s.exists ? (s.data() as DocUsuario) : null;
      if (atual?.excluidoEm) throw new ErroRegra("Usuário não encontrado.");
      const perfilAtual = atual?.perfil ?? null;

      // Regras do salvar_usuario (27/11/2026).
      if (d.perfil === "atleta" && (novo || perfilAtual !== "atleta"))
        throw new ErroRegra("O perfil Atleta só entra pelo cadastro no celular ou pela planilha em 3.3 Inscrições.");
      if (d.perfil === "visitante" && (novo || perfilAtual !== "visitante")) throw new ErroRegra("O perfil Visitante só entra pelo cadastro no celular.");
      if ((d.perfil === "admin" || perfilAtual === "admin") && d.perfil !== perfilAtual && !ehAdmin(ator))
        throw new ErroRegra("Somente o Admin pode dar ou tirar o perfil Admin.");
      if (uid === ator.uid && perfilAtual === "admin" && d.perfil !== "admin") throw new ErroRegra("Você não pode tirar o seu próprio perfil Admin.");
      if (uid === ator.uid && d.ativo === false) throw new ErroRegra("Você não pode inativar o seu próprio usuário.");

      // Unicidade: CPF nunca libera; celular e e-mail também ficam presos ao dono.
      const [donoCpf, donoCel, donoEmail] = await Promise.all([
        donoDe(tx, db, "cpf", cpf),
        celular !== (atual?.celular ?? "") ? donoDe(tx, db, "celular", celular) : Promise.resolve(null),
        novo ? donoDe(tx, db, "email", email) : Promise.resolve(null),
      ]);
      if (donoCpf && donoCpf.id !== uid) throw new ErroRegra("Já existe uma pessoa cadastrada com esse CPF.");
      if (donoEmail && donoEmail.id !== uid) throw new ErroRegra("Já existe um usuário com esse e-mail.");
      if (donoCel && donoCel.id !== uid) {
        const outro = (await tx.get(db.collection("usuarios").doc(donoCel.id))).data() as DocUsuario | undefined;
        throw new ErroRegra(`Esse celular já está no cadastro de ${outro?.nome || outro?.email || "outra pessoa"}.`);
      }

      const dados: Partial<DocUsuario> = {
        nome,
        cpf,
        celular,
        dataNascimento: ou(d.data_nascimento),
        genero: ou(d.genero),
        ativo: d.ativo,
        perfil: d.perfil,
        subtipoId,
        atualizadoEm: agora,
        ...(ficha ? { fichaAtleta: ficha } : {}),
      };
      if (novo) tx.create(ref, { ...dados, email, conviteEnviadoEm: null, criadoEm: agora } as DocUsuario);
      else tx.update(ref, dados);
      trocarUnico(tx, db, "cpf", atual?.cpf ?? null, cpf, { colecao: "usuarios", id: uid }, agora);
      trocarUnico(tx, db, "celular", atual?.celular ?? null, celular, { colecao: "usuarios", id: uid }, agora);
      if (novo) trocarUnico(tx, db, "email", null, email, { colecao: "usuarios", id: uid }, agora);
      registrarLog(tx, db, ator.uid, novo ? "usuario.criar" : "usuario.editar", "usuario", uid, { nome, perfil: d.perfil, subtipoId, ativo: d.ativo, fichaAtleta: Boolean(ficha) }, agora);
    });
  } catch (e) {
    if (novo) await auth.deleteUser(uid).catch(() => undefined);
    throw e;
  }

  // Situação no Auth acompanha o cadastro: inativo não entra nem com a senha certa.
  if (!novo) await auth.updateUser(uid, { disabled: !d.ativo, displayName: nome }).catch(() => undefined);
  if (!novo && !d.ativo) await auth.revokeRefreshTokens(uid).catch(() => undefined);

  if (novo) {
    const ok = await mandarConvite(deps, uid, email);
    return {
      id: uid,
      convite: ok ? "enviado" : "falhou",
      mensagem: ok ? `${nome} cadastrado(a). O convite para criar a senha foi enviado para ${email}.` : `${nome} cadastrado(a), mas o convite não saiu agora.`,
    };
  }
  return { id: uid, mensagem: "Alterações salvas." };
}
