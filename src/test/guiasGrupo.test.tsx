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

afterEach(cleanup);

describe("Busca de guias por grupo", () => {
  it("combina dezembro e 13º nos modos grade e lista, permitindo voltar às normais", () => {
    render(<MemoryRouter><GuiasPDF /></MemoryRouter>);
    const filtroGrupo = screen.getByRole("option", { name: "Todos os grupos" }).closest("select")!;
    const filtroMes = screen.getByRole("option", { name: "Todos os meses" }).closest("select")!;
    fireEvent.change(filtroMes, { target: { value: "2026-12" } });
    fireEvent.change(filtroGrupo, { target: { value: "13" } });
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
    expect(screen.getByText("13º Salário", { selector: "div" })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /^Lista$/ }));
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
    fireEvent.change(filtroGrupo, { target: { value: "normal" } });
    expect(screen.getByText("Guia mensal")).toBeInTheDocument();
    expect(screen.queryByText("Guia natalina")).not.toBeInTheDocument();
    fireEvent.change(filtroGrupo, { target: { value: "todos" } });
    fireEvent.change(screen.getByRole("searchbox", { name: "Pesquisar guias pelo nome" }), { target: { value: "natalina" } });
    expect(screen.getByText("Guia natalina")).toBeInTheDocument();
    expect(screen.queryByText("Guia mensal")).not.toBeInTheDocument();
  });
});