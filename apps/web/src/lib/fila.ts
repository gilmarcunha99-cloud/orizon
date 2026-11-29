/**
 * Id da fila do Mailgrid na resposta SMTP de aceitação (ex.: "250 OK id=1rDPyZ-0006kJ-2N").
 * É a chave que o webhook de entrega manda em `msgid`. O Message-ID do Nodemailer (<uuid@host>)
 * nunca casa com o webhook: o Vinco perdeu o rastreamento inteiro por gravar o id errado.
 * Null quando nada bate: melhor vazio do que um id que nunca vai casar.
 */
export function extrairIdDaFila(resposta: string | null): string | null {
  if (!resposta) return null;
  const porChave = resposta.match(/\bid=([A-Za-z0-9-]{8,})/i) ?? resposta.match(/queued as ([A-Za-z0-9-]{8,})/i);
  if (porChave) return porChave[1];
  const solto = resposta.match(/\b([A-Za-z0-9]{6}-[A-Za-z0-9]{6}-[A-Za-z0-9]{2,})\b/);
  return solto ? solto[1] : null;
}
