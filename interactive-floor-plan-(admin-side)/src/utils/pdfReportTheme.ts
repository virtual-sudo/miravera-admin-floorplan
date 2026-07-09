import type { jsPDF } from 'jspdf';

/** Luxury palette — matches index.css ink/cream tokens */
export const PDF_COLORS = {
  ink: [19, 17, 13] as const,
  inkElevated: [30, 27, 22] as const,
  cream: [255, 245, 227] as const,
  creamMuted: [200, 188, 165] as const,
  inkBorder: [55, 50, 42] as const,
  canvas: [247, 244, 239] as const,
  canvasAlt: [237, 232, 224] as const,
  inkText: [19, 17, 13] as const,
  statusSold: [185, 28, 28] as const,
  statusNegotiation: [217, 119, 6] as const,
  statusAvailable: [5, 150, 105] as const,
  statusSoldBg: [60, 24, 24] as const,
  statusNegotiationBg: [55, 40, 18] as const,
  statusAvailableBg: [18, 48, 38] as const,
};

export const PDF_LAYOUT = {
  marginLeft: 15,
  tableWidth: 180,
  pageWidth: 210,
  headerHeight: 32,
  accentHeight: 1.5,
  rowHeight: 7.5,
  tableHeaderHeight: 8,
  paginationY: 265,
  footerY: 287,
};

export interface PdfColumn {
  key: string;
  x: number;
  width: number;
  header: string;
}

export const ADMIN_TABLE_COLUMNS: PdfColumn[] = [
  { key: 'code', x: 15, width: 28, header: 'BLOCK/LOT' },
  { key: 'name', x: 43, width: 42, header: 'LOT NAME' },
  { key: 'type', x: 85, width: 28, header: 'VIEW' },
  { key: 'area', x: 113, width: 22, header: 'AREA' },
  { key: 'lease', x: 135, width: 28, header: 'SECTOR' },
  { key: 'status', x: 163, width: 32, header: 'STATUS' },
];

export const CLIENT_TABLE_COLUMNS: PdfColumn[] = [
  { key: 'code', x: 15, width: 18, header: 'CODE' },
  { key: 'name', x: 33, width: 52, header: 'UNIT NAME' },
  { key: 'type', x: 85, width: 30, header: 'CATEGORY' },
  { key: 'area', x: 115, width: 22, header: 'AREA' },
  { key: 'rent', x: 137, width: 28, header: 'EST. RENT' },
  { key: 'status', x: 165, width: 30, header: 'STATUS' },
];

function setFill(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setFillColor(rgb[0], rgb[1], rgb[2]);
}

function setDraw(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setDrawColor(rgb[0], rgb[1], rgb[2]);
}

function setText(doc: jsPDF, rgb: readonly [number, number, number]) {
  doc.setTextColor(rgb[0], rgb[1], rgb[2]);
}

export interface ReportHeaderOptions {
  floorName: string;
  subtitle: string;
  includeTime?: boolean;
}

export function drawReportHeader(doc: jsPDF, options: ReportHeaderOptions) {
  const { floorName, subtitle, includeTime = false } = options;
  const { marginLeft, headerHeight, accentHeight, pageWidth } = PDF_LAYOUT;

  setFill(doc, PDF_COLORS.ink);
  doc.rect(0, 0, pageWidth, headerHeight, 'F');

  setFill(doc, PDF_COLORS.cream);
  doc.rect(0, headerHeight, pageWidth, accentHeight, 'F');

  setText(doc, PDF_COLORS.cream);
  doc.setFont('times', 'bold');
  doc.setFontSize(13);
  doc.text('COMMERCIAL LEASING PORTFOLIO REPORT', marginLeft, 13);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  setText(doc, PDF_COLORS.creamMuted);
  doc.text(subtitle, marginLeft, 18);

  const dateStr = new Date().toLocaleDateString(undefined, {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
  });
  const timeStr = new Date().toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  setText(doc, PDF_COLORS.cream);
  doc.text(`FLOOR MAPPING: ${floorName.toUpperCase()}`, marginLeft, 25);

  const generated = includeTime ? `GENERATED: ${dateStr} @ ${timeStr}` : `DATE GENERATED: ${dateStr}`;
  doc.text(generated, 110, 25);
}

export function drawContinuationHeader(doc: jsPDF, floorName: string) {
  setFill(doc, PDF_COLORS.ink);
  doc.rect(0, 0, PDF_LAYOUT.pageWidth, 15, 'F');
  setText(doc, PDF_COLORS.cream);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.text(`COMMERCIAL REGISTRY INVENTORY - ${floorName.toUpperCase()} (CONT.)`, PDF_LAYOUT.marginLeft, 9.5);
}

