import { NextResponse, type NextRequest } from "next/server";

/** Rotas que exigem login. */
const PROTEGIDAS = ["/inicio", "/m/"];

/**
 * Proxy (o antigo middleware do Next 15). Barreira rápida: sem o cookie de sessão, rota protegida vai para /entrar.
 * A validação de verdade (assinatura, revogação, usuário ativo) é feita no layout do painel,
 * que roda no Node com o Admin SDK (padrão do Vinco).
 */
export function proxy(request: NextRequest) {
  const caminho = request.nextUrl.pathname;
  if (PROTEGIDAS.some((p) => caminho.startsWith(p)) && !request.cookies.get("__session")?.value) {
    const url = request.nextUrl.clone();
    url.pathname = "/entrar";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|api/|icon.svg|logo-orizon-sports.svg).*)"],
};
