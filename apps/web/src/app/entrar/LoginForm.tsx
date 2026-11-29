"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { signInWithEmailAndPassword, signOut } from "firebase/auth";
import { ArrowIcon, MailIcon } from "@/components/Icons";
import { PasswordField } from "@/components/PasswordField";
import { authWeb } from "@/lib/firebase";
import { authErrorMessage, EMAIL_RE } from "@/lib/validation";

/** Entra com e-mail e senha no Firebase e troca o token por um cookie de sessão (/api/sessao). */
export async function abrirSessao(email: string, senha: string, manter = true): Promise<string | null> {
  try {
    const auth = authWeb();
    const cred = await signInWithEmailAndPassword(auth, email, senha);
    const idToken = await cred.user.getIdToken();
    const r = await fetch("/api/sessao", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ idToken, manter }),
    });
    await signOut(auth);
    if (!r.ok) {
      const { erro } = (await r.json().catch(() => ({}))) as { erro?: string };
      return authErrorMessage(erro);
    }
    return null;
  } catch (e) {
    return authErrorMessage((e as { code?: string; message?: string }).code ?? (e as Error).message);
  }
}

export function LoginForm() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [senha, setSenha] = useState("");
  const [manter, setManter] = useState(true);
  const [erro, setErro] = useState<string | null>(null);
  const [campos, setCampos] = useState({ email: false, senha: false });
  const [enviando, setEnviando] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const emailOk = EMAIL_RE.test(email.trim());
    const senhaOk = senha.length > 0;
    setCampos({ email: !emailOk, senha: !senhaOk });
    if (!emailOk || !senhaOk) {
      setErro("Preencha e-mail e senha.");
      return;
    }
    setErro(null);
    setEnviando(true);
    const falha = await abrirSessao(email.trim().toLowerCase(), senha, manter);
    setEnviando(false);
    if (falha) {
      setCampos({ email: true, senha: true });
      setErro(falha);
      return;
    }
    router.replace("/inicio");
    router.refresh();
  }

  return (
    <form className="card-form" noValidate style={{ display: "contents" }} onSubmit={onSubmit}>
      <div className="group">
        <label htmlFor="email">E-mail</label>
        <div className={`field ${campos.email ? "error" : ""}`}>
          <MailIcon />
          <input
            id="email"
            type="email"
            autoComplete="email"
            placeholder="voce@email.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
          />
        </div>
      </div>

      <div className="group">
        <PasswordField
          id="senha"
          label="Senha"
          value={senha}
          onChange={setSenha}
          autoComplete="current-password"
          placeholder="Sua senha"
          state={campos.senha ? "error" : undefined}
        />
        {erro && (
          <p className="msg-error" role="alert">
            {erro}
          </p>
        )}
      </div>

      <div className="row">
        <label className="check">
          <input type="checkbox" name="manter" checked={manter} onChange={(e) => setManter(e.target.checked)} /> Manter conectado
        </label>
        <Link href="/esqueci-senha" className="link-strong">
          Esqueci minha senha
        </Link>
      </div>

      <button type="submit" className="btn btn-primary" disabled={enviando}>
        {enviando ? "Entrando..." : "Entrar"}
        <ArrowIcon />
      </button>
    </form>
  );
}
