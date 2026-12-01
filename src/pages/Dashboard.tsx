import { useMemo, useState } from "react";
import { CheckCircle, ChevronDown, Download, FileText, TrendingUp, UserRound, Building2 } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ChartContainer, ChartLegend, ChartLegendContent, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { Bar, BarChart, CartesianGrid, Cell, LabelList, Pie, PieChart, XAxis, YAxis } from "recharts";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCaixaAtiva } from "@/hooks/useCaixa";
import { useOrgaos } from "@/hooks/useCadastros";
import { fmtBRL } from "@/lib/format";
import { resumirPagamentos, saldoDevedorConsolidado } from "@/lib/guiaCalculations";
import { downloadRelatorioMensal, type LinhaRelatorio } from "@/lib/relatorioPdf";
import { correspondeOrgao } from "@/lib/guiaFilters";

const mesBR = (mes: string) => new Date(`${mes}-01T00:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });

const competenciaGuia = (g: { data_emissao?: string | null; mes_referencia: string }) => (g.data_emissao ? g.data_emissao.slice(0, 7) : g.mes_referencia);

const valoresConfig = {
  pago: { label: "Valores pagos", color: "hsl(var(--success))" },
  aberto: { label: "Valores em aberto", color: "hsl(var(--warning))" },
} satisfies ChartConfig;

const fmtCompacto = (valor: number) =>
  `R$ ${Number(valor).toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 })}`;

export default function Dashboard() {
  const { activeCaixaId } = useAuth();
  const { data: caixa } = useCaixaAtiva();
  const { data: orgaos = [] } = useOrgaos();
  const [mes, setMes] = useState("todos");
  const [selecaoOrgaos, setSelecaoOrgaos] = useState<{ caixaId: string | null; ids: string[] | null }>({ caixaId: activeCaixaId, ids: null });
  const orgaosSelecionados = selecaoOrgaos.caixaId === activeCaixaId ? selecaoOrgaos.ids : null;
  const selecionarOrgaos = (ids: string[] | null) => setSelecaoOrgaos({ caixaId: activeCaixaId, ids });

  const { data: guias = [], isLoading } = useQuery({
    queryKey: ["folhas-dashboard", activeCaixaId],
    queryFn: async () => {
      if (!activeCaixaId) return [];
      const { data, error } = await supabase.from("folhas_pagamento").select("*").eq("caixa_id", activeCaixaId).order("mes_referencia", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(activeCaixaId),
  });
  const { data: pagamentos = [] } = useQuery({
    queryKey: ["pagamentos-dashboard", activeCaixaId, guias.map((g) => g.id).join(",")],
    queryFn: async () => {
      if (!guias.length) return [];
      const { data, error } = await supabase.from("pagamentos").select("*").in("folha_id", guias.map((g) => g.id));
      if (error) throw error;
      return data ?? [];
    },
    enabled: guias.length > 0,
  });

  const meses = useMemo(() => [...new Set(guias.map((g) => competenciaGuia(g)))].sort().reverse(), [guias]);
  const opcoesOrgaos = useMemo(() => {
    const opcoes = new Map(orgaos.map((item) => [item.id, { id: item.id, nome: item.nome }]));
    guias.forEach((guia) => {
      const id = guia.orgao_id ?? guia.orgao;
      if (!opcoes.has(id)) opcoes.set(id, { id, nome: guia.orgao });
    });
    return [...opcoes.values()].sort((a, b) => a.nome.localeCompare(b.nome, "pt-BR"));
  }, [orgaos, guias]);
  const todosOrgaos = orgaosSelecionados === null;
  const alternarOrgao = (id: string) => {
    const atuais = orgaosSelecionados ?? opcoesOrgaos.map((item) => item.id);
    const novos = atuais.includes(id) ? atuais.filter((item) => item !== id) : [...atuais, id];
    selecionarOrgaos(opcoesOrgaos.every((item) => novos.includes(item.id)) ? null : novos);
  };
  const rotuloOrgaos = todosOrgaos ? "Todos os órgãos" : orgaosSelecionados.length === 0 ? "Nenhum órgão" : orgaosSelecionados.length === 1 ? opcoesOrgaos.find((item) => item.id === orgaosSelecionados[0])?.nome ?? "1 órgão selecionado" : `${orgaosSelecionados.length} órgãos selecionados`;
  const filtradas = useMemo(() => guias.filter((g) => (mes === "todos" || competenciaGuia(g) === mes) && correspondeOrgao(g, orgaosSelecionados)), [guias, mes, orgaosSelecionados]);
  const resumos = useMemo(() => [...filtradas].sort((a, b) => competenciaGuia(b).localeCompare(competenciaGuia(a))).map((guia) => ({ guia, resumo: resumirPagamentos(guia, pagamentos) })), [filtradas, pagamentos]);
  const relatorio = useMemo<LinhaRelatorio[]>(() => {
    const grupos = new Map<string, LinhaRelatorio>();
    resumos.forEach(({ guia, resumo }) => {
      const key = `${competenciaGuia(guia)}|${guia.orgao_id ?? guia.orgao}`;
      const atual = grupos.get(key) ?? { mes: competenciaGuia(guia), orgao: guia.orgao, remuneracao: 0, base: 0, devidoServidor: 0, devidoPatronal: 0, pagoServidor: 0, pagoPatronal: 0, saldoServidor: 0, saldoPatronal: 0 };
      atual.remuneracao += Number(guia.remuneracao); atual.base += Number(guia.base_calculo);
      atual.devidoServidor += resumo.devidoServidor; atual.devidoPatronal += resumo.devidoPatronal;
      atual.pagoServidor += resumo.pagoServidor; atual.pagoPatronal += resumo.pagoPatronal;
      grupos.set(key, atual);
    });
    return [...grupos.values()].map((linha) => ({
      ...linha,
      saldoServidor: saldoDevedorConsolidado(linha.devidoServidor, linha.pagoServidor),
      saldoPatronal: saldoDevedorConsolidado(linha.devidoPatronal, linha.pagoPatronal),
    })).sort((a, b) => b.mes.localeCompare(a.mes) || a.orgao.localeCompare(b.orgao));
  }, [resumos]);

  const total = relatorio.reduce((acc, linha) => ({
    devidoServidor: acc.devidoServidor + linha.devidoServidor, pagoServidor: acc.pagoServidor + linha.pagoServidor,
    saldoServidor: acc.saldoServidor + linha.saldoServidor, devidoPatronal: acc.devidoPatronal + linha.devidoPatronal,
    pagoPatronal: acc.pagoPatronal + linha.pagoPatronal, saldoPatronal: acc.saldoPatronal + linha.saldoPatronal,
  }), { devidoServidor: 0, pagoServidor: 0, saldoServidor: 0, devidoPatronal: 0, pagoPatronal: 0, saldoPatronal: 0 });

  const colunas = useMemo(() => {
    const porMes = new Map<string, { mes: string; pago: number; aberto: number }>();
    relatorio.forEach((linha) => {
      const atual = porMes.get(linha.mes) ?? { mes: linha.mes, pago: 0, aberto: 0 };
      atual.pago += linha.pagoServidor + linha.pagoPatronal;
      atual.aberto += Math.max(linha.saldoServidor, 0) + Math.max(linha.saldoPatronal, 0);
      porMes.set(linha.mes, atual);
    });
    return [...porMes.values()].sort((a, b) => a.mes.localeCompare(b.mes)).map((item) => ({
      ...item,
      label: new Date(`${item.mes}-01T00:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(". de ", "/").replace(" de ", "/"),
    }));
  }, [relatorio]);

  const totalPago = total.pagoServidor + total.pagoPatronal;
  const totalAberto = Math.max(total.saldoServidor, 0) + Math.max(total.saldoPatronal, 0);
  const totalGeral = totalPago + totalAberto;
  const pct = (valor: number) => (totalGeral > 0 ? `${((valor / totalGeral) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "0%");

  const pizza = useMemo(() => [
    { status: "pago", valor: totalPago, fill: "var(--color-pago)" },
    { status: "aberto", valor: totalAberto, fill: "var(--color-aberto)" },
  ].filter((item) => item.valor > 0.009), [totalPago, totalAberto]);

  const resumoValores = [
    { key: "pago", label: "Valores pagos", valor: totalPago, servidor: total.pagoServidor, patronal: total.pagoPatronal },
    { key: "aberto", label: "Valores em aberto", valor: totalAberto, servidor: Math.max(total.saldoServidor, 0), patronal: Math.max(total.saldoPatronal, 0) },
  ] as const;

  if (isLoading) return <div className="py-20 text-center text-muted-foreground">Carregando...</div>;
const servidorQuitado = total.saldoServidor <= 0.009;
const patronalQuitado = total.saldoPatronal <= 0.009;

const stats = [
  {
    title: servidorQuitado ? "Pago — Servidor" : "Devido — Servidor",
    value: servidorQuitado ? total.pagoServidor : total.saldoServidor,
    icon: servidorQuitado ? CheckCircle : UserRound,
  },
  {
    title: patronalQuitado ? "Pago — Patronal" : "Devido — Patronal",
    value: patronalQuitado ? total.pagoPatronal : total.saldoPatronal,
    icon: patronalQuitado ? CheckCircle : Building2,
  },
];

return (
  <div className="space-y-8">
    <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Dashboard
        </h1>

        <p className="mt-1 text-muted-foreground">
          Panorama previdenciário da caixa ativa
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Select value={mes} onValueChange={setMes}>
          <SelectTrigger className="min-w-48">
            <SelectValue />
          </SelectTrigger>

          <SelectContent>
            <SelectItem value="todos">
              Todos os meses
            </SelectItem>

            {meses.map((item) => (
              <SelectItem key={item} value={item}>
                {mesBR(item)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Popover>
          <PopoverTrigger asChild>
            <Button variant="outline" aria-label={`Órgãos do relatório: ${rotuloOrgaos}`} className="h-10 w-full min-w-0 justify-between gap-2 sm:w-64">
              <span className="truncate">{rotuloOrgaos}</span>
              <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground" />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" className="w-80 max-w-[calc(100vw-2rem)] p-3">
            <p className="mb-3 text-sm font-semibold">Órgãos do relatório</p>
            <label className="flex cursor-pointer items-center gap-2 border-b border-border pb-3 text-sm">
              <Checkbox checked={todosOrgaos ? true : orgaosSelecionados.length ? "indeterminate" : false} onCheckedChange={() => selecionarOrgaos(todosOrgaos ? [] : null)} />
              Todos os órgãos
            </label>
            <div className="max-h-64 space-y-3 overflow-y-auto pt-3">
              {opcoesOrgaos.map((item) => (
                <label key={item.id} className="flex cursor-pointer items-start gap-2 text-sm">
                  <Checkbox className="mt-0.5" checked={todosOrgaos || orgaosSelecionados.includes(item.id)} onCheckedChange={() => alternarOrgao(item.id)} />
                  <span className="min-w-0 break-words">{item.nome}</span>
                </label>
              ))}
              {!opcoesOrgaos.length && <p className="text-sm text-muted-foreground">Nenhum órgão cadastrado.</p>}
            </div>
          </PopoverContent>
        </Popover>
      </div>
    </div>

    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
      {stats.map((stat) => (
        <Card key={stat.title}>
          <CardContent className="flex items-center justify-between p-5">
            <div>
              <p className="text-sm text-muted-foreground">
                {stat.title}
              </p>

              <p className="mt-1 text-xl font-bold text-foreground">
                {fmtBRL(stat.value)}
              </p>
            </div>

            <stat.icon className="h-6 w-6 text-primary" />
          </CardContent>
        </Card>
      ))}
    </div>

    <div className="grid gap-4 lg:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-base">Valores pagos e em aberto por mês</CardTitle>
        </CardHeader>
        <CardContent>
          {colunas.length ? (
            <ChartContainer config={valoresConfig} className="h-80 w-full">
              <BarChart data={colunas} accessibilityLayer margin={{ top: 28, left: 8, right: 8 }}>
                <CartesianGrid vertical={false} />
                <XAxis dataKey="label" tickLine={false} axisLine={false} />
                <YAxis tickLine={false} axisLine={false} width={64} tickFormatter={(value) => fmtCompacto(Number(value))} />
                <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => (
                  <div className="flex min-w-44 items-center justify-between gap-3">
                    <span>{valoresConfig[name as keyof typeof valoresConfig]?.label}</span>
                    <span className="font-mono font-medium tabular-nums">{fmtBRL(Number(value))}</span>
                  </div>
                )} />} />
                <ChartLegend content={<ChartLegendContent />} />
                <Bar dataKey="pago" fill="var(--color-pago)" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="pago" position="top" className="fill-foreground" fontSize={11} fontWeight={600} formatter={(v: number) => (v > 0.009 ? fmtCompacto(v) : "")} />
                </Bar>
                <Bar dataKey="aberto" fill="var(--color-aberto)" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="aberto" position="top" className="fill-foreground" fontSize={11} fontWeight={600} formatter={(v: number) => (v > 0.009 ? fmtCompacto(v) : "")} />
                </Bar>
              </BarChart>
            </ChartContainer>
          ) : (
            <p className="py-20 text-center text-muted-foreground">Sem dados para exibir.</p>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">Situação das guias</CardTitle>
        </CardHeader>
        <CardContent>
          {pizza.length ? (
            <div className="grid items-center gap-4 sm:grid-cols-[1fr_1fr]">
              <div className="relative">
                <ChartContainer config={valoresConfig} className="mx-auto aspect-square h-60">
                  <PieChart accessibilityLayer>
                    <ChartTooltip content={<ChartTooltipContent hideLabel formatter={(value, name) => (
                      <div className="flex min-w-44 items-center justify-between gap-3">
                        <span>{valoresConfig[name as keyof typeof valoresConfig]?.label}</span>
                        <span className="font-mono font-medium tabular-nums">{fmtBRL(Number(value))}</span>
                      </div>
                    )} />} />
                    <Pie data={pizza} dataKey="valor" nameKey="status" innerRadius={62} outerRadius={96} paddingAngle={2}>
                      {pizza.map((item) => <Cell key={item.status} fill={item.fill} />)}
                    </Pie>
                  </PieChart>
                </ChartContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="text-xs text-muted-foreground">Total das guias</span>
                  <span className="text-sm font-bold text-foreground">{fmtBRL(totalGeral)}</span>
                </div>
              </div>

              <div className="space-y-3">
                {resumoValores.map((item) => (
                  <div key={item.key} className="rounded-lg border border-border p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-2 text-sm font-medium text-foreground">
                        <span className={`h-3 w-3 rounded-sm ${item.key === "pago" ? "bg-success" : "bg-warning"}`} />
                        {item.label}
                      </span>
                      <span className="text-xs font-medium text-muted-foreground">{pct(item.valor)}</span>
                    </div>
                    <p className="mt-1 text-lg font-bold text-foreground">{fmtBRL(item.valor)}</p>
                    <p className="text-xs text-muted-foreground">
                      Servidor {fmtBRL(item.servidor)} · Patronal {fmtBRL(item.patronal)}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <p className="py-20 text-center text-muted-foreground">Sem dados para exibir.</p>
          )}
        </CardContent>
      </Card>
    </div>

    <Card>
      <CardHeader className="flex flex-row items-center justify-between">
        <CardTitle className="flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          Panorama mensal por órgão
        </CardTitle>

        <Button
          variant="outline"
          size="sm"
          disabled={!relatorio.length}
          onClick={() =>
            downloadRelatorioMensal(
              relatorio,
              caixa?.nome ?? "Caixa de Previdência",
              mes === "todos" ? "todos-os-periodos" : mesBR(mes),
            )
          }
        >
          <Download className="mr-2 h-4 w-4" />
          Exportar PDF
        </Button>
      </CardHeader>

      <CardContent>
        {!relatorio.length ? (
          <p className="py-8 text-center text-muted-foreground">
            Nenhuma guia encontrada para os filtros selecionados.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[950px] text-sm">
              <thead>
                <tr className="border-b border-border">
                  {[
                    "Mês",
                    "Órgão",
                    "Remuneração",
                    "Base",
                    "Servidor",
                    "Patronal",
                    ].map((h, i) => (
                        <th
                          key={h}
                          className={`px-3 py-3 font-medium text-muted-foreground ${
                            i < 2 ? "text-left" : "text-right"
                          }`}
                        >
                          {h}
                        </th>
                      ))}
                </tr>
              </thead>

              <tbody>
                {relatorio.map((linha) => (
                  <tr
                    key={`${linha.mes}-${linha.orgao}`}
                    className="border-b border-border/50"
                  >
                    <td className="px-3 py-3">
                      {mesBR(linha.mes)}
                    </td>

                    <td className="px-3 py-3 font-medium">
                      {linha.orgao}
                    </td>

                    <td className="px-3 py-3 text-right">
                      {fmtBRL(linha.remuneracao)}
                    </td>

                    <td className="px-3 py-3 text-right">
                      {fmtBRL(linha.base)}
                    </td>

                    <td className="px-3 py-3 text-right">
                      <span className="block text-xs text-muted-foreground">
                        {linha.saldoServidor <= 0.009 ? "Pago" : "Devido"}
                      </span>

                      <span className="font-medium">
                        {fmtBRL(
                          linha.saldoServidor <= 0.009
                            ? linha.pagoServidor
                            : linha.saldoServidor
                        )}
                      </span>
                    </td>

                    <td className="px-3 py-3 text-right">
                      <span className="block text-xs text-muted-foreground">
                        {linha.saldoPatronal <= 0.009 ? "Pago" : "Devido"}
                      </span>

                      <span className="font-medium">
                        {fmtBRL(
                          linha.saldoPatronal <= 0.009
                            ? linha.pagoPatronal
                            : linha.saldoPatronal
                        )}
                      </span>
                    </td>                  
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </CardContent>
    </Card>

    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <FileText className="h-5 w-5 text-primary" />
          Guias recentes
        </CardTitle>
      </CardHeader>

      <CardContent>
        {!resumos.length ? (
          <p className="py-8 text-center text-muted-foreground">
            Nenhuma guia cadastrada.
          </p>
        ) : (
          <div className="space-y-2">
            {resumos
              .slice(0, 5)
              .map(({ guia, resumo }) => (
                <div
                  key={guia.id}
                  className="flex flex-col gap-2 border-b border-border/50 py-3 last:border-0 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div>
                    <p className="font-medium">
                      {guia.centro_custo}
                    </p>

                    <p className="text-sm text-muted-foreground">
                      {guia.orgao} · {mesBR(competenciaGuia(guia))}
                    </p>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <Badge variant="outline">
                      Servidor — {resumo.statusServidor === "pago" ? "Pago" : "Devido"}:{" "}
                      {fmtBRL(
                        resumo.statusServidor === "pago"
                          ? resumo.pagoServidor
                          : resumo.saldoServidor
                      )}
                    </Badge>

                    <Badge variant="outline">
                      Patronal — {resumo.statusPatronal === "pago" ? "Pago" : "Devido"}:{" "}
                      {fmtBRL(
                        resumo.statusPatronal === "pago"
                          ? resumo.pagoPatronal
                          : resumo.saldoPatronal
                      )}
                    </Badge>
                </div>
             </div>
              ))}
          </div>
        )}
      </CardContent>
    </Card>
  </div>
);
}
