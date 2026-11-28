import type { Auth } from "firebase-admin/auth";
import type { Firestore } from "firebase-admin/firestore";
import { ErroRegra } from "./acesso.ts";
import { registrarLogAvulso } from "./auditoria.ts";
import { conferirCodigo, gerarCodigo, invalidarCodigo, MSG_INVALIDO, type TipoCodigo } from "./codigos.ts";
import { enviarRegistrando, type Correio } from "./correio.ts";
import { emailRedefinir } from "./emails.ts";
import { EMAIL_RE, passwordOk } from "./validation.ts";

/**
 * Esqueci minha senha e criar senha por convite (spec 01-login-web), no servidor:
 * e-mail, código de 6 dígitos e nova senha. Quem chama são as rotas /api/codigo e /api/senha.
 */

export type DepsSenha = { db: Firestore; auth: Auth; correio: Correio; segredo: string; agora?: Date };

const normalizar = (e: string) => e.trim().toLowerCase();

async function uidAtivo(db: Firestore, auth: Auth, email: string): Promise<string | null> {
  let uid: string;
  try {
    uid = (await auth.getUserByEmail(email)).uid;
  } catch {
    return null;
  }
  const u = await db.collection("usuarios").doc(uid).get();
  const d = u.data() as { ativo?: boolean; excluidoEm?: unknown } | undefined;
  return d && d.ativo !== false && !d.excluidoEm ? uid : null;
}

/**
 * Etapa 1 do Esqueci minha senha. Por segurança não revela se o e-mail existe: quem não tem cadastro
 * ativo simplesmente não recebe nada, e a tela segue igual.
 */
export async function pedirCodigoRecuperacao({ db, auth, correio, segredo, agora = new Date() }: DepsSenha, emailBruto: string) {
  const email = normalizar(emailBruto);
  if (!EMAIL_RE.test(email)) throw new ErroRegra("Informe um e-mail válido.");
  const uid = await uidAtivo(db, auth, email);
  if (!uid) return;
  const codigo = await gerarCodigo(db, segredo, email, "recuperar", agora);
  const ok = await enviarRegistrando(db, correio, emailRedefinir(email, codigo), uid);
  if (!ok) throw new ErroRegra("Não foi possível enviar o código agora. Tente de novo em instantes.");
}

/** Etapa 2: confere o código sem gastá-lo (ele ainda autoriza a gravação da senha na etapa 3). */
export async function conferirCodigoSenha({ db, segredo, agora = new Date() }: DepsSenha, emailBruto: string, codigo: string): Promise<TipoCodigo> {
  return conferirCodigo(db, segredo, normalizar(emailBruto), codigo, agora);
}

/**
 * Etapa 3: confere o código de novo, grava a senha e confirma o e-mail. O código só some depois que a
 * senha foi gravada. `mesmaSenha` diz se a senha nova é igual à atual (só no Esqueci minha senha).
 */
export async function definirSenha(
  { db, auth, segredo, agora = new Date() }: DepsSenha,
  emailBruto: string,
  codigo: string,
  senha: string,
  mesmaSenha?: (email: string, senha: string) => Promise<boolean>,
): Promise<{ uid: string; tipo: TipoCodigo }> {
  const email = normalizar(emailBruto);
  if (!passwordOk(senha)) throw new ErroRegra("A senha não atende às regras de segurança.");
  const tipo = await conferirCodigo(db, segredo, email, codigo, agora);
  const uid = await uidAtivo(db, auth, email);
  if (!uid) throw new ErroRegra(MSG_INVALIDO);
  if (tipo === "recuperar" && mesmaSenha && (await mesmaSenha(email, senha))) throw new ErroRegra("A nova senha precisa ser diferente da anterior.");
  await auth.updateUser(uid, { password: senha, emailVerified: true });
  await invalidarCodigo(db, email);
  await registrarLogAvulso(db, uid, tipo === "convite" ? "usuario.criar_senha" : "usuario.redefinir_senha", "usuario", uid);
  return { uid, tipo };
}
