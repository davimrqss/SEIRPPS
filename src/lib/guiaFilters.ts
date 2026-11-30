/** Pesquisa parcial, sem diferenciar maiúsculas ou acentos. */
export function correspondeNomeGuia(nome: string, pesquisa: string): boolean {
  const normalizar = (valor: string) => valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLocaleLowerCase("pt-BR").trim();
  return normalizar(nome).includes(normalizar(pesquisa));
}

/** null representa todos os órgãos; uma lista vazia não seleciona nenhum. */
export function correspondeOrgao(
  guia: { orgao_id: string | null; orgao: string },
  selecionados: readonly string[] | null,
): boolean {
  return selecionados === null || selecionados.includes(guia.orgao_id ?? guia.orgao);
}