export function drawSectionTitle(doc: jsPDF, text: string, y: number) {
  setText(doc, PDF_COLORS.inkText);
  doc.setFont('times', 'bold');
  doc.setFontSize(10.5);
  doc.text(text, PDF_LAYOUT.marginLeft, y);
}

export function drawStatCard(
  doc: jsPDF,
  x: number,
  y: number,
  w: number,
  h: number,
  title: string,
) {
  setDraw(doc, PDF_COLORS.inkBorder);
  setFill(doc, PDF_COLORS.inkElevated);
  doc.setLineWidth(0.3);
  doc.rect(x, y, w, h, 'FD');

  setFill(doc, PDF_COLORS.inkBorder);
  doc.rect(x, y, w, 6, 'F');

  setText(doc, PDF_COLORS.cream);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8);
  doc.text(title, x + 4, y + 4);
}

export function drawStatCardBullet(
  doc: jsPDF,
  x: number,
  y: number,
  label: string,
  value?: string,
  valueX?: number,
) {
  setText(doc, PDF_COLORS.creamMuted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.text(`• ${label}`, x, y);

  if (value !== undefined) {
    setText(doc, PDF_COLORS.cream);
    doc.setFont('helvetica', 'bold');
    doc.text(value, valueX ?? x + 48, y);
  }
}

export function drawTableHeader(doc: jsPDF, y: number, columns: PdfColumn[]) {
  const { marginLeft, tableWidth, tableHeaderHeight } = PDF_LAYOUT;

  setFill(doc, PDF_COLORS.inkElevated);
  doc.rect(marginLeft, y, tableWidth, tableHeaderHeight, 'F');

  setText(doc, PDF_COLORS.creamMuted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);

  columns.forEach(col => {
    doc.text(col.header, col.x + 3, y + 5.5);
  });
}

export function drawTableRowBackground(doc: jsPDF, y: number, zebra: boolean) {
  const { marginLeft, tableWidth, rowHeight } = PDF_LAYOUT;
  setFill(doc, zebra ? PDF_COLORS.canvasAlt : PDF_COLORS.canvas);
  doc.rect(marginLeft, y, tableWidth, rowHeight, 'F');
}

export function drawTableCell(
  doc: jsPDF,
  text: string,
  x: number,
  y: number,
  width: number,
  bold = false,
) {
  setText(doc, bold ? PDF_COLORS.inkText : PDF_COLORS.inkElevated);
  doc.setFont('helvetica', bold ? 'bold' : 'normal');
  doc.setFontSize(7.5);
  doc.text(text, x + 3, y, { maxWidth: width - 4 });
}

const STATUS_LABELS: Record<string, string> = {
  sold: 'Sold',
  available: 'Available',
};

export function drawStatusPill(
  doc: jsPDF,
  status: string,
  x: number,
  y: number,
  width: number,
) {
  const label = STATUS_LABELS[status] ?? 'Open';
  let bg: readonly [number, number, number];
  let fg: readonly [number, number, number];

  if (status === 'sold') {
    bg = PDF_COLORS.statusSoldBg;
    fg = PDF_COLORS.statusSold;
  } else {
    bg = PDF_COLORS.statusAvailableBg;
    fg = PDF_COLORS.statusAvailable;
  }

  const pillW = Math.min(width - 4, 26);
  const pillH = 4.5;
  const pillY = y - 3.2;

  setFill(doc, bg);
  doc.roundedRect(x + 2, pillY, pillW, pillH, 1, 1, 'F');

  setText(doc, fg);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(6.5);
  doc.text(label.toUpperCase(), x + 4, y);
}

export function drawRowDivider(doc: jsPDF, y: number) {
  setDraw(doc, PDF_COLORS.inkBorder);
  doc.setLineWidth(0.15);
  doc.line(PDF_LAYOUT.marginLeft, y, PDF_LAYOUT.marginLeft + PDF_LAYOUT.tableWidth, y);
}

export function drawPageFooter(doc: jsPDF, floorName: string, page: number) {
  setText(doc, PDF_COLORS.creamMuted);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7);
  doc.text(
    `Commercial Portfolio Registry Report • Floor: ${floorName.toUpperCase()} • Confidentially Generated`,
    PDF_LAYOUT.marginLeft,
    PDF_LAYOUT.footerY,
  );
  doc.text(`Page ${page}`, 188, PDF_LAYOUT.footerY);
}

export function drawOccupancyBarLabel(doc: jsPDF, text: string, y: number) {
  setText(doc, PDF_COLORS.creamMuted);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.5);
  doc.text(text, PDF_LAYOUT.marginLeft, y);
}
