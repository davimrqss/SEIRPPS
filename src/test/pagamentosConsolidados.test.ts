import { describe, expect, it } from "vitest";
import { saldoDevedorConsolidado } from "@/lib/guiaCalculations";

describe("Saldo devedor consolidado", () => {
  it("usa R$ 23 mil pagos em um centro para compensar o devido de R$ 15 mil do grupo", () => {
    const devidoTotal = 20000 + 15000;
    const pagoTotal = 23000;
    expect(saldoDevedorConsolidado(devidoTotal, pagoTotal)).toBe(12000);
    expect(saldoDevedorConsolidado(devidoTotal, pagoTotal)).not.toBe(15000);
  });

  it("zera o saldo quando os pagamentos agrupados cobrem todo o devido", () => {
    expect(saldoDevedorConsolidado(38000, 38000)).toBe(0);
  });
});
