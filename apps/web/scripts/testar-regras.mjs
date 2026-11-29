// Trava as regras puras usadas pela tela e pelo servidor: documentos, telefones, datas, senha,
// máscaras e os textos derivados do catálogo e do patrocinador.
//
// Existe porque a migração de stack (docs/migracao/) vai reescrever toda a camada de dados e estas
// funções são a parte que sobrevive intacta; se alguma mudar sem querer, aparece aqui e não numa
// ficha gravada errado. As normalizações de caixa (maiusc, so) ainda vivem repetidas nas actions e
// nos componentes; quando forem extraídas para um *Regras.ts (tarefa 1.8 do plano), entram aqui.
//
// Uso (em apps/web): node scripts/testar-regras.mjs
import assert from "node:assert/strict";

const regras = "../src/app/(painel)/";
const { cpfOk, formatarCpf, idade } = await import(`${regras}plataforma/usuarioRegras.ts`);
const { cnpjOk, fixoOk, formatarCnpj, formatarCep, formatarTelefone } = await import(`${regras}cadastros/clienteRegras.ts`);
const { tipoDoCodigo, origemTexto, nomeDe, UNIDADES, TIPOS_ITEM } = await import(`${regras}cadastros/catalogoRegras.ts`);
const { participacaoTexto } = await import(`${regras}cadastros/patrocinadorRegras.ts`);
const { CATEGORIAS, MEIOS_PAGAMENTO } = await import(`${regras}cadastros/fornecedorRegras.ts`);
const { EMAIL_RE, passwordOk, PASSWORD_RULES, celularOk, formatarCelular, nascimentoOk, authErrorMessage } = await import(
  "../src/lib/validation.ts"
);

let casos = 0;
function caso(nome, fn) {
  casos++;
  try {
    fn();
  } catch (e) {
    console.error(`FALHOU: ${nome}\n  ${e.message}`);
    process.exit(1);
  }
}

// ---------------------------------------------------------------- CPF e CNPJ (dígitos verificadores)
caso("CPF válido com e sem máscara", () => {
  assert.equal(cpfOk("529.982.247-25"), true);
  assert.equal(cpfOk("52998224725"), true);
});
caso("CPF inválido: dígito errado, sequência repetida, tamanho errado", () => {
  assert.equal(cpfOk("52998224724"), false);
  assert.equal(cpfOk("11111111111"), false);
  assert.equal(cpfOk("5299822472"), false);
  assert.equal(cpfOk(""), false);
});
caso("CNPJ válido com e sem máscara", () => {
  assert.equal(cnpjOk("11.222.333/0001-81"), true);
  assert.equal(cnpjOk("11222333000181"), true);
});
caso("CNPJ inválido: dígito errado, sequência repetida, tamanho de CPF", () => {
  assert.equal(cnpjOk("11222333000180"), false);
  assert.equal(cnpjOk("00000000000000"), false);
  assert.equal(cnpjOk("52998224725"), false);
});

// ---------------------------------------------------------------- telefones
caso("celular: DDD + 9 dígitos começando com 9", () => {
  assert.equal(celularOk("(31) 99812-4410"), true);
  assert.equal(celularOk("31998124410"), true);
  assert.equal(celularOk("3136727600"), false, "fixo não é celular");
  assert.equal(celularOk("31898124410"), false, "não começa com 9");
});
caso("fixo: DDD + 8 dígitos começando de 2 a 5", () => {
  assert.equal(fixoOk("(31) 3672-7600"), true);
  assert.equal(fixoOk("3136727600"), true);
  assert.equal(fixoOk("3196727600"), false, "começa com 9");
  assert.equal(fixoOk("31998124410"), false, "celular não é fixo");
});

// ---------------------------------------------------------------- datas
caso("nascimento: no passado e até 120 anos", () => {
  assert.equal(nascimentoOk("1990-05-20"), true);
  assert.equal(nascimentoOk("2999-01-01"), false, "futuro");
  assert.equal(nascimentoOk("1800-01-01"), false, "mais de 120 anos");
  assert.equal(nascimentoOk("20/05/1990"), false, "formato errado");
});
caso("idade: completa em anos; 99 quando não informada", () => {
  const hoje = new Date();
  const ano = hoje.getFullYear();
  const mm = String(hoje.getMonth() + 1).padStart(2, "0");
  const dd = String(hoje.getDate()).padStart(2, "0");
  assert.equal(idade(`${ano - 18}-${mm}-${dd}`), 18, "faz 18 hoje");
  const amanha = new Date(hoje);
  amanha.setDate(amanha.getDate() + 1);
  const mm2 = String(amanha.getMonth() + 1).padStart(2, "0");
  const dd2 = String(amanha.getDate()).padStart(2, "0");
  assert.equal(idade(`${amanha.getFullYear() - 18}-${mm2}-${dd2}`), 17, "faz 18 amanhã: ainda 17");
  assert.equal(idade(""), 99);
});

