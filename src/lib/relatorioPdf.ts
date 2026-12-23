import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtBRL } from "./format";
import { urlToDataUrl } from "./guiaPdf";
import metaLogo from "@/assets/meta-horizontal-cor.png.asset.json";

export interface LinhaRelatorio {
  mes: string;
  orgao: string;
  remuneracao: number;
  base: number;
  devidoServidor: number;
  devidoPatronal: number;
  pagoServidor: number;
  pagoPatronal: number;
  saldoServidor: number;
  saldoPatronal: number;
}

const mesBR = (mes: string) => new Date(`${mes}-01T00:00:00`).toLocaleDateString("pt-BR", { month: "short", year: "2-digit" }).replace(" de ", "/");
const compacto = (v: number) => v.toLocaleString("pt-BR", { notation: "compact", maximumFractionDigits: 1 });
const verde: [number, number, number] = [30, 120, 95];
const amarelo: [number, number, number] = [196, 130, 22];

/** Cada órgão começa em página própria; períodos longos continuam em blocos de 12 meses. */
export function buildRelatorioMensal(linhas: LinhaRelatorio[], caixaNome: string, periodo: string, logo?: string | null) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setProperties({ title: "Panorama previdenciário", author: "META" });
  const porOrgao = new Map<string, LinhaRelatorio[]>();
  linhas.forEach((linha) => porOrgao.set(linha.orgao, [...(porOrgao.get(linha.orgao) ?? []), linha]));
  let primeira = true;
  for (const [orgao, rows] of porOrgao) {
    rows.sort((a, b) => a.mes.localeCompare(b.mes));
    const pago = rows.reduce((sum, l) => sum + l.pagoServidor + l.pagoPatronal, 0);
    const aberto = rows.reduce((sum, l) => sum + l.saldoServidor + l.saldoPatronal, 0);
    for (let inicio = 0; inicio < rows.length; inicio += 12) {
      if (!primeira) doc.addPage();
      primeira = false;
      const bloco = rows.slice(inicio, inicio + 12);
      if (logo) {
        const props = doc.getImageProperties(logo);
        const scale = Math.min(140 / props.width, 34 / props.height);
        doc.addImage(logo, "PNG", 36, 28, props.width * scale, props.height * scale);
      }
      doc.setTextColor(30, 45, 50).setFont("helvetica", "bold").setFontSize(16);
      doc.text("Panorama previdenciário", 208, 43);
      doc.setFont("helvetica", "normal").setFontSize(9);
      doc.text(doc.splitTextToSize(`${caixaNome} · ${periodo === "todos-os-periodos" ? "Todos os períodos" : periodo}`, 590), 208, 58);
      doc.setDrawColor(...verde).line(36, 76, 806, 76);
      doc.setFont("helvetica", "bold").setFontSize(11);
      doc.text(doc.splitTextToSize(orgao, 770), 36, 92);
      const cards = [
        { label: "Valores pagos", value: pago, color: verde },
        { label: "Valores em aberto", value: aberto, color: amarelo },
        { label: "Total devido no período", value: rows.reduce((s, l) => s + l.devidoServidor + l.devidoPatronal, 0), color: verde },
      ];
      cards.forEach((card, i) => {
        const x = 36 + i * 260;
        doc.setFillColor(245, 248, 247).roundedRect(x, 112, 250, 38, 4, 4, "F");
        doc.setTextColor(75, 85, 90).setFont("helvetica", "normal").setFontSize(8).text(card.label, x + 10, 124);
        doc.setTextColor(...card.color).setFont("helvetica", "bold").setFontSize(12).text(fmtBRL(card.value), x + 10, 140);
      });
      drawGrafico(doc, bloco);
      const sum = (key: keyof LinhaRelatorio) => bloco.reduce((s, l) => s + Number(l[key]), 0);
      const valores = (l: LinhaRelatorio) => [fmtBRL(l.remuneracao), fmtBRL(l.base), fmtBRL(l.devidoServidor), fmtBRL(l.pagoServidor), fmtBRL(l.saldoServidor), fmtBRL(l.devidoPatronal), fmtBRL(l.pagoPatronal), fmtBRL(l.saldoPatronal)];
      const totais = { remuneracao: sum("remuneracao"), base: sum("base"), devidoServidor: sum("devidoServidor"), pagoServidor: sum("pagoServidor"), saldoServidor: sum("saldoServidor"), devidoPatronal: sum("devidoPatronal"), pagoPatronal: sum("pagoPatronal"), saldoPatronal: sum("saldoPatronal") } as LinhaRelatorio;
      autoTable(doc, {
        startY: 308,
        margin: { left: 36, right: 36, bottom: 42, top: 36 },
        head: [["Mês de emissão", "Remuneração", "Base", "Devido servidor", "Pago servidor", "Saldo devedor servidor", "Devido patronal", "Pago patronal", "Saldo devedor patronal"]],
        body: bloco.map((l) => [mesBR(l.mes), ...valores(l)]),
        foot: [[rows.length > 12 ? "Subtotal" : "Total", ...valores(totais)]],
        styles: { font: "helvetica", fontSize: 7, cellPadding: 3, halign: "right", overflow: "linebreak" },
        columnStyles: { 0: { halign: "left", cellWidth: 62 } },
        headStyles: { fillColor: verde, halign: "right", fontSize: 7 },
        footStyles: { fillColor: [234, 242, 239], textColor: [30, 45, 50] },
        showFoot: "lastPage",
        rowPageBreak: "avoid",
      });
    }
  }
  const count = doc.getNumberOfPages();
  for (let page = 1; page <= count; page++) {
    doc.setPage(page);
    doc.setDrawColor(215, 225, 220).line(36, 562, 806, 562);
    doc.setTextColor(90, 100, 100).setFont("helvetica", "normal").setFontSize(8);
    doc.text("META · SEIRPPS | Referência: data de emissão", 36, 578);
    doc.text(`${page} / ${count}`, 806, 578, { align: "right" });
  }
  return doc;
}

