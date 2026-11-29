import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { carregarPainel } from "@/lib/painel";
import { ehAdmin, pode } from "@/lib/acesso";
import { usuarioAtual } from "@/lib/sessao";
import { carregarPerfis, carregarSubtipos, carregarUsuario } from "../../../plataforma/dados";
import { UsuarioForm } from "../../../plataforma/UsuarioForm";
import { situacaoAcesso } from "../../../plataforma/acesso";
import type { DadosUsuario } from "../../../plataforma/usuarioRegras";
import { ClientePagina } from "../../../cadastros/ClientePagina";
import { FornecedorPagina } from "../../../cadastros/FornecedorPagina";
import { PatrocinadorPagina } from "../../../cadastros/PatrocinadorPagina";

type Params = Promise<{ codigo: string; id: string }>;
type Busca = Promise<{ salvo?: string }>;

/** Id de documento: UUID dos cadastros novos ou uid do Firebase (contas criadas pelo app). */
const ID_DOC = /^[A-Za-z0-9_-]{6,128}$/;

export const metadata: Metadata = { title: "Orizon Pass: Cadastro" };

/** 2.1 Usuários: cadastro (id = "novo") e edição de uma pessoa. */
export default async function UsuarioPage({ params, searchParams }: { params: Params; searchParams: Busca }) {
  const { codigo, id } = await params;
  const { salvo } = await searchParams;
  if (codigo === "cadastros.clientes" && (id === "novo" || ID_DOC.test(id))) return <ClientePagina id={id} salvo={salvo} />;
  if (codigo === "cadastros.fornecedores" && (id === "novo" || ID_DOC.test(id))) return <FornecedorPagina id={id} salvo={salvo} />;
  if (codigo === "cadastros.patrocinadores" && (id === "novo" || ID_DOC.test(id))) return <PatrocinadorPagina id={id} salvo={salvo} />;
  if (codigo !== "cadastros.usuarios" || (id !== "novo" && !ID_DOC.test(id))) notFound();

  const painel = await carregarPainel();
  const item = painel?.modulos.flatMap((m) => m.itens).find((i) => i.codigo === codigo);
  if (!item) notFound();

  const ator = await usuarioAtual();
  const podeAqui = pode(ator, codigo, id === "novo" ? "criar" : "editar");
  const [perfis, subtipos, usuario] = await Promise.all([
    carregarPerfis(),
    carregarSubtipos(),
    id === "novo" || !podeAqui ? Promise.resolve(null) : carregarUsuario(id),
  ]);
  if (id !== "novo" && podeAqui && !usuario) notFound();
  const acesso = id !== "novo" && podeAqui ? await situacaoAcesso(id) : undefined;

  const vazio: DadosUsuario = {
    nome: "",
    email: "",
    cpf: "",
    celular: "",
    data_nascimento: "",
    genero: "",
    ativo: true,
    perfil: "",
    subtipo_id: "",
    ficha: null,
  };
  const titulo = usuario ? usuario.dados.nome || usuario.dados.email : "Novo usuário";

  return (
    <>
      <header className="crumb-bar">
        <div className="crumb">
          Cadastros <span aria-hidden="true">/</span> <Link href="/m/cadastros.usuarios">Usuários</Link>{" "}
          <span aria-hidden="true">/</span> <strong>{titulo}</strong>
        </div>
      </header>
      <div className="content">
        <div className="title-row">
          <span className="num-badge">{item.num}</span>
          <h1>{titulo}</h1>
        </div>
        {salvo === "1" && <p className="pl-ok">Usuário cadastrado. O convite para criar a senha foi enviado por e-mail.</p>}
        {salvo === "sem-convite" && (
          <p className="pl-erro">
            Usuário cadastrado, mas o e-mail de convite não saiu agora (limite de envios do ambiente de teste). Use{" "}
            <b>Enviar convite</b> no fim da ficha mais tarde.
          </p>
        )}
        {podeAqui ? (
          <UsuarioForm
            key={id}
            inicial={usuario?.dados ?? vazio}
            inscricoes={usuario?.inscricoes ?? []}
            perfis={perfis}
            subtipos={subtipos}
            souEu={ator?.uid === id}
            souAdmin={ehAdmin(ator)}
            acesso={acesso}
          />
        ) : (
          <p className="pl-erro">Você não tem permissão para {id === "novo" ? "cadastrar" : "editar"} usuários.</p>
        )}
      </div>
    </>
  );
}
