import { useMemo, useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { CalendarDays, ChevronLeft, ChevronRight, CreditCard, FileSpreadsheet, FileText, Grid2X2, List, Plus, Search, SlidersHorizontal } from "lucide-react";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { usePermissions } from "@/hooks/usePermissions";
import { useCaixaAtiva, useLogoUrl } from "@/hooks/useCaixa";
import { useOrgaos } from "@/hooks/useCadastros";
import { useSelecao } from "@/hooks/useSelecao";
import { previewGuia, previewGuias } from "@/lib/guiaPdf";
import { fmtBRL } from "@/lib/format";
import { resumirPagamentos } from "@/lib/guiaCalculations";
import { safeErrorMessage } from "@/lib/safeError";
import { correspondeGrupoGuia, correspondeNomeGuia, guiaDecimoTerceiro } from "@/lib/guiaFilters";
import { FolhaActions } from "@/components/FolhaActions";
import {
  BarraSelecao, BotaoExcluirSelecionados, CheckboxTodos, ConfirmarExclusaoEmMassa,
} from "@/components/SelecaoEmMassa";

const competenciaGuia = (g: { data_emissao?: string | null; mes_referencia: string }) => g.data_emissao ? g.data_emissao.slice(0, 7) : g.mes_referencia;
const mesBR = (mes: string) => new Date(`${mes}-01T00:00:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" });
const statusLabel = (status: string) => status === "pago" ? "Pago" : status === "parcial" ? "Parcial" : "Pendente";
const statusClass = (status: string) => status === "pago" ? "bg-success/10 text-success" : status === "parcial" ? "bg-warning/10 text-warning" : "bg-destructive/10 text-destructive";

export default function GuiasPDF() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { activeCaixaId } = useAuth();
  const { canEditFolhas } = usePermissions();
  const { data: caixa } = useCaixaAtiva();
  const { data: logoUrl } = useLogoUrl(caixa?.logo_url);
  const { data: orgaos = [] } = useOrgaos();
  const [mes, setMes] = useState("todos");
  const [orgao, setOrgao] = useState("todos");
  const [situacao, setSituacao] = useState("todos");
  const [somente13, setSomente13] = useState(false);
  const [filtrosAbertos, setFiltrosAbertos] = useState(false);
  const [calendarioAberto, setCalendarioAberto] = useState(false);
  const [anoCalendario, setAnoCalendario] = useState(new Date().getFullYear());
  const [pesquisa, setPesquisa] = useState("");
  const [modo, setModo] = useState<"grade" | "lista">("grade");
  const [excluirVarias, setExcluirVarias] = useState(false);
  const [excluindoVarias, setExcluindoVarias] = useState(false);

  const { data: guias = [], isLoading } = useQuery({
    queryKey: ["folhas-guias", activeCaixaId],
    queryFn: async () => {
      if (!activeCaixaId) return [];
      const { data, error } = await supabase.from("folhas_pagamento").select("*").eq("caixa_id", activeCaixaId).order("mes_referencia", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(activeCaixaId),
  });
  const { data: pagamentos = [] } = useQuery({
    queryKey: ["pagamentos-guias", activeCaixaId, guias.map((g) => g.id).join(",")],
    queryFn: async () => {
      if (!guias.length) return [];
      const { data, error } = await supabase.from("pagamentos").select("*").in("folha_id", guias.map((g) => g.id));
      if (error) throw error;
      return data ?? [];
    },
    enabled: guias.length > 0,
  });

  const linhas = useMemo(() => guias.map((guia) => ({ guia, resumo: resumirPagamentos(guia, pagamentos) })).filter(({ guia, resumo }) => {
    const statusGeral = resumo.paga ? "pago" : (resumo.statusServidor === "parcial" || resumo.statusPatronal === "parcial") ? "parcial" : "pendente";
    return correspondeNomeGuia(guia.centro_custo, pesquisa) &&
      correspondeGrupoGuia(guia, somente13 ? "13" : "todos") &&
      (mes === "todos" || competenciaGuia(guia) === mes) &&
      (orgao === "todos" || guia.orgao_id === orgao) &&
      (situacao === "todos" || statusGeral === situacao);
  }), [guias, pagamentos, mes, orgao, situacao, pesquisa, somente13]);

  const selecao = useSelecao(linhas.map(({ guia }) => guia.id));
  const guiasSelecionadas = linhas.filter(({ guia }) => selecao.estaMarcado(guia.id)).map(({ guia }) => guia);

  const abrirSelecionadas = () => {
    previewGuias(guiasSelecionadas, caixa ?? undefined, logoUrl);
  };

  const excluirSelecionadas = async () => {
    const ids = guiasSelecionadas.map((g) => g.id);
    setExcluindoVarias(true);
    const { error: pagError } = await supabase.from("pagamentos").delete().in("folha_id", ids);
    const { error } = pagError ? { error: pagError } : await supabase.from("folhas_pagamento").delete().in("id", ids);
    setExcluindoVarias(false);
    queryClient.invalidateQueries({ queryKey: ["folhas"] });
    queryClient.invalidateQueries({ queryKey: ["folhas-dashboard"] });
    queryClient.invalidateQueries({ queryKey: ["folhas-guias"] });
    queryClient.invalidateQueries({ queryKey: ["pagamentos-guias"] });
    if (error) {
      toast.error(safeErrorMessage("Não foi possível excluir as guias"));
      return;
    }
    toast.success(`${ids.length} guia(s) excluída(s).`);
    selecao.limpar();
    setExcluirVarias(false);
  };

  if (isLoading) return <div className="py-20 text-center text-muted-foreground">Carregando...</div>;

  const marcar = (id: string, nome: string) => (
    <Checkbox aria-label={`Selecionar ${nome}`} checked={selecao.estaMarcado(id)} onCheckedChange={() => selecao.alternar(id)} className="mt-1" />
  );

  return <div className="space-y-6">
    <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div><h1 className="text-2xl font-bold text-foreground">Guias de Recolhimento</h1></div>
      {canEditFolhas && <div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => navigate("/guias/importar")}><FileSpreadsheet className="mr-2 h-4 w-4" />Importar planilha</Button><Button onClick={() => navigate("/guias/cadastrar")}><Plus className="mr-2 h-4 w-4" />Cadastrar Guia</Button></div>}
    </div>
    <div className="flex flex-wrap items-center gap-3">
      <div className="relative min-w-[200px] flex-1">
        <Search aria-hidden="true" className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
        <Input type="search" aria-label="Pesquisar guias pelo nome" placeholder="Pesquisar guias pelo nome" value={pesquisa} onChange={(event) => setPesquisa(event.target.value)} className="pl-9" />
      </div>
      <Button variant="outline" aria-expanded={filtrosAbertos} aria-controls="filtros-guias" onClick={() => setFiltrosAbertos(!filtrosAbertos)}>
        <SlidersHorizontal className="mr-2 h-4 w-4" />{filtrosAbertos ? "Ocultar filtros" : "Mostrar filtros"}
        {(mes !== "todos" || orgao !== "todos" || situacao !== "todos" || somente13) && <Badge variant="secondary" className="ml-2">Ativos</Badge>}
      </Button>
      <div className="flex rounded-md border border-border p-1"><Button type="button" variant={modo === "grade" ? "secondary" : "ghost"} size="sm" className="flex-1" onClick={() => setModo("grade")}><Grid2X2 className="mr-2 h-4 w-4" />Grade</Button><Button type="button" variant={modo === "lista" ? "secondary" : "ghost"} size="sm" className="flex-1" onClick={() => setModo("lista")}><List className="mr-2 h-4 w-4" />Lista</Button></div>
    </div>
    {filtrosAbertos && <Card id="filtros-guias"><CardHeader><CardTitle className="text-base">Filtros</CardTitle></CardHeader><CardContent className="grid items-center gap-3 md:grid-cols-4">
      <Popover open={calendarioAberto} onOpenChange={setCalendarioAberto}>
        <PopoverTrigger asChild><Button variant="outline" className="justify-start" aria-label="Filtrar por mês de emissão"><CalendarDays className="mr-2 h-4 w-4" />{mes === "todos" ? "Todos os meses" : mesBR(mes)}</Button></PopoverTrigger>
        <PopoverContent align="start" className="w-72 space-y-3" aria-label="Calendário de meses">
          <div className="flex items-center justify-between">
            <Button variant="ghost" size="icon" aria-label="Ano anterior" onClick={() => setAnoCalendario(anoCalendario - 1)}><ChevronLeft className="h-4 w-4" /></Button>
            <span className="font-semibold" aria-live="polite">{anoCalendario}</span>
            <Button variant="ghost" size="icon" aria-label="Próximo ano" onClick={() => setAnoCalendario(anoCalendario + 1)}><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="grid grid-cols-3 gap-2">{Array.from({ length: 12 }, (_, i) => {
            const valor = `${anoCalendario}-${String(i + 1).padStart(2, "0")}`;
            return <Button key={valor} variant={mes === valor ? "secondary" : "ghost"} aria-label={mesBR(valor)} aria-pressed={mes === valor} onClick={() => { setMes(valor); setCalendarioAberto(false); }}>{new Date(anoCalendario, i, 1).toLocaleDateString("pt-BR", { month: "short" })}</Button>;
          })}</div>
          <Button variant="outline" className="w-full" onClick={() => { setMes("todos"); setCalendarioAberto(false); }}>Todos os meses</Button>
        </PopoverContent>
      </Popover>
      <Select value={orgao} onValueChange={setOrgao}><SelectTrigger aria-label="Filtrar por órgão"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todos os órgãos</SelectItem>{orgaos.map((item) => <SelectItem key={item.id} value={item.id}>{item.nome}</SelectItem>)}</SelectContent></Select>
      <Select value={situacao} onValueChange={setSituacao}><SelectTrigger aria-label="Filtrar por situação"><SelectValue /></SelectTrigger><SelectContent><SelectItem value="todos">Todas as situações</SelectItem><SelectItem value="pendente">Pendente</SelectItem><SelectItem value="parcial">Parcial</SelectItem><SelectItem value="pago">Pago</SelectItem></SelectContent></Select>
      <label className="flex cursor-pointer items-center gap-2 text-sm"><Checkbox checked={somente13} onCheckedChange={(checked) => setSomente13(checked === true)} />Somente 13º Salário</label>
      <Button variant="ghost" className="w-fit" onClick={() => { setMes("todos"); setOrgao("todos"); setSituacao("todos"); setSomente13(false); }}>Limpar filtros</Button>
    </CardContent></Card>}
    {linhas.length > 0 && <div className="space-y-3">
      <label className="flex w-fit cursor-pointer items-center gap-2 text-sm text-muted-foreground">
        <CheckboxTodos todos={selecao.todos} parcial={selecao.parcial} onChange={selecao.alternarTodos} />
        Selecionar todas ({linhas.length})
      </label>
      <BarraSelecao quantidade={selecao.selecionados.length} onLimpar={selecao.limpar}>
        <Button type="button" variant="outline" size="sm" onClick={abrirSelecionadas}><FileText className="mr-1 h-4 w-4" />Abrir PDF das selecionadas</Button>
        {canEditFolhas && <BotaoExcluirSelecionados onClick={() => setExcluirVarias(true)} />}
      </BarraSelecao>
    </div>}
    {!linhas.length ? <Card><CardContent className="py-12 text-center text-muted-foreground"><FileText className="mx-auto mb-2 h-8 w-8 opacity-50" />Nenhuma guia encontrada</CardContent></Card> :
      <div className={modo === "grade" ? "grid gap-4 md:grid-cols-2 xl:grid-cols-3" : "space-y-3"}>{linhas.map(({ guia, resumo }) => {
        const marcada = selecao.estaMarcado(guia.id);
        const actions = <div className="flex flex-wrap gap-2"><Button variant="outline" size="sm" onClick={() => previewGuia(guia, caixa ?? undefined, logoUrl)}><FileText className="mr-1 h-4 w-4" />PDF</Button>{canEditFolhas && <Button size="sm" onClick={() => navigate(`/guias/${guia.id}/pagamento`)}><CreditCard className="mr-1 h-4 w-4" />Pagamentos</Button>}{canEditFolhas && <FolhaActions folha={guia} />}</div>;
        const titulo = <div className="flex items-start gap-3">{marcar(guia.id, guia.centro_custo)}<div><p className="font-semibold">{guia.centro_custo}</p><p className="text-sm text-muted-foreground">{guia.orgao} · {mesBR(competenciaGuia(guia))}</p>{guiaDecimoTerceiro(guia) && <Badge variant="secondary" className="mt-1">13º Salário</Badge>}</div></div>;
        if (modo === "lista") return <Card key={guia.id} className={marcada ? "border-primary" : undefined}><CardContent className="grid gap-4 p-4 lg:grid-cols-[1.2fr_1fr_1fr_auto] lg:items-center">{titulo}<ResumoParte nome="Servidor" devido={resumo.devidoServidor} pago={resumo.pagoServidor} saldo={resumo.saldoServidor} status={resumo.statusServidor} /><ResumoParte nome="Patronal" devido={resumo.devidoPatronal} pago={resumo.pagoPatronal} saldo={resumo.saldoPatronal} status={resumo.statusPatronal} /><div className="lg:max-w-[300px]">{actions}</div></CardContent></Card>;
        return <Card key={guia.id} className={marcada ? "border-primary" : undefined}><CardContent className="space-y-4 p-5">{titulo}<div className="grid gap-3 sm:grid-cols-2"><ResumoParte nome="Servidor" devido={resumo.devidoServidor} pago={resumo.pagoServidor} saldo={resumo.saldoServidor} status={resumo.statusServidor} /><ResumoParte nome="Patronal" devido={resumo.devidoPatronal} pago={resumo.pagoPatronal} saldo={resumo.saldoPatronal} status={resumo.statusPatronal} /></div>{resumo.pagamentoNaoClassificado > 0 && <p className="text-xs text-warning">Pagamento antigo sem classificação: {fmtBRL(resumo.pagamentoNaoClassificado)}</p>}{actions}</CardContent></Card>;
      })}</div>}
    <ConfirmarExclusaoEmMassa
      open={excluirVarias}
      onOpenChange={setExcluirVarias}
      titulo={`Excluir ${guiasSelecionadas.length} guia(s)?`}
      descricao="As guias selecionadas e os pagamentos lançados nelas serão removidos. Esta ação não pode ser desfeita."
      excluindo={excluindoVarias}
      onConfirm={excluirSelecionadas}
    />
  </div>;
}

function ResumoParte({
  nome,
  pago,
  saldo,
  status,
}: {
  nome: string;
  devido: number;
  pago: number;
  saldo: number;
  status: string;
}) {
  const quitado = status === "pago";
  const tituloValor = quitado ? "Pago" : "Devido";
  const valorExibido = quitado ? pago : saldo;

  return (
    <div className="space-y-2 rounded-md border border-border p-3 text-sm">
      <div className="flex items-center justify-between">
        <strong>{nome}</strong>

        <Badge className={statusClass(status)}>
          {statusLabel(status)}
        </Badge>
      </div>

      <p className="text-muted-foreground">
        {tituloValor}:{" "}
        <span className="font-semibold text-foreground">
          {fmtBRL(valorExibido)}
        </span>
      </p>
    </div>
  );
}