function drawGrafico(doc: jsPDF, linhas: LinhaRelatorio[]) {
  doc.setFont("helvetica", "normal").setFontSize(8);
  doc.setFillColor(...verde).rect(36, 160, 8, 8, "F");
  doc.setTextColor(40, 50, 55).text("Valores pagos", 48, 167);
  doc.setFillColor(...amarelo).rect(145, 160, 8, 8, "F");
  doc.text("Valores em aberto", 157, 167);
  const x = 95, y = 191, width = 705, height = 80;
  const max = Math.max(1, ...linhas.flatMap((l) => [l.pagoServidor + l.pagoPatronal, l.saldoServidor + l.saldoPatronal])) * 1.25;
  for (let tick = 0; tick <= 2; tick++) {
    const ty = y + height - tick * height / 2;
    doc.setDrawColor(225, 232, 229).line(x, ty, x + width, ty);
    doc.setTextColor(90, 100, 100).setFontSize(7).text(`R$ ${compacto(max * tick / 2)}`, x - 8, ty + 2, { align: "right" });
  }
  const slot = width / linhas.length;
  const bar = Math.min(24, slot * 0.3);
  linhas.forEach((l, i) => {
    const center = x + slot * (i + 0.5);
    const values = [l.pagoServidor + l.pagoPatronal, l.saldoServidor + l.saldoPatronal];
    values.forEach((v, j) => {
      const bx = center + (j === 0 ? -bar - 2 : 2);
      const h = Math.max(0, v) / max * height;
      doc.setFillColor(...(j === 0 ? verde : amarelo)).rect(bx, y + height - h, bar, h, "F");
      if (v > 0.009) {
        doc.setTextColor(40, 50, 55).setFontSize(6.5);
        // Alternar a altura impede que duas etiquetas semelhantes se encostem.
        doc.text(compacto(v), bx + bar / 2, y + height - h - (j === 0 ? 5 : 14), { align: "center" });
      }
    });
    doc.setTextColor(90, 100, 100).setFontSize(7).text(mesBR(l.mes), center, 284, { align: "center" });
  });
  doc.setFontSize(7).text("Valores em R$ · Detalhamento completo na tabela abaixo", 36, 300);
}

export async function downloadRelatorioMensal(linhas: LinhaRelatorio[], caixaNome: string, periodo: string) {
  const logo = await urlToDataUrl(metaLogo.url);
  if (!logo) throw new Error("Não foi possível carregar a logo do relatório. Tente novamente.");
  const doc = buildRelatorioMensal(linhas, caixaNome, periodo, logo);
  doc.save(`panorama-previdenciario-${periodo.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}
