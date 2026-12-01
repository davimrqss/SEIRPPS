import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import LancarPagamento from "@/pages/LancarPagamento";

const estado = vi.hoisted(() => ({
  insert: vi.fn(async () => ({ error: null })),
  updatePagamento: vi.fn(),
  updateGuia: vi.fn(),
  navigate: vi.fn(),
  pagamentos: [] as Record<string, unknown>[],
}));

vi.mock("react-router-dom", () => ({
  useNavigate: () => estado.navigate,
  useParams: () => ({ folhaId: "guia-1" }),
}));
vi.mock("@/hooks/use-toast", () => ({ useToast: () => ({ toast: vi.fn() }) }));
vi.mock("@tanstack/react-query", () => ({
  useQueryClient: () => ({ invalidateQueries: vi.fn(async () => undefined) }),
  useQuery: ({ queryKey }: { queryKey: string[] }) => queryKey[0] === "guia" ? {
    isLoading: false,
    data: {
      id: "guia-1", centro_custo: "Centro A", orgao: "IPPN", valor_servidor: 35000, valor_patronal: 15000,
      valor_suplementar: 0, salario_maternidade: 0, salario_familia: 0, aux_doenca: 0,
    },
  } : { data: estado.pagamentos },
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: {
    from: (table: string) => ({
      insert: estado.insert,
      update: (payload: Record<string, unknown>) => {
        if (table === "pagamentos") estado.updatePagamento(payload);
        else estado.updateGuia(payload);
        return { eq: vi.fn(async () => ({ error: null })) };
      },
    }),
  },
}));

afterEach(() => {
  cleanup();
  estado.insert.mockClear();
  estado.updatePagamento.mockClear();
  estado.updateGuia.mockClear();
  estado.navigate.mockClear();
  estado.pagamentos = [];
});

describe("Tela de pagamentos da guia", () => {
  it("envia servidor e patronal no mesmo clique", async () => {
    render(<LancarPagamento />);
    const valores = screen.getAllByPlaceholderText("0,00");
    const datas = screen.getAllByPlaceholderText("dd-mm-aaaa");
    fireEvent.change(valores[0], { target: { value: "23000" } });
    fireEvent.change(datas[0], { target: { value: "10112026" } });
    fireEvent.change(valores[1], { target: { value: "15000" } });
    fireEvent.change(datas[1], { target: { value: "11112026" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar pagamentos" }));

    await waitFor(() => expect(estado.insert).toHaveBeenCalledWith([
      expect.objectContaining({ natureza: "servidor", valor_recebido: 23000, data_pagamento: "2026-11-10T12:00:00" }),
      expect.objectContaining({ natureza: "patronal", valor_recebido: 15000, data_pagamento: "2026-11-11T12:00:00" }),
    ]));
  });

  it("edita manualmente o valor e a data de um pagamento existente", async () => {
    estado.pagamentos = [{
      id: "pagamento-1", folha_id: "guia-1", natureza: "servidor", valor_recebido: 1000,
      data_pagamento: "2026-11-10T12:00:00", observacoes: "Repasse original",
    }];
    render(<LancarPagamento />);
    fireEvent.click(screen.getByRole("button", { name: "Editar" }));
    fireEvent.change(screen.getByDisplayValue("1.000,00"), { target: { value: "1200,50" } });
    fireEvent.change(screen.getByDisplayValue("10-11-2026"), { target: { value: "12112026" } });
    fireEvent.click(screen.getByRole("button", { name: "Salvar alteração" }));

    await waitFor(() => expect(estado.updatePagamento).toHaveBeenCalledWith(expect.objectContaining({
      natureza: "servidor", valor_pago: 1200.5, valor_recebido: 1200.5,
      data_pagamento: "2026-11-12T12:00:00", observacoes: "Repasse original",
    })));
  });
});
