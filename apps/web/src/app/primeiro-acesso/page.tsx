import { redirect } from "next/navigation";

/**
 * Primeiro acesso PAUSADO na web (Gilmar, 27/11/2026): pelo protótipo aprovado, na web os perfis
 * já vêm cadastrados e o primeiro acesso do Visitante será só no celular.
 * O componente antigo (PrimeiroAcessoFlow) saiu na migração de stack de 28/11/2026 e fica no histórico do git
 * (commit b68a624); o autocadastro do Visitante será feito no app, pelo servidor.
 */
export default function PrimeiroAcessoPage() {
  redirect("/entrar");
}
