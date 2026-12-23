import { Bar, BarChart, CartesianGrid, LabelList, Line, LineChart, XAxis, YAxis } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent, type ChartConfig } from "@/components/ui/chart";
import { fmtBRL } from "@/lib/format";

const config = {
  pago: { label: "Valores pagos", color: "hsl(var(--success))" },
  aberto: { label: "Valores em aberto", color: "hsl(var(--warning))" },
} satisfies ChartConfig;
const compacto = (v: number) => Number(v).toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 });

export function ValoresMensaisChart({ dados, tipo = "colunas" }: {
  dados: { label: string; pago: number; aberto: number }[];
  tipo?: "colunas" | "evolucao";
}) {
  const eixos = <>
    <CartesianGrid vertical={false} />
    <XAxis dataKey="label" tickLine={false} axisLine={false} interval={0} tickMargin={10} />
    <YAxis tickLine={false} axisLine={false} width={72} tickFormatter={compacto} domain={[0, (max: number) => max ? max * 1.18 : 1]} />
    <ChartTooltip content={<ChartTooltipContent formatter={(value, name) => (
      <div className="flex items-center justify-between gap-4">
        <span>{config[name as keyof typeof config]?.label}</span>
        <span className="font-mono font-medium tabular-nums">{fmtBRL(Number(value))}</span>
      </div>
    )} />} />
  </>;
  return (
    <div className="min-w-0 space-y-3">
      <div className="overflow-x-auto" role="region" aria-label={tipo === "colunas" ? "Gráfico mensal de pagamentos" : "Gráfico de evolução mensal"} tabIndex={0}>
        <ChartContainer config={config} className="h-80 w-full aspect-auto" style={{ minWidth: Math.max(420, dados.length * 124 + 90) }}>
          {tipo === "colunas" ? (
            <BarChart data={dados} accessibilityLayer margin={{ top: 22, right: 18, bottom: 8 }} barGap={8}>
              {eixos}
              {(["pago", "aberto"] as const).map((key) => <Bar key={key} dataKey={key} fill={`var(--color-${key})`} radius={[4, 4, 0, 0]} maxBarSize={36} isAnimationActive={false}>
                <LabelList dataKey={key} position="top" className="fill-foreground" fontSize={10} formatter={(v: number) => v > 0.009 ? compacto(v) : ""} />
              </Bar>)}
            </BarChart>
          ) : (
            <LineChart data={dados} accessibilityLayer margin={{ top: 22, right: 18, bottom: 8 }}>
              {eixos}
              <Line type="linear" dataKey="pago" stroke="var(--color-pago)" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
              <Line type="linear" dataKey="aberto" stroke="var(--color-aberto)" strokeWidth={3} dot={{ r: 4 }} isAnimationActive={false} />
            </LineChart>
          )}
        </ChartContainer>
      </div>
      <div className="flex flex-wrap justify-center gap-4 text-xs">
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-success" />Valores pagos</span>
        <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-sm bg-warning" />Valores em aberto</span>
      </div>
      <p className="text-xs text-muted-foreground">Valores em reais. Passe sobre os pontos para ver os valores completos; deslize para ver todos os meses.</p>
    </div>
  );
}