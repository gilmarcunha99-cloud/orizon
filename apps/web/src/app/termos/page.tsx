import type { Metadata } from "next";
import { DocumentoLegal } from "@/components/DocumentoLegal";

export const metadata: Metadata = { title: "Orizon Pass: Termos de uso" };

/**
 * Termos de uso, versão 1.0. Texto redigido pela Laks em 28/11/2026 para revisão de Adriano e da Orizon Sports.
 * Os trechos entre colchetes são dados da empresa que faltam e precisam ser preenchidos antes da produção.
 * Mudou o texto: crie uma versão nova em termosVersao (o aceite antigo continua apontando para a versão aceita).
 */
export default function TermosPage() {
  return (
    <DocumentoLegal tipo="termos_uso" titulo="Termos de uso" publicadoEm="28/11/2026">
      <h2>1. Quem somos</h2>
      <p>
        O Orizon Pass é a plataforma da Orizon Sports ([razão social], CNPJ [número], com sede em [endereço]) para
        organizar eventos esportivos, como corridas de rua e torneios de beach tênis. Ela reúne o site de gestão, usado pela
        equipe da Orizon e por quem ela convida, e o aplicativo Orizon Pass, usado por atletas, visitantes e equipes dos eventos.
      </p>

      <h2>2. Aceite</h2>
      <p>
        Ao entrar no Orizon Pass, você concorda com estes Termos de uso e com a Política de privacidade. Se não concordar, não
        use a plataforma. No aplicativo, o aceite fica registrado com a data e a versão do texto.
      </p>

      <h2>3. Cadastro e acesso</h2>
      <ul>
        <li>No site, só entra quem foi cadastrado pela Orizon e recebeu o convite por e-mail para criar a própria senha.</li>
        <li>Cada pessoa tem um único cadastro, identificado pelo CPF, e um único perfil de acesso.</li>
        <li>Você é responsável por manter os seus dados corretos e por guardar a sua senha. Ninguém da Orizon vê nem define a sua senha.</li>
        <li>Se suspeitar que alguém usou a sua conta, troque a senha em &quot;Esqueci minha senha&quot; e avise a Orizon.</li>
        <li>Menores de 18 anos só participam de eventos com o responsável legal informado no cadastro.</li>
      </ul>

      <h2>4. Perfis e permissões</h2>
      <p>
        O que cada pessoa vê e faz depende do perfil atribuído pela Orizon (por exemplo, Diretor, Organizador, Coordenador,
        Staff, Atleta ou Visitante). As permissões podem mudar a qualquer momento, conforme a função da pessoa nos eventos.
      </p>

      <h2>5. Uso permitido</h2>
      <p>Ao usar o Orizon Pass, você se compromete a não:</p>
      <ul>
        <li>cadastrar dados falsos ou de outra pessoa sem autorização;</li>
        <li>acessar áreas ou informações que o seu perfil não libera;</li>
        <li>copiar, vender ou divulgar dados de atletas, clientes, fornecedores ou patrocinadores fora da finalidade do evento;</li>
        <li>tentar burlar a segurança, sobrecarregar ou interromper a plataforma.</li>
      </ul>
      <p>O uso fora destas regras pode levar à suspensão do acesso, sem prejuízo das medidas legais cabíveis.</p>

      <h2>6. Registro das ações</h2>
      <p>
        Para segurança de todos, as ações importantes feitas na plataforma (cadastros, alterações e acessos) ficam
        registradas com quem fez, o que fez e quando.
      </p>

      <h2>7. Disponibilidade</h2>
      <p>
        A Orizon trabalha para manter a plataforma disponível e segura, mas ela pode ficar fora do ar por manutenção ou por
        falhas de terceiros (internet, provedores de hospedagem e de e-mail). Sempre que possível, as manutenções são avisadas
        com antecedência.
      </p>

      <h2>8. Propriedade</h2>
      <p>
        A marca Orizon Sports, o Orizon Pass e o conteúdo da plataforma pertencem à Orizon Sports. O uso da plataforma não
        transfere nenhum direito sobre eles.
      </p>

      <h2>9. Mudanças nestes termos</h2>
      <p>
        Estes termos podem ser atualizados. Quando isso acontecer, a nova versão será publicada nesta página e, se a mudança for
        relevante, você será avisado e poderá ter de aceitá-la de novo para continuar usando a plataforma.
      </p>

      <h2>10. Contato e foro</h2>
      <p>
        Dúvidas sobre estes termos: [e-mail de contato da Orizon Sports]. Fica eleito o foro da comarca de [cidade e UF da sede],
        com renúncia a qualquer outro, salvo as hipóteses previstas no Código de Defesa do Consumidor.
      </p>
    </DocumentoLegal>
  );
}
