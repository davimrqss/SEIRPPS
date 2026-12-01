export type NaturezaPagamento = "servidor" | "patronal";

export type PartePagamento = {
  valor: number;
  data: string;
};

/** Cria os dois lançamentos no mesmo envio, omitindo apenas partes sem valor. */
export function montarNovosPagamentos(
  folhaId: string,
  servidor: PartePagamento,
  patronal: PartePagamento,
  observacoes: string,
) {
  const partes: [NaturezaPagamento, PartePagamento][] = [["servidor", servidor], ["patronal", patronal]];
  return partes.filter(([, parte]) => parte.valor > 0).map(([natureza, parte]) => ({
    folha_id: folhaId,
    natureza,
    valor_pago: parte.valor,
    valor_recebido: parte.valor,
    data_pagamento: `${parte.data}T12:00:00`,
    observacoes: observacoes || null,
  }));
}

export function guiaQuitada(devidoServidor: number, devidoPatronal: number, pagoServidor: number, pagoPatronal: number) {
  return pagoServidor + 0.009 >= devidoServidor && pagoPatronal + 0.009 >= devidoPatronal;
}
