import { NextResponse } from "next/server";
import { pedirCodigoRecuperacao } from "@/lib/senha";
import { corpoJson, depsSenha, respostaDeErro, texto } from "@/lib/servidor";

/** Esqueci minha senha, etapa 1: manda o código de 6 dígitos (sem revelar se o e-mail existe). */
export async function POST(req: Request) {
  try {
    const { email } = await corpoJson(req);
    await pedirCodigoRecuperacao(depsSenha(), texto(email));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e, "codigo");
  }
}
