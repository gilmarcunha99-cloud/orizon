export function ConfigPending() {
  return (
    <p className="notice" role="status">
      O acesso deste ambiente ainda não foi configurado. As variáveis do Firebase precisam ser cadastradas no servidor.
    </p>
  );
}
