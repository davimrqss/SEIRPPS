import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "@/pages/Dashboard";

const estado = vi.hoisted(() => ({
  caixaId: "ouroprev",
  exportar: vi.fn(),
  guias: null as null | Record<string, unknown>[],
  pagamentos: [] as { folha_id: string; natureza: string; valor_recebido: number }[],
}));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ activeCaixaId: estado.caixaId }) }));
vi.mock("@/hooks/useCaixa", () => ({ useCaixaAtiva: () => ({ data: { nome: estado.caixaId } }) }));
vi.mock("@/hooks/useCadastros", () => ({ useOrgaos: () => ({ data: [{ id: "educacao", nome: "Educação" }, { id: "saude", nome: "Saúde" }, { id: "camara", nome: "Câmara" }] }) }));
vi.mock("@/lib/relatorioPdf", () => ({ downloadRelatorioMensal: estado.exportar }));
vi.mock("@/components/ui/chart", () => ({ ChartContainer: () => null, ChartLegend: () => null, ChartLegendContent: () => null, ChartTooltip: () => null, ChartTooltipContent: () => null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false,
    data: queryKey[0] === "folhas-dashboard" ? estado.guias ?? [
      { id: "1", orgao_id: "educacao", orgao: "Educação", centro_custo: "Educação", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 1000, base_calculo: 1000, valor_servidor: 140, valor_patronal: 220 },
      { id: "2", orgao_id: "saude", orgao: "Saúde", centro_custo: "Saúde", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 2000, base_calculo: 2000, valor_servidor: 280, valor_patronal: 440 },
      { id: "3", orgao_id: "camara", orgao: "Câmara", centro_custo: "Câmara", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 3000, base_calculo: 3000, valor_servidor: 420, valor_patronal: 660 },
    ] : estado.pagamentos,
  }),
}));

afterEach(() => {
  cleanup();
  estado.exportar.mockClear();
  estado.caixaId = "ouroprev";
  estado.guias = null;
  estado.pagamentos = [];
});

describe("Seleção de órgãos e exportação do Dashboard", () => {
  it("exporta somente os órgãos marcados e seus valores, usando o mês de emissão", () => {
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: /Órgãos do relatório:/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Todos os órgãos" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Educação" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Câmara" }));
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    const linhas = estado.exportar.mock.calls[0]?.[0];
    expect(linhas).toHaveLength(2);
    expect(linhas).toEqual(expect.arrayContaining([
      expect.objectContaining({ orgao: "Educação", mes: "2026-11", remuneracao: 1000, devidoServidor: 140, devidoPatronal: 220 }),
      expect.objectContaining({ orgao: "Câmara", mes: "2026-11", remuneracao: 3000, devidoServidor: 420, devidoPatronal: 660 }),
    ]));
  });

  it("compensa no PDF o pagamento de R$ 23 mil feito junto por dois centros do mesmo órgão", () => {
    estado.guias = [
      { id: "centro-pago", orgao_id: "ippn", orgao: "IPPN", centro_custo: "Centro A", data_emissao: "2026-11-10", mes_referencia: "2026-11", remuneracao: 100000, base_calculo: 100000, valor_servidor: 20000, valor_patronal: 0 },
      { id: "centro-sem-lancamento", orgao_id: "ippn", orgao: "IPPN", centro_custo: "Centro B", data_emissao: "2026-11-10", mes_referencia: "2026-11", remuneracao: 80000, base_calculo: 80000, valor_servidor: 15000, valor_patronal: 0 },
    ];
    estado.pagamentos = [{ folha_id: "centro-pago", natureza: "servidor", valor_recebido: 23000 }];
    render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    expect(estado.exportar.mock.calls[0]?.[0]).toEqual([
      expect.objectContaining({ orgao: "IPPN", devidoServidor: 35000, pagoServidor: 23000, saldoServidor: 12000 }),
    ]);
  });

  it("volta a incluir todos os órgãos ao trocar a caixa ativa", () => {
    const tela = render(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: /Órgãos do relatório:/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Saúde" }));
    estado.caixaId = "outra-caixa";
    tela.rerender(<Dashboard />);
    fireEvent.click(screen.getByRole("button", { name: "Exportar PDF" }));
    expect(estado.exportar.mock.calls[0]?.[0]).toHaveLength(3);
    expect(estado.exportar.mock.calls[0]?.[1]).toBe("outra-caixa");
  });
});