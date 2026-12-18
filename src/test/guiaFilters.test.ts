import { describe, expect, it } from "vitest";
import { correspondeGrupoGuia, correspondeNomeGuia, correspondeOrgao } from "@/lib/guiaFilters";

describe("Filtro de grupo das guias", () => {
  const normal = { is_13: false, grupo_folha: "1 - Normal", data_emissao: "2026-12-10" };
  const decimo = { is_13: true, grupo_folha: "2 - 13° Salário", data_emissao: "2026-12-10" };
  it("separa 13º e normal mesmo com emissão no mesmo mês de dezembro", () => {
    expect([normal, decimo].filter((guia) => correspondeGrupoGuia(guia, "13"))).toEqual([decimo]);
    expect([normal, decimo].filter((guia) => correspondeGrupoGuia(guia, "normal"))).toEqual([normal]);
  });
  it("mantém ambos ao selecionar todos os grupos", () => {
    expect([normal, decimo].filter((guia) => correspondeGrupoGuia(guia, "todos"))).toEqual([normal, decimo]);
  });
  it("reconhece o 13º pelo indicador ou pelo grupo cadastrado, não pela data", () => {
    expect(correspondeGrupoGuia({ is_13: true }, "13")).toBe(true);
    expect(correspondeGrupoGuia({ grupo_folha: "2 - 13° Salário" }, "13")).toBe(true);
    expect(correspondeGrupoGuia(normal, "13")).toBe(false);
  });
});

describe("Pesquisa de guias pelo nome", () => {
  it("encontra parte do nome ignorando acentos e maiúsculas", () => {
    expect(correspondeNomeGuia("Contribuição Educação Novembro", " EDUCACAO ")).toBe(true);
    expect(correspondeNomeGuia("Contribuição Saúde", "educacao")).toBe(false);
  });
  it("mantém todos os nomes quando a pesquisa está vazia", () => {
    expect(correspondeNomeGuia("Contribuição Educação", "  ")).toBe(true);
  });
});

describe("Órgãos do relatório", () => {
  const guias = [
    { orgao_id: "educacao", orgao: "Educação" },
    { orgao_id: "saude", orgao: "Saúde" },
    { orgao_id: "camara", orgao: "Câmara" },
  ];
  it("inclui somente um órgão escolhido", () => {
    expect(guias.filter((g) => correspondeOrgao(g, ["saude"]))).toEqual([guias[1]]);
  });
  it("inclui vários órgãos escolhidos sem incluir os demais", () => {
    expect(guias.filter((g) => correspondeOrgao(g, ["educacao", "camara"]))).toEqual([guias[0], guias[2]]);
  });
  it("inclui todos os órgãos quando selecionados todos", () => {
    expect(guias.filter((g) => correspondeOrgao(g, null))).toEqual(guias);
  });
  it("não inclui guias quando nenhum órgão está selecionado", () => {
    expect(guias.filter((g) => correspondeOrgao(g, []))).toEqual([]);
  });
  it("permite selecionar guias antigas sem identificador do órgão", () => {
    expect(correspondeOrgao({ orgao_id: null, orgao: "Câmara" }, ["Câmara"])).toBe(true);
    expect(correspondeOrgao({ orgao_id: null, orgao: "Saúde" }, ["Câmara"])).toBe(false);
  });
});