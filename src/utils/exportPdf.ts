import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { Category, DepartmentSettings, Transaction } from '../types/fund';
import { formatDateVN, formatPaymentMethod, formatVND, getTodayISO } from './format';

export interface PdfReportPayload {
  settings: DepartmentSettings;
  periodLabel: string;
  openingBalance: number;
  totalIncome: number;
  totalExpense: number;
  closingBalance: number;
  transactions: Transaction[];
  categories: Category[];
}

interface CachedFonts {
  regularBase64: string;
  boldBase64: string;
}

let fontCache: CachedFonts | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    const chunk = bytes.subarray(i, i + chunkSize);
    binary += String.fromCharCode(...chunk);
  }
  return btoa(binary);
}

async function loadLocalVietnameseFonts(): Promise<CachedFonts> {
  if (fontCache) return fontCache;
  const [regularRes, boldRes] = await Promise.all([
    fetch('/fonts/DejaVuSans.ttf'),
    fetch('/fonts/DejaVuSans-Bold.ttf'),
  ]);
  if (!regularRes.ok || !boldRes.ok) {
    throw new Error('Không thể tải bộ font tiếng Việt cục bộ để tạo tệp PDF.');
  }
  const [regularBuf, boldBuf] = await Promise.all([
    regularRes.arrayBuffer(),
    boldRes.arrayBuffer(),
  ]);
  fontCache = {
    regularBase64: arrayBufferToBase64(regularBuf),
    boldBase64: arrayBufferToBase64(boldBuf),
  };
  return fontCache;
}

