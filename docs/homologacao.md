# Configurar o ambiente de homologação

Stack nova (migração de 28/11/2026): Firebase (Firestore e Authentication), e-mail pelo Mailgrid da Laks, site Next.js.
Os passos que dependem de conta são feitos pelo Adriano; o restante já está no repositório. Nenhuma senha, chave ou
token passa por chat, código ou commit.

## Situação em 28/11/2026

| Item | Situação |
| --- | --- |
| Projetos Firebase `orizon-homolog` e `orizon-prod` | **Pendente (Adriano)** |
| `service-account.json` de homologação em `apps/web/` | **Pendente (Adriano)** |
| Mailgrid da Laks (`cloud25.mailgrid.net.br`, remetente `orizon@laks.net.br`) | Conta definida; falta `MAILGRID_PASS` no `.env.local` |
| `MAILGRID_WEBHOOK_TOKEN` e `CODIGO_SEGREDO` | **Pendente (Adriano)** |
| Host da Laks (mesmo do Vinco) e domínios | Fase 3 da migração |
| Homologação local nos emuladores | Feita em 28/11 (ver seção 7) |

## 1. Firebase: criar os projetos

1. No console do Firebase, crie `orizon-homolog` e `orizon-prod` (nomes já registrados em `.firebaserc`).
2. Em cada um: **Firestore Database** em modo nativo, região `southamerica-east1`; **Authentication** com o provedor
   **E-mail/senha** ligado.
3. **Configurações do projeto › Seus apps › Web**: registre o app web e anote a configuração pública
   (`apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`). Ela não é segredo.
4. **Configurações do projeto › Contas de serviço › Gerar nova chave privada**: baixe o arquivo e salve como
   `apps/web/service-account.json` (fica fora do git). No host, o mesmo JSON vai inteiro na variável
   `FIREBASE_SERVICE_ACCOUNT_KEY`.

## 2. Variáveis do site

Copie `apps/web/.env.example` para `apps/web/.env.local` e preencha:

- `NEXT_PUBLIC_APP_ENV` = `homolog` e `NEXT_PUBLIC_APP_URL` = endereço público da homologação (vai nos links dos e-mails)
- `NEXT_PUBLIC_FIREBASE_*` = configuração pública do passo 1.3
- `MAILGRID_PASS` = senha SMTP de `orizon@laks.net.br`
- `MAILGRID_WEBHOOK_TOKEN` e `CODIGO_SEGREDO` = dois valores aleatórios longos e diferentes. Para gerar:

  ```powershell
  -join ((1..48) | ForEach-Object { '{0:x}' -f (Get-Random -Max 16) })
  ```

Conferir a ligação (mostra o projeto e as coleções, nunca a chave): `npm run conferir-firebase`.

## 3. Banco: regras, índices e dados de referência

Em `apps/web`, com o `service-account.json` de homologação:

```powershell
firebase deploy --only firestore -P homolog --config ../../firebase.json
```

```powershell
npm run semear -- -P homolog
```

O primeiro publica `firestore.rules` e `firestore.indexes.json`. O segundo grava os 10 perfis do sistema com as
permissões iniciais, os 6 sub-tipos e os termos 1.0; ele recusa se a credencial for de outro projeto e pode rodar de
novo sem duplicar nada.

## 4. Mailgrid: webhook de entrega

Quando o site estiver no host, cadastre no painel do Mailgrid o endpoint `https://<endereço>/api/webhooks/mailgrid`
com o cabeçalho `Authorization: Bearer <MAILGRID_WEBHOOK_TOKEN>`. A conta atende vários sistemas: o site só aceita
eventos do remetente `orizon@laks.net.br` e ignora os outros com 200.

## 4.1 Construir e subir a imagem

Numa máquina com Docker, em `apps/web`:

```powershell
npm run imagem -- homolog --env-file caminho\publico-homolog.env
```

O arquivo só precisa das `NEXT_PUBLIC_*` (configuração pública); qualquer outra variável nele é ignorada. O comando recusa se o projeto Firebase não for o do ambiente pedido. No fim ele mostra o `docker run`; os segredos de servidor entram ali, por um arquivo que só existe no host. Conferir depois: `/api/saude?completo=1` responde `ok` com `firebase: ok`.

## 5. Criar o Admin

O Admin recebe o convite por e-mail (código de 6 dígitos e botão **Criar minha senha**) e cria a própria senha.

```powershell
npm run criar-admin -- -P homolog email@exemplo.com "Nome da pessoa"
```

## 6. App de celular (Android)

```powershell
cd apps/mobile
Copy-Item env/homolog.example.json env/homolog.json
flutter build apk --flavor homolog --dart-define-from-file=env/homolog.json
```

Preencha `env/homolog.json` com a configuração do app Android do projeto `orizon-homolog` (fica fora do git).
Nenhum `google-services.json` é necessário: as opções do Firebase vão por `--dart-define`.

## 7. Homologação local com os emuladores (sem conta nenhuma)

Para testar as telas na máquina, sem projeto real e sem enviar e-mail:

1. Na raiz: `firebase emulators:start --only auth,firestore --project demo-orizon`.
2. Em `apps/web`, suba o site com `FIRESTORE_EMULATOR_HOST=127.0.0.1:8080`, `FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`,
   `NEXT_PUBLIC_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099`, `NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-orizon` e uma
   `NEXT_PUBLIC_FIREBASE_API_KEY` qualquer.
3. Com os emuladores ligados, nenhum e-mail real sai: o convite e os códigos aparecem no terminal do `next dev`.
4. Regras do Firestore: `npm run test:regras` (sobe o emulador sozinho).
5. Homologação automática das telas: `npm run test:telas` sobe os emuladores e o site e confere login, código, senha, permissões por perfil, as 10 telas, termos, saúde e webhook.

O modo emulador só existe fora de produção e com as duas variáveis de emulador definidas.
