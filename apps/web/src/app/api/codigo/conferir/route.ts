import { NextResponse } from "next/server";
import { conferirCodigoSenha } from "@/lib/senha";
import { corpoJson, depsSenha, respostaDeErro, texto } from "@/lib/servidor";

/** Esqueci minha senha e Criar senha, etapa do código: confere sem gastar o código. */
export async function POST(req: Request) {
  try {
    const { email, codigo } = await corpoJson(req);
    await conferirCodigoSenha(depsSenha(), texto(email), texto(codigo));
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e, "codigo/conferir");
  }
}