// ---------------------------------------------------------------- senha e e-mail
caso("senha forte: 8 caracteres, minúscula, maiúscula, número e símbolo", () => {
  assert.equal(PASSWORD_RULES.length, 5);
  assert.equal(passwordOk("Orizon@2026"), true);
  assert.equal(passwordOk("orizon@2026"), false, "sem maiúscula");
  assert.equal(passwordOk("Orizon2026"), false, "sem símbolo");
  assert.equal(passwordOk("Or@26"), false, "curta");
});
caso("e-mail: regex simples, sem espaço, com @ e ponto no domínio", () => {
  assert.equal(EMAIL_RE.test("voce@email.com"), true);
  assert.equal(EMAIL_RE.test("voce@email"), false);
  assert.equal(EMAIL_RE.test("vo ce@email.com"), false);
});
caso("mensagens do Auth traduzidas", () => {
  assert.equal(authErrorMessage("Invalid login credentials"), "E-mail ou senha incorretos.");
  assert.equal(authErrorMessage("Token has expired or is invalid"), "Código inválido ou expirado. Peça um novo.");
  assert.equal(authErrorMessage("rate limit"), "Muitas tentativas. Aguarde alguns minutos.");
  assert.equal(authErrorMessage("qualquer outra coisa"), "Não foi possível concluir agora. Tente de novo.");
});
caso("mensagens do Firebase Auth traduzidas", () => {
  assert.equal(authErrorMessage("auth/invalid-credential"), "E-mail ou senha incorretos.");
  assert.equal(authErrorMessage("auth/wrong-password"), "E-mail ou senha incorretos.");
  assert.equal(authErrorMessage("auth/too-many-requests"), "Muitas tentativas. Aguarde alguns minutos.");
  assert.equal(authErrorMessage("auth/user-disabled"), "Usuário inativo. Fale com o administrador.");
  assert.equal(authErrorMessage("Usuario inativo"), "Usuário inativo. Fale com o administrador.");
});

// ---------------------------------------------------------------- máscaras
caso("máscaras de CPF, CNPJ, CEP, celular e telefone", () => {
  assert.equal(formatarCpf("52998224725"), "529.982.247-25");
  assert.equal(formatarCnpj("11222333000181"), "11.222.333/0001-81");
  assert.equal(formatarCep("30130010"), "30130-010");
  assert.equal(formatarCelular("31998124410"), "(31) 99812-4410");
  assert.equal(formatarTelefone("3136727600"), "(31) 3672-7600");
  assert.equal(formatarTelefone("31998124410"), "(31) 99812-4410");
  assert.equal(formatarTelefone(null), "");
});

// ---------------------------------------------------------------- catálogo e patrocinador
caso("catálogo: código da funcionalidade para tipo e numeração do menu", () => {
  assert.equal(tipoDoCodigo("cadastros.servicos"), "servico");
  assert.equal(tipoDoCodigo("cadastros.mercadorias"), "mercadoria");
  assert.equal(tipoDoCodigo("cadastros.equipamentos"), "equipamento");
  assert.equal(tipoDoCodigo("cadastros.clientes"), null);
  assert.deepEqual(
    Object.values(TIPOS_ITEM).map((t) => t.num),
    ["2.6", "2.7", "2.8"],
  );
});
caso("catálogo: origem do equipamento e nome de unidade", () => {
  assert.equal(origemTexto({ proprio: true, alugado: true }), "Próprio e alugado");
  assert.equal(origemTexto({ proprio: true, alugado: false }), "Próprio");
  assert.equal(origemTexto({ proprio: false, alugado: true }), "Alugado");
  assert.equal(nomeDe(UNIDADES, "por_atleta"), "Por atleta");
  assert.equal(UNIDADES.length, 11, "11 unidades de cobrança (spec 07)");
});
caso("fornecedor: 13 categorias e 8 meios de pagamento sem Outros", () => {
  assert.equal(CATEGORIAS.length, 13);
  assert.equal(MEIOS_PAGAMENTO.length, 8);
  assert.equal(MEIOS_PAGAMENTO.some((m) => m.v === "outros"), false);
});
caso("patrocinador: texto da participação", () => {
  assert.equal(participacaoTexto(["patrocinador", "expositor"]), "Patrocinador e expositor");
  assert.equal(participacaoTexto(["expositor"]), "Expositor");
});

console.log(`${casos} casos passaram`);
