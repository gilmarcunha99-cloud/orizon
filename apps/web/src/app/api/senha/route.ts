import { NextResponse } from "next/server";
import { definirSenha } from "@/lib/senha";
import { corpoJson, depsSenha, mesmaSenha, respostaDeErro, texto } from "@/lib/servidor";

/** Última etapa do Esqueci minha senha e do Criar senha: grava a senha com o código conferido. */
export async function POST(req: Request) {
  try {
    const { email, codigo, senha } = await corpoJson(req);
    await definirSenha(depsSenha(), texto(email), texto(codigo), texto(senha), mesmaSenha);
    return NextResponse.json({ ok: true });
  } catch (e) {
    return respostaDeErro(e, "senha");
  }
}
