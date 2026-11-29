import type { Metadata } from "next";
import { Brand } from "@/components/Brand";
import { ConfigPending } from "@/components/ConfigPending";
import { ForgotPasswordFlow } from "@/app/esqueci-senha/ForgotPasswordFlow";
import { firebaseConfigurado } from "@/lib/env";

export const metadata: Metadata = { title: "Orizon Pass: Criar senha" };

type SearchParams = Promise<{ email?: string; codigo?: string }>;

/** Destino do botão do e-mail de convite (traz e-mail e código) ou de quem digita o código à mão. */
export default async function CriarSenhaPage({ searchParams }: { searchParams: SearchParams }) {
  const { email, codigo } = await searchParams;
  return (
    <div className="page">
      <main className="card">
        <Brand />
        {firebaseConfigurado ? (
          <ForgotPasswordFlow modo="convite" emailInicial={email ?? ""} codigoInicial={codigo ?? ""} />
        ) : (
          <ConfigPending />
        )}
      </main>
    </div>
  );
}
