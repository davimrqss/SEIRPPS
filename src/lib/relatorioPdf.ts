import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { fmtBRL } from "./format";
import { urlToDataUrl } from "./guiaPdf";
import metaLogo from "@/assets/meta-horizontal-cor.png.asset.json";
import metaSimbolo from "@/assets/meta-simbolo-negativo.png.asset.json";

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
export function buildRelatorioMensal(linhas: LinhaRelatorio[], caixaNome: string, periodo: string, logo?: string | null, simbolo?: string | null) {
  const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
  doc.setProperties({ title: "Panorama previdenciário", author: "META" });
  const porOrgao = new Map<string, LinhaRelatorio[]>();
  linhas.forEach((linha) => porOrgao.set(linha.orgao, [...(porOrgao.get(linha.orgao) ?? []), linha]));
  drawCapa(doc, caixaNome, periodo, logo, simbolo);
  for (const [orgao, rows] of porOrgao) {
    rows.sort((a, b) => a.mes.localeCompare(b.mes));
    const pago = rows.reduce((sum, l) => sum + l.pagoServidor + l.pagoPatronal, 0);
    const aberto = rows.reduce((sum, l) => sum + l.saldoServidor + l.saldoPatronal, 0);
    for (let inicio = 0; inicio < rows.length; inicio += 12) {
      doc.addPage();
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
  for (let page = 2; page <= count; page++) {
    doc.setPage(page);
    doc.setDrawColor(215, 225, 220).line(36, 562, 806, 562);
    doc.setTextColor(90, 100, 100).setFont("helvetica", "normal").setFontSize(8);
    doc.text("META · SEIRPPS | Referência: data de emissão", 36, 578);
    doc.text(`${page} / ${count}`, 806, 578, { align: "right" });
  }
  return doc;
}

function addLogo(doc: jsPDF, image: string, x: number, y: number, width: number, height: number) {
  const props = doc.getImageProperties(image);
  const scale = Math.min(width / props.width, height / props.height);
  doc.addImage(image, "PNG", x, y, props.width * scale, props.height * scale);
}

function drawCapa(doc: jsPDF, caixaNome: string, periodo: string, logo?: string | null, simbolo?: string | null) {
  const width = doc.internal.pageSize.getWidth();
  const height = doc.internal.pageSize.getHeight();
  if (logo) addLogo(doc, logo, 72, 56, 180, 56);
  doc.setDrawColor(...verde).setLineWidth(3).line(72, 224, 114, 224);
  doc.setTextColor(100, 110, 110).setFont("helvetica", "normal").setFontSize(10);
  doc.text("RELATÓRIO PREVIDENCIÁRIO", 72, 249);
  doc.setTextColor(16, 77, 68).setFont("helvetica", "bold").setFontSize(26);
  const nome = doc.splitTextToSize(caixaNome, width - 144);
  doc.text(nome, 72, 284);
  const periodoY = 284 + nome.length * 30;
  doc.setTextColor(...verde).setFontSize(14);
  doc.text(periodo === "todos-os-periodos" ? "Todos os períodos" : periodo, 72, periodoY);
  doc.setTextColor(100, 110, 110).setFont("helvetica", "normal").setFontSize(9);
  doc.text("Panorama de recolhimentos · Referência: data de emissão", 72, periodoY + 22);
  const faixaY = height - 120;
  doc.setFillColor(16, 77, 68).rect(0, faixaY, width, 120, "F");
  doc.setFillColor(37, 178, 178).rect(0, faixaY, width, 3, "F");
  if (simbolo) addLogo(doc, simbolo, 72, faixaY + 30, 52, 60);
  doc.setTextColor(255, 255, 255).setFontSize(8);
  doc.text("Elaborado por", 146, faixaY + 43);
  doc.setFont("helvetica", "bold").setFontSize(10);
  doc.text("META CONSULTORIA DE INVESTIMENTOS", 146, faixaY + 61);
  doc.setFont("helvetica", "normal").setFontSize(8);
  doc.text("SEIRPPS · Gestão previdenciária", 146, faixaY + 77);
  doc.text(`Emitido em ${new Date().toLocaleDateString("pt-BR")}`, width - 72, faixaY + 77, { align: "right" });
}

function drawGrafico(doc: jsPDF, linhas: LinhaRelatorio[]) {
  doc.setTextColor(30, 45, 50).setFont("helvetica", "bold").setFontSize(9);
  doc.text("Distribuição dos valores", 36, 172);
  doc.text("Evolução mensal dos recolhimentos", 302, 172);
  const pago = linhas.reduce((s, l) => s + l.pagoServidor + l.pagoPatronal, 0);
  const aberto = linhas.reduce((s, l) => s + l.saldoServidor + l.saldoPatronal, 0);
  const total = pago + aberto;
  const cx = 92, cy = 227, radius = 42;
  if (total > 0) {
    let start = -Math.PI / 2;
    [pago, aberto].forEach((value, index) => {
      if (value <= 0) return;
      const angle = value / total * Math.PI * 2;
      const steps = Math.max(2, Math.ceil(angle * 24));
      const points: [number, number][] = [[radius * Math.cos(start), radius * Math.sin(start)]];
      let px = points[0][0], py = points[0][1];
      for (let step = 1; step <= steps; step++) {
        const a = start + angle * step / steps;
        const nx = radius * Math.cos(a), ny = radius * Math.sin(a);
        points.push([nx - px, ny - py]);
        px = nx; py = ny;
      }
      points.push([-px, -py]);
      doc.setFillColor(...(index === 0 ? verde : amarelo)).lines(points, cx, cy, [1, 1], "F", true);
      start += angle;
    });
  } else {
    doc.setFillColor(230, 236, 233).circle(cx, cy, radius, "F");
  }
  doc.setFont("helvetica", "normal").setFontSize(7);
  [pago, aberto].forEach((value, i) => {
    const y = 206 + i * 37;
    doc.setFillColor(...(i === 0 ? verde : amarelo)).rect(145, y - 6, 7, 7, "F");
    doc.setTextColor(50, 65, 65).text(i === 0 ? "Valores pagos" : "Valores em aberto", 157, y);
    doc.setFont("helvetica", "bold").text(fmtBRL(value), 157, y + 12);
    doc.setFont("helvetica", "normal").text(`${total ? (value / total * 100).toFixed(1).replace(".", ",") : "0"}%`, 157, y + 23);
  });
  const x = 346, y = 204, width = 448, height = 66;
  const max = Math.max(1, ...linhas.flatMap((l) => [l.pagoServidor + l.pagoPatronal, l.saldoServidor + l.saldoPatronal])) * 1.15;
  for (let tick = 0; tick <= 2; tick++) {
    const ty = y + height - tick * height / 2;
    doc.setDrawColor(225, 232, 229).setLineWidth(0.5).line(x, ty, x + width, ty);
    doc.setTextColor(90, 100, 100).setFontSize(7).text(compacto(max * tick / 2), x - 7, ty + 2, { align: "right" });
  }
  [verde, amarelo].forEach((color, j) => {
    doc.setDrawColor(...color).setFillColor(...color).setLineWidth(1.8);
    let previous: [number, number] | null = null;
    linhas.forEach((l, i) => {
      const px = linhas.length === 1 ? x + width / 2 : x + width * i / (linhas.length - 1);
      const value = j === 0 ? l.pagoServidor + l.pagoPatronal : l.saldoServidor + l.saldoPatronal;
      const py = y + height - Math.max(0, value) / max * height;
      if (previous) doc.line(previous[0], previous[1], px, py);
      doc.circle(px, py, 2.5, "F");
      previous = [px, py];
      if (j === 0) {
        doc.setTextColor(90, 100, 100).setFontSize(6.5).text(mesBR(l.mes), px, 284, { align: "center" });
      }
    });
  });
  doc.setTextColor(90, 100, 100).setFontSize(7).text("Valores em R$ · Valores completos na tabela abaixo · Gráficos referentes aos meses desta página", 36, 300);
}

export async function downloadRelatorioMensal(linhas: LinhaRelatorio[], caixaNome: string, periodo: string) {
  const [logo, simbolo] = await Promise.all([urlToDataUrl(metaLogo.url), urlToDataUrl(metaSimbolo.url)]);
  if (!logo || !simbolo) throw new Error("Não foi possível carregar a logo do relatório. Tente novamente.");
  const doc = buildRelatorioMensal(linhas, caixaNome, periodo, logo, simbolo);
  doc.save(`panorama-previdenciario-${periodo.replace(/\s+/g, "-").toLowerCase()}.pdf`);
}
