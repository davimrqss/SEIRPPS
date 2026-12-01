import { useState } from "react";
import { ArrowLeft, CreditCard, Pencil, Save, X } from "lucide-react";
import { useNavigate, useParams } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { CurrencyInput } from "@/components/CurrencyInput";
import { DateField } from "@/components/DateField";
import { supabase } from "@/integrations/supabase/client";
import { useToast } from "@/hooks/use-toast";
import { currencyToInput, fmtBRL, parseCurrency } from "@/lib/format";
import { resumirPagamentos } from "@/lib/guiaCalculations";
import { guiaQuitada, montarNovosPagamentos, type NaturezaPagamento } from "@/lib/pagamentos";
import { safeErrorMessage } from "@/lib/safeError";

const valorSchema = z.number().positive().max(999_999_999_999);
const dataSchema = z.string().date();
const observacoesSchema = z.string().max(500);

type EdicaoPagamento = {
  natureza: NaturezaPagamento;
  valor: string;
  data: string;
  observacoes: string;
};

export default function LancarPagamento() {
  const { folhaId } = useParams();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { toast } = useToast();
  const [valorServidor, setValorServidor] = useState("");
  const [dataServidor, setDataServidor] = useState("");
  const [valorPatronal, setValorPatronal] = useState("");
  const [dataPatronal, setDataPatronal] = useState("");
  const [observacoes, setObservacoes] = useState("");
  const [loading, setLoading] = useState(false);
  const [editandoId, setEditandoId] = useState<string | null>(null);
  const [edicao, setEdicao] = useState<EdicaoPagamento>({ natureza: "servidor", valor: "", data: "", observacoes: "" });

  const { data: guia, isLoading } = useQuery({
    queryKey: ["guia", folhaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("folhas_pagamento").select("*").eq("id", folhaId ?? "").single();
      if (error) throw error;
      return data;
    },
    enabled: Boolean(folhaId),
  });
  const { data: pagamentos = [] } = useQuery({
    queryKey: ["pagamentos-guia", folhaId],
    queryFn: async () => {
      const { data, error } = await supabase.from("pagamentos").select("*").eq("folha_id", folhaId ?? "").order("data_pagamento", { ascending: false });
      if (error) throw error;
      return data ?? [];
    },
    enabled: Boolean(folhaId),
  });
  const resumo = guia ? resumirPagamentos(guia, pagamentos) : null;

  const invalidarConsultas = async () => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: ["folhas-guias"] }),
      queryClient.invalidateQueries({ queryKey: ["folhas-dashboard"] }),
      queryClient.invalidateQueries({ queryKey: ["pagamentos-guia", folhaId] }),
      queryClient.invalidateQueries({ queryKey: ["pagamentos-guias"] }),
      queryClient.invalidateQueries({ queryKey: ["pagamentos-dashboard"] }),
    ]);
  };

  const salvar = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!guia || !resumo) return;
    const servidor = parseCurrency(valorServidor);
    const patronal = parseCurrency(valorPatronal);
    const servidorValido = servidor === 0 || (valorSchema.safeParse(servidor).success && dataSchema.safeParse(dataServidor).success);
    const patronalValido = patronal === 0 || (valorSchema.safeParse(patronal).success && dataSchema.safeParse(dataPatronal).success);
    if ((servidor === 0 && patronal === 0) || !servidorValido || !patronalValido || !observacoesSchema.safeParse(observacoes).success) {
      toast({ title: "Confira os pagamentos", description: "Preencha valor e data em pelo menos uma parte. As observações aceitam até 500 caracteres.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const novos = montarNovosPagamentos(guia.id, { valor: servidor, data: dataServidor }, { valor: patronal, data: dataPatronal }, observacoes);
    const { error } = await supabase.from("pagamentos").insert(novos);
    if (error) {
      setLoading(false);
      toast({ title: "Erro ao lançar pagamentos", description: safeErrorMessage("Não foi possível lançar os pagamentos"), variant: "destructive" });
      return;
    }
    const paga = guiaQuitada(resumo.devidoServidor, resumo.devidoPatronal, resumo.pagoServidor + servidor, resumo.pagoPatronal + patronal);
    const { error: statusError } = await supabase.from("folhas_pagamento").update({ paga }).eq("id", guia.id);
    setLoading(false);
    if (statusError) {
      toast({ title: "Pagamentos salvos", description: "Os valores foram lançados, mas o status da guia será atualizado ao recarregar.", variant: "destructive" });
    } else {
      toast({ title: novos.length > 1 ? "Pagamentos lançados!" : "Pagamento lançado!" });
    }
    await invalidarConsultas();
    navigate("/guias");
  };

  const iniciarEdicao = (pagamento: (typeof pagamentos)[number]) => {
    setEditandoId(pagamento.id);
    setEdicao({
      natureza: pagamento.natureza === "patronal" ? "patronal" : "servidor",
      valor: currencyToInput(Number(pagamento.valor_recebido)),
      data: pagamento.data_pagamento.slice(0, 10),
      observacoes: pagamento.observacoes ?? "",
    });
  };

  const salvarEdicao = async () => {
    if (!guia || !resumo || !editandoId) return;
    const antigo = pagamentos.find((pagamento) => pagamento.id === editandoId);
    const valor = parseCurrency(edicao.valor);
    if (!antigo || !valorSchema.safeParse(valor).success || !dataSchema.safeParse(edicao.data).success || !observacoesSchema.safeParse(edicao.observacoes).success) {
      toast({ title: "Confira o pagamento", description: "Informe valor, data e até 500 caracteres nas observações.", variant: "destructive" });
      return;
    }

    setLoading(true);
    const { error } = await supabase.from("pagamentos").update({
      natureza: edicao.natureza,
      valor_pago: valor,
      valor_recebido: valor,
      data_pagamento: `${edicao.data}T12:00:00`,
      observacoes: edicao.observacoes || null,
    }).eq("id", editandoId);
    if (error) {
      setLoading(false);
      toast({ title: "Erro ao editar pagamento", description: safeErrorMessage("Não foi possível editar o pagamento"), variant: "destructive" });
      return;
    }

    const semAntigoServidor = resumo.pagoServidor - (antigo.natureza === "servidor" ? Number(antigo.valor_recebido) : 0);
    const semAntigoPatronal = resumo.pagoPatronal - (antigo.natureza === "patronal" ? Number(antigo.valor_recebido) : 0);
    const pagoServidor = semAntigoServidor + (edicao.natureza === "servidor" ? valor : 0);
    const pagoPatronal = semAntigoPatronal + (edicao.natureza === "patronal" ? valor : 0);
    const paga = guiaQuitada(resumo.devidoServidor, resumo.devidoPatronal, pagoServidor, pagoPatronal);
    await supabase.from("folhas_pagamento").update({ paga }).eq("id", guia.id);
    setLoading(false);
    setEditandoId(null);
    await invalidarConsultas();
    toast({ title: "Pagamento atualizado!" });
  };

  if (isLoading) return <div className="py-20 text-center text-muted-foreground">Carregando...</div>;
  if (!guia || !resumo) return <div className="py-20 text-center text-muted-foreground">Guia não encontrada.</div>;

  return (
    <div className="max-w-4xl space-y-6">
      <div>
        <Button variant="ghost" size="sm" className="-ml-2 mb-2" onClick={() => navigate("/guias")}><ArrowLeft className="mr-1 h-4 w-4" />Guias de Recolhimento</Button>
        <h1 className="text-2xl font-bold">Pagamentos da guia</h1>
        <p className="mt-1 text-muted-foreground">{guia.centro_custo} · {guia.orgao}</p>
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Saldos da guia</CardTitle></CardHeader>
        <CardContent className="grid gap-4 sm:grid-cols-2">
          <Saldo nome="Servidor" devido={resumo.devidoServidor} pago={resumo.pagoServidor} saldo={resumo.saldoServidor} />
          <Saldo nome="Patronal" devido={resumo.devidoPatronal} pago={resumo.pagoPatronal} saldo={resumo.saldoPatronal} />
        </CardContent>
      </Card>

      <form onSubmit={salvar}>
        <Card>
          <CardHeader><CardTitle className="flex items-center gap-2 text-base"><CreditCard className="h-4 w-4" />Lançar pagamentos</CardTitle></CardHeader>
          <CardContent className="space-y-5">
            <p className="text-sm text-muted-foreground">Preencha servidor, patronal ou ambos. Todos serão salvos no mesmo envio.</p>
            <div className="grid gap-4 rounded-md border border-border p-4 sm:grid-cols-2">
              <div className="space-y-2"><Label>Valor pago — servidor</Label><CurrencyInput value={valorServidor} onValueChange={setValorServidor} /></div>
              <div className="space-y-2"><Label>Data — servidor</Label><DateField value={dataServidor} onChange={setDataServidor} /></div>
            </div>
            <div className="grid gap-4 rounded-md border border-border p-4 sm:grid-cols-2">
              <div className="space-y-2"><Label>Valor pago — patronal</Label><CurrencyInput value={valorPatronal} onValueChange={setValorPatronal} /></div>
              <div className="space-y-2"><Label>Data — patronal</Label><DateField value={dataPatronal} onChange={setDataPatronal} /></div>
            </div>
            <div className="space-y-2"><Label>Observações</Label><Textarea maxLength={500} value={observacoes} onChange={(event) => setObservacoes(event.target.value)} /></div>
            <div className="flex justify-end"><Button type="submit" disabled={loading}><Save className="mr-2 h-4 w-4" />{loading ? "Salvando..." : "Salvar pagamentos"}</Button></div>
          </CardContent>
        </Card>
      </form>

      <Card>
        <CardHeader><CardTitle className="text-base">Pagamentos lançados</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          {!pagamentos.length && <p className="py-4 text-center text-sm text-muted-foreground">Nenhum pagamento lançado.</p>}
          {pagamentos.map((pagamento) => editandoId === pagamento.id ? (
            <div key={pagamento.id} className="space-y-4 rounded-md border border-primary/40 p-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <div className="space-y-2">
                  <Label>Parte</Label>
                  <Select value={edicao.natureza} onValueChange={(natureza: NaturezaPagamento) => setEdicao((atual) => ({ ...atual, natureza }))}>
                    <SelectTrigger><SelectValue /></SelectTrigger>
                    <SelectContent><SelectItem value="servidor">Servidor</SelectItem><SelectItem value="patronal">Patronal</SelectItem></SelectContent>
                  </Select>
                </div>
                <div className="space-y-2"><Label>Valor pago</Label><CurrencyInput value={edicao.valor} onValueChange={(valor) => setEdicao((atual) => ({ ...atual, valor }))} /></div>
                <div className="space-y-2"><Label>Data</Label><DateField value={edicao.data} onChange={(data) => setEdicao((atual) => ({ ...atual, data }))} /></div>
              </div>
              <div className="space-y-2"><Label>Observações</Label><Textarea maxLength={500} value={edicao.observacoes} onChange={(event) => setEdicao((atual) => ({ ...atual, observacoes: event.target.value }))} /></div>
              <div className="flex flex-wrap justify-end gap-2">
                <Button type="button" variant="outline" disabled={loading} onClick={() => setEditandoId(null)}><X className="mr-1 h-4 w-4" />Cancelar</Button>
                <Button type="button" disabled={loading} onClick={salvarEdicao}><Save className="mr-1 h-4 w-4" />Salvar alteração</Button>
              </div>
            </div>
          ) : (
            <div key={pagamento.id} className="flex flex-col gap-3 rounded-md border border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="font-medium capitalize">{pagamento.natureza || "Não classificado"} · {fmtBRL(Number(pagamento.valor_recebido))}</p>
                <p className="text-sm text-muted-foreground">{new Date(`${pagamento.data_pagamento.slice(0, 10)}T12:00:00`).toLocaleDateString("pt-BR")}{pagamento.observacoes ? ` · ${pagamento.observacoes}` : ""}</p>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={() => iniciarEdicao(pagamento)}><Pencil className="mr-1 h-4 w-4" />Editar</Button>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}

function Saldo({ nome, devido, pago, saldo }: { nome: string; devido: number; pago: number; saldo: number }) {
  return <div className="rounded-md border border-border p-4"><p className="font-semibold">{nome}</p><p className="text-sm text-muted-foreground">Devido: {fmtBRL(devido)}</p><p className="text-sm text-muted-foreground">Pago: {fmtBRL(pago)}</p><p className="mt-1 font-bold">Saldo: {fmtBRL(saldo)}</p></div>;
}
