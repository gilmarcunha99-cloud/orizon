# Login web: Entrar, Esqueci minha senha, Criar senha

Situação: no ar na homologação (PRs #2 a #5 e #8). Referência visual aprovada em 20/11: https://orizon-rho.vercel.app
Quem acessa: qualquer pessoa já cadastrada.

## Telas
| Endereço | Tela |
| --- | --- |
| `/entrar` | E-mail, senha (com mostrar/ocultar), "Manter conectado", link "Esqueci minha senha", botão Entrar |
| `/esqueci-senha` | 3 etapas: e-mail → código de 6 dígitos → nova senha → pronto |
| `/criar-senha` | Destino do convite: o botão do e-mail traz e-mail e código e a tela confere sozinha; sem o botão, a pessoa digita e-mail e código → criar senha → pronto |
| `/primeiro-acesso` | Desligado na web: redireciona para `/entrar` (Gilmar pausou em 27/11; o fluxo fica para o celular) |

As telas Entrar mantêm a frase dos Termos de uso e da Política de privacidade e a "Versão 1.0.0" (16/11).

## Regras
- Ao entrar com sucesso, vai para `/inicio`.
- "Manter conectado" marcado: a sessão dura 14 dias. Desmarcado: termina ao fechar o navegador (migração de stack, 28/11/2026).
- Quem já tem sessão válida e abre `/entrar` vai direto para `/inicio`.
- Usuário inativo ou excluído não entra, mesmo com a senha certa.
- Sair encerra a sessão em todos os navegadores da pessoa.
- Senha forte: 8 caracteres, 1 minúscula, 1 maiúscula, 1 número e 1 símbolo, mostrados como lista de conferência.
- Código de 6 dígitos vale 24 horas, aceita 5 tentativas erradas e pode ser pedido de novo depois de 60 segundos. Um código ativo por e-mail: pedir outro invalida o anterior.
- Esqueci minha senha não revela se o e-mail tem cadastro: a tela segue para o código em qualquer caso. Usuário inativo não recebe código.
- Ao gravar a senha (redefinida ou criada pelo convite), a pessoa já entra e "Continuar" leva para `/inicio`.

## Mensagens
| Situação | Mensagem |
| --- | --- |
| Campos vazios ou e-mail inválido | Preencha e-mail e senha. |
| Senha errada | E-mail ou senha incorretos. |
| E-mail não confirmado | Confirme seu e-mail antes de entrar. |
| Código errado ou vencido | Código inválido ou expirado. Peça um novo. |
| Muitas tentativas | Muitas tentativas. Aguarde alguns minutos. |
| Senha igual à anterior | A nova senha precisa ser diferente da anterior. |
| Usuário inativo | Usuário inativo. Fale com o administrador. |

## E-mails
Convite (código e botão "Criar minha senha"), redefinir senha e código de acesso. Modelos em `apps/web/src/lib/emails.ts`, com as cores de `packages/brand`.
Saem pelo Mailgrid da Laks, remetente `orizon@laks.net.br` (decisão de Adriano, 28/11/2026). Cada envio fica registrado e o webhook do Mailgrid marca entregue ou não entregue.

## Pendente
- Remetente com o domínio da Orizon (`orizonsportss.com.br`) antes da produção: verificar SPF e DKIM no Mailgrid e trocar só `MAILGRID_FROM`.
- Login do celular (aprovado em 20/11, artifact "Orizon Pass Mobile"): entrar com digital; e-mail não encontrado = autocadastro como Visitante.
