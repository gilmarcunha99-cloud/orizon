import Link from "next/link";
import { TERMOS_INICIAIS } from "@/lib/semente";
import { Brand } from "./Brand";

/**
 * Moldura das páginas públicas de Termos de uso e Política de privacidade.
 * A versão exibida é a mesma gravada em `termosVersao` pela semente: o aceite registrado no cadastro
 * aponta para o texto que a pessoa viu.
 */
export function DocumentoLegal({
  tipo,
  titulo,
  publicadoEm,
  children,
}: {
  tipo: "termos_uso" | "politica_privacidade";
  titulo: string;
  publicadoEm: string;
  children: React.ReactNode;
}) {
  const versao = TERMOS_INICIAIS.find((t) => t.tipo === tipo)?.versao ?? "1.0";
  return (
    <div className="page">
      <main className="card doc-legal">
        <Brand />
        <div className="head">
          <h1>{titulo}</h1>
          <span className="badge">Versão {versao}</span>
        </div>
        <p className="hint">Publicada em {publicadoEm}.</p>
        <article>{children}</article>
        <Link href="/entrar" className="link-strong center-link">
          Voltar para Entrar
        </Link>
      </main>
    </div>
  );
}
