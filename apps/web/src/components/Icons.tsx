import { ArrowRight, Check, Eye, Lock, Mail } from "lucide-react";

/**
 * Ícones do login, da biblioteca lucide-react (tarefa 2.5 da migração, padrão do Vinco).
 * Mesmos nomes, tamanhos e cores de antes; as cores vêm das variáveis da marca em globals.css.
 */
const p = { "aria-hidden": true, absoluteStrokeWidth: false } as const;

export const MailIcon = () => <Mail {...p} size={20} strokeWidth={1.9} style={{ color: "var(--oz-placeholder)" }} />;
export const LockIcon = () => <Lock {...p} size={20} strokeWidth={1.9} style={{ color: "var(--oz-placeholder)" }} />;
export const EyeIcon = () => <Eye {...p} size={22} strokeWidth={2} />;
export const ArrowIcon = () => <ArrowRight {...p} size={20} strokeWidth={2.6} style={{ color: "var(--oz-orange)" }} />;
export const CheckIcon = () => <Check {...p} size={20} strokeWidth={2.6} style={{ color: "var(--oz-success)" }} />;
