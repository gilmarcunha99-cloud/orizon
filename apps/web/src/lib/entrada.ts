import { z } from "zod";
import { ErroRegra } from "./acesso.ts";

/**
 * Validação da entrada das server actions com Zod 4 (tarefa 2.3 da migração, padrão do Vinco).
 * Tudo o que chega do navegador passa por um schema: tipos errados ou campos a mais nunca chegam às
 * regras de src/lib. As mensagens de regra são as mesmas dos specs (vêm das funções validar*).
 */

export const MSG_FORMATO = "Dados inválidos. Recarregue a página e tente de novo.";

// Qualquer erro de formato sem mensagem própria sai em português (nunca a mensagem padrão do Zod, em inglês).
z.config({ customError: () => MSG_FORMATO });

/** Texto obrigatório no formato (pode ser vazio: a regra de negócio decide). */
export const texto = () => z.string({ error: MSG_FORMATO });
export const marca = () => z.boolean({ error: MSG_FORMATO });
export const lista = () => z.array(z.string({ error: MSG_FORMATO }), { error: MSG_FORMATO });
/** Id de documento opcional; vazio vale como ausente (cadastro novo). */
export const idOpcional = () =>
  z
    .string({ error: MSG_FORMATO })
    .regex(/^[A-Za-z0-9_-]{0,128}$/, { error: MSG_FORMATO })
    .optional()
    .transform((v) => v || undefined);

/** Acrescenta a validação de regra (função que devolve a mensagem do spec ou null) ao schema de formato. */
export function comRegra<S extends z.ZodType>(schema: S, regra: (d: z.infer<S>) => string | null) {
  return schema.superRefine((d, ctx) => {
    const erro = regra(d);
    if (erro) ctx.addIssue({ code: "custom", message: erro });
  });
}

/** Confere a entrada e devolve os dados limpos (sem campos a mais). Lança ErroRegra com a primeira mensagem. */
export function validarEntrada<S extends z.ZodType>(schema: S, bruto: unknown): z.infer<S> {
  const r = schema.safeParse(bruto);
  if (!r.success) throw new ErroRegra(r.error.issues[0]?.message ?? MSG_FORMATO);
  return r.data;
}
