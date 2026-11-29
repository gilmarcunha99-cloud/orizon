import type { Metadata } from "next";
import { DocumentoLegal } from "@/components/DocumentoLegal";

export const metadata: Metadata = { title: "Orizon Pass: Política de privacidade" };

/**
 * Política de privacidade, versão 1.0, conforme a LGPD (Lei 13.709/2018). Texto redigido pela Laks em
 * 28/11/2026 para revisão de Adriano e da Orizon Sports. Os trechos entre colchetes são dados que faltam.
 * Mudou o texto: crie uma versão nova em termosVersao.
 */
export default function PrivacidadePage() {
  return (
    <DocumentoLegal tipo="politica_privacidade" titulo="Política de privacidade" publicadoEm="28/11/2026">
      <h2>1. Quem cuida dos seus dados</h2>
      <p>
        A Orizon Sports ([razão social], CNPJ [número], [endereço]) é a controladora dos dados pessoais tratados no Orizon Pass.
        O encarregado pelo tratamento de dados (DPO) pode ser contatado em [e-mail do encarregado].
      </p>

      <h2>2. Quais dados usamos</h2>
      <ul>
        <li>
          <strong>Cadastro:</strong> nome, e-mail, CPF, celular, data de nascimento e sexo.
        </li>
        <li>
          <strong>Ficha do atleta:</strong> cidade, UF, tamanho de camiseta, grupo ou assessoria, contato de emergência e, para
          menores de 18 anos, nome, CPF e celular do responsável legal.
        </li>
        <li>
          <strong>Saúde:</strong> tipo sanguíneo e observações de saúde ou alergias, quando informados. São dados sensíveis e
          só são usados para a segurança do atleta durante o evento.
        </li>
        <li>
          <strong>Participação:</strong> inscrições em eventos, papel em cada evento (por exemplo, Staff ou Atleta) e resultados.
        </li>
        <li>
          <strong>Empresas:</strong> dados de contato de clientes, fornecedores e patrocinadores, incluindo os dados para
          pagamento dos fornecedores.
        </li>
        <li>
          <strong>Uso da plataforma:</strong> data do último acesso, registro das ações feitas e situação dos e-mails enviados
          (entregue ou não entregue).
        </li>
      </ul>

      <h2>3. Para que usamos</h2>
      <ul>
        <li>Criar e manter o seu acesso, enviar o convite e os códigos para criar ou redefinir a senha.</li>
        <li>Organizar os eventos: inscrições, kits, credenciamento, equipes, resultados e contratos.</li>
        <li>Proteger a saúde e a segurança dos participantes durante os eventos.</li>
        <li>Cumprir obrigações legais e fiscais e registrar quem fez cada alteração, para segurança.</li>
      </ul>
      <p>
        As bases legais são a execução do contrato e dos procedimentos ligados a ele (inscrição e participação), o cumprimento
        de obrigação legal, o legítimo interesse da Orizon na organização e segurança dos eventos e, para os dados de saúde, a
        proteção da vida e da integridade física e o seu consentimento.
      </p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Os dados são compartilhados só com quem precisa deles para a plataforma funcionar:</p>
      <ul>
        <li>a equipe da Orizon, conforme o perfil de cada pessoa;</li>
        <li>
          fornecedores de tecnologia que operam a plataforma em nome da Orizon: hospedagem, banco de dados e autenticação
          (Google Firebase) e envio de e-mails (Mailgrid);
        </li>
        <li>autoridades, quando a lei exigir.</li>
      </ul>
      <p>
        Alguns desses serviços podem guardar dados em servidores fora do Brasil. Nesses casos, a transferência segue as regras da
        LGPD e os fornecedores adotam padrões de segurança compatíveis. A Orizon não vende dados pessoais.
      </p>

      <h2>5. Por quanto tempo guardamos</h2>
      <p>
        Os dados ficam guardados enquanto você tiver cadastro ativo e, depois disso, pelo tempo exigido por lei ou necessário
        para a Orizon se defender em processos. Os registros de acesso são guardados por pelo menos 6 meses, como pede o Marco
        Civil da Internet. Os códigos de acesso enviados por e-mail valem 24 horas e são apagados depois de usados.
      </p>

      <h2>6. Segurança</h2>
      <p>
        O acesso é protegido por senha forte, que só você conhece. Os dados trafegam criptografados, cada perfil só vê o que
        precisa e as ações importantes ficam registradas. Os códigos enviados por e-mail não são guardados em texto, só a
        assinatura deles.
      </p>

      <h2>7. Seus direitos</h2>
      <p>Você pode pedir, a qualquer momento:</p>
      <ul>
        <li>confirmação de que tratamos os seus dados e acesso a eles;</li>
        <li>correção de dados incompletos ou errados;</li>
        <li>anonimização, bloqueio ou eliminação de dados desnecessários;</li>
        <li>portabilidade dos dados;</li>
        <li>informação sobre com quem os dados foram compartilhados;</li>
        <li>revogação do consentimento, quando ele for a base do tratamento.</li>
      </ul>
      <p>
        Para exercer esses direitos, escreva para [e-mail do encarregado]. Você também pode reclamar à Autoridade Nacional de
        Proteção de Dados (ANPD).
      </p>

      <h2>8. Cookies</h2>
      <p>
        O site usa apenas um cookie essencial, que mantém a sua sessão depois que você entra. Ele não é usado para publicidade
        nem para rastrear a sua navegação em outros sites.
      </p>

      <h2>9. Mudanças nesta política</h2>
      <p>
        Esta política pode ser atualizada. A nova versão será publicada nesta página e, se a mudança for relevante, você será
        avisado.
      </p>
    </DocumentoLegal>
  );
}
