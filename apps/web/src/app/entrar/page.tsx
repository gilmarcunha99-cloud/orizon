import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Brand } from "@/components/Brand";
import { ConfigPending } from "@/components/ConfigPending";
import { Legal } from "@/components/Legal";
import { firebaseConfigurado } from "@/lib/env";
import { usuarioAtual } from "@/lib/sessao";
import { LoginForm } from "./LoginForm";

export const metadata: Metadata = { title: "Orizon Pass: Entrar" };
export const dynamic = "force-dynamic";

export default async function EntrarPage() {
  // Quem já tem sessão válida vai direto para o painel.
  if (await usuarioAtual()) redirect("/inicio");
  return (
    <div className="page">
      <main className="card">
        <Brand />
        {firebaseConfigurado ? <LoginForm /> : <ConfigPending />}
        <Legal />
      </main>
    </div>
  );
}
