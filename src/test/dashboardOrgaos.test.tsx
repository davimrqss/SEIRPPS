import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import Dashboard from "@/pages/Dashboard";

const estado = vi.hoisted(() => ({ caixaId: "ouroprev", exportar: vi.fn() }));
vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ activeCaixaId: estado.caixaId }) }));
vi.mock("@/hooks/useCaixa", () => ({ useCaixaAtiva: () => ({ data: { nome: estado.caixaId } }) }));
vi.mock("@/hooks/useCadastros", () => ({ useOrgaos: () => ({ data: [{ id: "educacao", nome: "Educação" }, { id: "saude", nome: "Saúde" }, { id: "camara", nome: "Câmara" }] }) }));
vi.mock("@/lib/relatorioPdf", () => ({ downloadRelatorioMensal: estado.exportar }));
vi.mock("@/components/ui/chart", () => ({ ChartContainer: () => null, ChartLegend: () => null, ChartLegendContent: () => null, ChartTooltip: () => null, ChartTooltipContent: () => null }));
vi.mock("@tanstack/react-query", () => ({
  useQuery: ({ queryKey }: { queryKey: string[] }) => ({
    isLoading: false,
    data: queryKey[0] === "folhas-dashboard" ? [
      { id: "1", orgao_id: "educacao", orgao: "Educação", centro_custo: "Educação", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 1000, base_calculo: 1000, valor_servidor: 140, valor_patronal: 220 },
      { id: "2", orgao_id: "saude", orgao: "Saúde", centro_custo: "Saúde", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 2000, base_calculo: 2000, valor_servidor: 280, valor_patronal: 440 },
      { id: "3", orgao_id: "camara", orgao: "Câmara", centro_custo: "Câmara", data_emissao: "2026-11-10", mes_referencia: "2026-12", remuneracao: 3000, base_calculo: 3000, valor_servidor: 420, valor_patronal: 660 },
    ] : [],
  }),
}));

afterEach(() => { cleanup(); estado.exportar.mockClear(); estado.caixaId = "ouroprev"; });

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