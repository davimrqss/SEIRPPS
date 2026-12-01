import { describe, expect, it } from "vitest";
import { guiaQuitada, montarNovosPagamentos } from "@/lib/pagamentos";

describe("Lançamento de pagamentos", () => {
  it("monta servidor e patronal juntos, cada um com seu valor e sua data", () => {
    const pagamentos = montarNovosPagamentos(
      "guia-1",
      { valor: 23000, data: "2026-11-10" },
      { valor: 15000, data: "2026-11-11" },
      "Repasse agrupado",
    );
    expect(pagamentos).toEqual([
      expect.objectContaining({ folha_id: "guia-1", natureza: "servidor", valor_recebido: 23000, data_pagamento: "2026-11-10T12:00:00" }),
      expect.objectContaining({ folha_id: "guia-1", natureza: "patronal", valor_recebido: 15000, data_pagamento: "2026-11-11T12:00:00" }),
    ]);
  });

  it("não exige as duas partes quando apenas uma foi preenchida", () => {
    expect(montarNovosPagamentos("guia-1", { valor: 0, data: "" }, { valor: 15000, data: "2026-11-11" }, "")).toHaveLength(1);
  });

  it("considera a guia quitada somente quando as duas partes estão cobertas", () => {
    expect(guiaQuitada(23000, 15000, 23000, 15000)).toBe(true);
    expect(guiaQuitada(23000, 15000, 23000, 14000)).toBe(false);
  });
});
