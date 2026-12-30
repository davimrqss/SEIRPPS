import { describe, expect, it } from "vitest";
import { buildRelatorioMensal, type LinhaRelatorio } from "@/lib/relatorioPdf";

const linha = (orgao: string, mes = "2026-01"): LinhaRelatorio => ({
  orgao, mes, remuneracao: 100000, base: 100000, devidoServidor: 14000,
  devidoPatronal: 22000, pagoServidor: 10000, pagoPatronal: 20000,
  saldoServidor: 4000, saldoPatronal: 2000,
});
const texto = (doc: ReturnType<typeof buildRelatorioMensal>, page: number) =>
  JSON.stringify(doc.internal.pages[page]);

describe("Relatório por órgão", () => {
  it("abre com capa da caixa e mantém pizza e evolução nas páginas dos órgãos", () => {
    const doc = buildRelatorioMensal([linha("Educação")], "IPPN", "2026");
    expect(texto(doc, 1)).toContain("IPPN");
    expect(texto(doc, 1)).toContain("Elaborado por");
    expect(texto(doc, 1)).not.toContain("Educa");
    expect(texto(doc, 2)).toContain("Distribui");
    expect(texto(doc, 2)).toContain("Evolu");
  });
  it("inicia cada órgão em página própria sem misturar as linhas", () => {
    const doc = buildRelatorioMensal([linha("Educação"), linha("Saúde")], "IPPN", "2026");
    expect(doc.getNumberOfPages()).toBe(3);
    expect(texto(doc, 2)).toContain("Educa");
    expect(texto(doc, 2)).not.toContain("Saúde");
    expect(texto(doc, 3)).toContain("Saúde");
  });
  it("com 12 meses conserva uma página por órgão e continua períodos maiores sem misturar órgãos", () => {
    const meses = Array.from({ length: 12 }, (_, i) => linha("Prefeitura", `2026-${String(i + 1).padStart(2, "0")}`));
    expect(buildRelatorioMensal(meses, "IPPN", "2026").getNumberOfPages()).toBe(2);
    const longo = buildRelatorioMensal([...meses, linha("Prefeitura", "2027-01"), linha("Câmara")], "IPPN", "Todos");
    expect(longo.getNumberOfPages()).toBe(4);
    expect(texto(longo, 3)).toContain("Prefeitura");
    expect(texto(longo, 4)).toContain("Câmara");
  });
});