export async function exportFundReportPdf(payload: PdfReportPayload): Promise<string> {
  const fonts = await loadLocalVietnameseFonts();
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  doc.addFileToVFS('DejaVuSans.ttf', fonts.regularBase64);
  doc.addFont('DejaVuSans.ttf', 'DejaVuSans', 'normal');
  doc.addFileToVFS('DejaVuSans-Bold.ttf', fonts.boldBase64);
  doc.addFont('DejaVuSans-Bold.ttf', 'DejaVuSans', 'bold');
  doc.setFont('DejaVuSans', 'normal');

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const marginX = 14;

  // Header
  doc.setTextColor(71, 85, 105);
  doc.setFontSize(8.5);
  let cursorY = 14;
  if (payload.settings.hospitalName) {
    doc.setFont('DejaVuSans', 'bold');
    doc.text(payload.settings.hospitalName.toUpperCase(), marginX, cursorY);
    cursorY += 4.5;
  }

  doc.setTextColor(15, 23, 42);
  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(11);
  doc.text(payload.settings.departmentName.toUpperCase(), marginX, cursorY);

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8.5);
  doc.setTextColor(71, 85, 105);
  doc.text(`Ngày lập: ${formatDateVN(getTodayISO())}`, pageWidth - marginX, 14, {
    align: 'right',
  });
  doc.text('Đơn vị tính: VNĐ', pageWidth - marginX, 18.5, { align: 'right' });

  cursorY += 3;
  doc.setDrawColor(15, 118, 110);
  doc.setLineWidth(0.6);
  doc.line(marginX, cursorY, pageWidth - marginX, cursorY);

  // Title
  cursorY += 9;
  doc.setTextColor(15, 23, 42);
  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(13.5);
  doc.text('BÁO CÁO TỔNG HỢP THU CHI QUỸ NỘI BỘ', pageWidth / 2, cursorY, {
    align: 'center',
  });

  cursorY += 6;
  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(51, 65, 85);
  doc.text(`Kỳ báo cáo: ${payload.periodLabel}`, pageWidth / 2, cursorY, {
    align: 'center',
  });

  cursorY += 6;

  // Summary Table
  autoTable(doc, {
    startY: cursorY,
    margin: { left: marginX, right: marginX },
    styles: {
      font: 'DejaVuSans',
      fontSize: 9,
      cellPadding: 2.8,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
    },
    headStyles: {
      fillColor: [15, 118, 110],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
    },
    head: [['Chỉ tiêu tài chính', 'Số tiền (VNĐ)']],
    body: [
      ['1. Tồn quỹ đầu kỳ', formatVND(payload.openingBalance)],
      ['2. Tổng thu trong kỳ', formatVND(payload.totalIncome)],
      ['3. Tổng chi trong kỳ', formatVND(payload.totalExpense)],
      ['4. Tồn quỹ cuối kỳ (1 + 2 - 3)', formatVND(payload.closingBalance)],
    ],
    columnStyles: {
      0: { cellWidth: 'auto' },
      1: { halign: 'right', cellWidth: 52 },
    },
    didParseCell: (hookData) => {
      if (hookData.section === 'body' && hookData.row.index === 3) {
        hookData.cell.styles.fontStyle = 'bold';
        hookData.cell.styles.fillColor = [241, 245, 249];
      }
    },
  });

  const docWithAutoTable = doc as jsPDF & { lastAutoTable?: { finalY: number } };
  cursorY = (docWithAutoTable.lastAutoTable?.finalY ?? cursorY) + 7;

  // Category Breakdown
  const categoryMap = new Map(payload.categories.map((c) => [c.id, c.name]));
  const catSummaryRows: [string, string, string][] = [];
  const incomeByCat = new Map<string, number>();
  const expenseByCat = new Map<string, number>();

  for (const tx of payload.transactions) {
    const name = categoryMap.get(tx.categoryId) || 'Khác';
    if (tx.type === 'income') {
      incomeByCat.set(name, (incomeByCat.get(name) || 0) + tx.amount);
    } else {
      expenseByCat.set(name, (expenseByCat.get(name) || 0) + tx.amount);
    }
  }

  for (const [name, amount] of Array.from(incomeByCat.entries()).sort((a, b) => b[1] - a[1])) {
    catSummaryRows.push(['Thu', name, formatVND(amount)]);
  }
  for (const [name, amount] of Array.from(expenseByCat.entries()).sort((a, b) => b[1] - a[1])) {
    catSummaryRows.push(['Chi', name, formatVND(amount)]);
  }

  if (catSummaryRows.length > 0) {
    doc.setFont('DejaVuSans', 'bold');
    doc.setFontSize(10);
    doc.setTextColor(15, 23, 42);
    doc.text('TỔNG HỢP THEO DANH MỤC', marginX, cursorY);

    autoTable(doc, {
      startY: cursorY + 2.5,
      margin: { left: marginX, right: marginX },
      styles: {
        font: 'DejaVuSans',
        fontSize: 8.5,
        cellPadding: 2.4,
        textColor: [15, 23, 42],
        lineColor: [203, 213, 225],
        lineWidth: 0.2,
      },
      headStyles: {
        fillColor: [241, 245, 249],
        textColor: [15, 23, 42],
        fontStyle: 'bold',
      },
      head: [['Loại', 'Danh mục', 'Tổng số tiền']],
      body: catSummaryRows,
      columnStyles: {
        0: { cellWidth: 18 },
        1: { cellWidth: 'auto' },
        2: { halign: 'right', cellWidth: 46 },
      },
    });

    cursorY = (docWithAutoTable.lastAutoTable?.finalY ?? cursorY) + 7;
  }

  // Detailed Transaction Ledger
  const sortedTx = [...payload.transactions].sort((a, b) => a.date.localeCompare(b.date));
  if (cursorY > pageHeight - 48) {
    doc.addPage();
    cursorY = 16;
  }

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(15, 23, 42);
  doc.text(`BẢNG KÊ CHI TIẾT THU CHI (${sortedTx.length} chứng từ)`, marginX, cursorY);

  autoTable(doc, {
    startY: cursorY + 2.5,
    margin: { left: marginX, right: marginX },
    styles: {
      font: 'DejaVuSans',
      fontSize: 8,
      cellPadding: 2.2,
      textColor: [15, 23, 42],
      lineColor: [203, 213, 225],
      lineWidth: 0.2,
      overflow: 'linebreak',
    },
    headStyles: {
      fillColor: [241, 245, 249],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
    },
    head: [['STT', 'Ngày', 'Danh mục & Diễn giải', 'Người nộp/nhận', 'Thu (VNĐ)', 'Chi (VNĐ)']],
    body:
      sortedTx.length === 0
        ? [['', '', 'Không phát sinh giao dịch trong kỳ báo cáo.', '', '', '']]
        : sortedTx.map((tx, idx) => [
            String(idx + 1),
            formatDateVN(tx.date),
            `${tx.note}\n(${categoryMap.get(tx.categoryId) || 'Khác'}${tx.programName ? ` · CT: ${tx.programName}` : ''} · ${formatPaymentMethod(tx.paymentMethod)})`,
            tx.person || '—',
            tx.type === 'income' ? formatVND(tx.amount, false) : '',
            tx.type === 'expense' ? formatVND(tx.amount, false) : '',
          ]),
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      1: { cellWidth: 21 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 32 },
      4: { halign: 'right', cellWidth: 25 },
      5: { halign: 'right', cellWidth: 25 },
    },
  });

  // Signature block
  let sigY = (docWithAutoTable.lastAutoTable?.finalY ?? cursorY) + 12;
  if (sigY > pageHeight - 36) {
    doc.addPage();
    sigY = 24;
  }

  const leftColX = marginX + (pageWidth - marginX * 2) * 0.24;
  const rightColX = marginX + (pageWidth - marginX * 2) * 0.76;

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text('NGƯỜI LẬP BIỂU / THỦ QUỸ', leftColX, sigY, { align: 'center' });
  doc.text(`TRƯỞNG ${payload.settings.departmentName.toUpperCase()}`, rightColX, sigY, {
    align: 'center',
  });

  doc.setFont('DejaVuSans', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(100, 116, 139);
  doc.text('(Ký và ghi rõ họ tên)', leftColX, sigY + 4.5, { align: 'center' });
  doc.text('(Ký duyệt và ghi rõ họ tên)', rightColX, sigY + 4.5, { align: 'center' });

  doc.setFont('DejaVuSans', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(15, 23, 42);
  doc.text(
    payload.settings.treasurerName || '........................................',
    leftColX,
    sigY + 24,
    { align: 'center' }
  );
  doc.text(
    payload.settings.headName || '........................................',
    rightColX,
    sigY + 24,
    { align: 'center' }
  );

  const safeLabel = payload.periodLabel
    .replace(/[^\p{L}\p{N}]+/gu, '_')
    .replace(/^_|_$/g, '');
  const fileName = `Bao_cao_quy_KKB_${safeLabel}.pdf`;
  doc.save(fileName);
  return fileName;
}
