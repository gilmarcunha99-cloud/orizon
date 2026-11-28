import tokens from "../../../../packages/brand/tokens/tokens.json" with { type: "json" };

/**
 * Textos e HTML dos e-mails de acesso, reproduzindo os modelos aprovados que ficavam em
 * supabase/templates/ (convite, redefinir senha, código de acesso). As cores vêm de packages/brand.
 * Funções puras: testadas em scripts/testar-emails.mjs.
 */

export type TipoEmail = "convite" | "redefinir" | "acesso";
export type Mensagem = { para: string; assunto: string; html: string; texto: string; tipo: TipoEmail };

const c = tokens.color;
const COR = {
  fundo: c.brand.cloudMist,
  cartao: c.semantic.light.surface,
  texto: c.brand.deepHorizonBlue,
  destaque: c.orange["700"],
  caixaCodigo: c.gray["50"],
  textoFraco: c.gray["600"],
  botao: c.brand.deepHorizonBlue,
  textoBotao: c.semantic.light.textOnPrimary,
};

const escapar = (s: string) => s.replace(/[&<>"']/g, (x) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[x] as string);

function moldura(paragrafo: string, codigo: string, rodape: string, botao?: { texto: string; link: string }) {
  const linhaBotao = botao
    ? `<tr><td align="center" style="padding-top:24px"><a href="${escapar(botao.link)}" style="display:inline-block;background:${COR.botao};color:${COR.textoBotao};text-decoration:none;font-weight:600;border-radius:14px;padding:14px 28px">${escapar(botao.texto)}</a></td></tr>`
    : "";
  return `<!doctype html>
<html lang="pt-BR">
<body style="margin:0;background:${COR.fundo};font-family:Poppins,Arial,sans-serif;color:${COR.texto}">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px">
    <tr><td align="center">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:${COR.cartao};border-radius:20px;padding:32px">
        <tr><td style="font-size:22px;font-weight:700;padding-bottom:4px">Orizon <span style="color:${COR.destaque}">Pass</span></td></tr>
        <tr><td style="font-size:16px;line-height:1.5;padding:16px 0">${paragrafo}</td></tr>
        <tr><td align="center" style="font-size:32px;letter-spacing:8px;font-weight:700;background:${COR.caixaCodigo};border-radius:12px;padding:16px">${escapar(codigo)}</td></tr>
        ${linhaBotao}
        <tr><td style="font-size:12px;line-height:1.5;color:${COR.textoFraco};padding-top:24px">${rodape}</td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
}

/** Convite: código + botão que abre /criar-senha já com e-mail e código preenchidos. */
export function emailConvite(para: string, codigo: string, siteUrl: string): Mensagem {
  const link = `${siteUrl.replace(/\/$/, "")}/criar-senha?email=${encodeURIComponent(para)}&codigo=${encodeURIComponent(codigo)}`;
  return {
    para,
    tipo: "convite",
    assunto: "Seu convite para o Orizon Pass",
    html: moldura(
      "Você foi convidado(a) para o Orizon Pass. Toque no botão para criar a sua senha. Se preferir, use o código abaixo na tela <strong>Criar senha</strong>.",
      codigo,
      "O link e o código valem por 24 horas e só podem ser usados uma vez. Se você não pediu isto, ignore este e-mail.",
      { texto: "Criar minha senha", link },
    ),
    texto: `Você foi convidado(a) para o Orizon Pass.\n\nCódigo: ${codigo}\nCriar minha senha: ${link}\n\nO link e o código valem por 24 horas e só podem ser usados uma vez. Se você não pediu isto, ignore este e-mail.`,
  };
}

export function emailRedefinir(para: string, codigo: string): Mensagem {
  return {
    para,
    tipo: "redefinir",
    assunto: "Código para redefinir a sua senha do Orizon Pass",
    html: moldura(
      "Use o código abaixo para redefinir a sua senha do Orizon Pass.",
      codigo,
      "O código vale por 24 horas. Se você não pediu isto, ignore este e-mail.",
    ),
    texto: `Use o código abaixo para redefinir a sua senha do Orizon Pass.\n\nCódigo: ${codigo}\n\nO código vale por 24 horas. Se você não pediu isto, ignore este e-mail.`,
  };
}

export function emailCodigoAcesso(para: string, codigo: string): Mensagem {
  return {
    para,
    tipo: "acesso",
    assunto: "Seu código de acesso ao Orizon Pass",
    html: moldura(
      "Use o código abaixo para continuar o seu acesso ao Orizon Pass.",
      codigo,
      "O código vale por 24 horas. Se você não pediu isto, ignore este e-mail.",
    ),
    texto: `Use o código abaixo para continuar o seu acesso ao Orizon Pass.\n\nCódigo: ${codigo}\n\nO código vale por 24 horas. Se você não pediu isto, ignore este e-mail.`,
  };
}
