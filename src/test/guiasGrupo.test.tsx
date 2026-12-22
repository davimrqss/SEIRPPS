import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";
import GuiasPDF from "@/pages/GuiasPDF";

vi.mock("@/contexts/AuthContext", () => ({ useAuth: () => ({ activeCaixaId: "caixa" }) }));
vi.mock("@/hooks/usePermissions", () => ({ usePermissions: () => ({ canEditFolhas: false }) }));
vi.mock("@/hooks/useCaixa", () => ({ useCaixaAtiva: () => ({ data: undefined }), useLogoUrl: () => ({ data: undefined }) }));
vi.mock("@/hooks/useCadastros", () => ({ useOrgaos: () => ({ data: [] }) }));
vi.mock("@/components/FolhaActions", () => ({ FolhaActions: () => null }));
vi.mock("@/lib/guiaPdf", () => ({ previewGuia: vi.fn(), previewGuias: vi.fn() }));
vi.mock("@/components/ui/select", () => ({
  Select: ({ value, onValueChange, children }) => <select value={value} onChange={(event) => onValueChange(event.target.value)}>{children}</select>,
  SelectTrigger: () => null,
  SelectValue: () => null,
  SelectContent: ({ children }) => <>{children}</>,
  SelectItem: ({ value, children }) => <option value={value}>{children}</option>,
}));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn() }),
  useQuery: ({ queryKey }) => ({
    isLoading: false,
    data: queryKey[0] === "folhas-guias" ? [
      { id: "normal", centro_custo: "Guia mensal", orgao: "Educação", orgao_id: "educacao", is_13: false, grupo_folha: "1 - Normal", data_emissao: "2026-12-10", mes_referencia: "2027-01", valor_servidor: 100, valor_patronal: 200 },
      { id: "decimo", centro_custo: "Guia natalina", orgao: "Educação", orgao_id: "educacao", is_13: true, grupo_folha: "2 - 13° Salário", data_emissao: "2026-12-10", mes_referencia: "2027-01", valor_servidor: 100, valor_patronal: 200 },
    ] : [],
  }),
}));

afterEach(() => { cleanup(); vi.useRealTimers(); });

describe("Busca de guias por grupo", () => {
  it("recolhe filtros e combina o calendário mensal com a caixa de 13º", () => {
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(new Date("2026-12-22T12:00:00"));
    render(<MemoryRouter><GuiasPDF /></MemoryRouter>);
    expect(screen.queryByRole("checkbox", { name: "Somente 13º Salário" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Mostrar filtros" }));
    fireEvent.click(screen.getByRole("button", { name: "Filtrar por mês de emissão" }));
    fireEvent.click(screen.getByRole("button", { name: "Próximo ano" }));
    fireEvent.click(screen.getByRole("button", { name: "janeiro de 2027" }));
    expect(screen.getByText("Nenhuma guia encontrada")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Filtrar por mês de emissão" }));
    fireEvent.click(screen.getByRole("button", { name: "Ano anterior" }));
    fireEvent.click(screen.getByRole("button", { name: "dezembro de 2026" }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Somente 13º Salário" }));
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Ocultar filtros/ }));
    expect(screen.queryByRole("checkbox", { name: "Somente 13º Salário" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Lista$/ }));
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Mostrar filtros/ }));
    fireEvent.click(screen.getByRole("checkbox", { name: "Somente 13º Salário" }));
    expect(screen.getByText("Guia mensal")).toBeInTheDocument();
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    fireEvent.change(screen.getByRole("searchbox", { name: "Pesquisar guias pelo nome" }), { target: { value: "natalina" } });
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Limpar filtros" }));
    expect(screen.getByRole("button", { name: "Filtrar por mês de emissão" })).toHaveTextContent("Todos os meses");
    vi.useRealTimers();
  });
});
