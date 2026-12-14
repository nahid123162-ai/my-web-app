import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import { ATTACHED_AUTHORIZED_LOGO_PATH, computeProportionalLogoBox } from './domainRules';

interface LoadedPdfImage {
  dataUrl: string;
  naturalWidth: number;
  naturalHeight: number;
}

async function loadLogoForPdf(logoUrl?: string): Promise<LoadedPdfImage | null> {
  if (typeof window === 'undefined' || !logoUrl) return null;

  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    const timer = window.setTimeout(() => resolve(null), 4000);

    img.onload = () => {
      window.clearTimeout(timer);
      if (!img.naturalWidth || !img.naturalHeight) {
        resolve(null);
        return;
      }
      try {
        const canvas = document.createElement('canvas');
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(null);
          return;
        }
        ctx.drawImage(img, 0, 0);
        resolve({
          dataUrl: canvas.toDataURL('image/png'),
          naturalWidth: img.naturalWidth,
          naturalHeight: img.naturalHeight,
        });
      } catch {
        resolve(null);
      }
    };

    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };

    img.src = logoUrl;
  });
}

export async function exportTableToPdf(params: {
  title: string;
  subtitle: string;
  headers: string[];
  rows: (string | number)[][];
  fileName: string;
  logoUrl?: string;
}): Promise<void> {
  const doc = new jsPDF({ orientation: 'landscape' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const activeLogoUrl = params.logoUrl === '' ? '' : params.logoUrl || ATTACHED_AUTHORIZED_LOGO_PATH;
  const loadedLogo = activeLogoUrl ? await loadLogoForPdf(activeLogoUrl) : null;

  // Clean white printable header preserving exact logo aspect ratio & transparency
  doc.setFillColor(255, 255, 255);
  doc.rect(0, 0, pageWidth, 28, 'F');

  let textStartX = 14;
  if (loadedLogo) {
    const box = computeProportionalLogoBox(loadedLogo.naturalWidth, loadedLogo.naturalHeight, 38, 18);
    if (box.width > 0 && box.height > 0) {
      const logoY = 5 + (18 - box.height) / 2;
      doc.addImage(loadedLogo.dataUrl, 'PNG', 14, logoY, box.width, box.height);
      textStartX = 14 + box.width + 6;
    }
  }

  doc.setTextColor(0, 59, 112); // #003B70
  doc.setFontSize(13.5);
  doc.setFont('helvetica', 'bold');
  doc.text('DBBL AGENT PRO', textStartX, 11);

  doc.setTextColor(100, 116, 139);
  doc.setFontSize(7.5);
  doc.setFont('helvetica', 'normal');
  doc.text('Smart Banking. Smarter Management.', textStartX, 15.5);

  doc.setTextColor(15, 23, 42);
  doc.setFontSize(10.5);
  doc.setFont('helvetica', 'bold');
  doc.text(params.title, textStartX, 21.5);

  // Right-aligned metadata
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(100, 116, 139);
  doc.setFontSize(8.5);
  doc.text(params.subtitle, pageWidth - 14, 12, { align: 'right' });
  doc.text(`Generated: ${new Date().toLocaleString()}`, pageWidth - 14, 18, { align: 'right' });

  // Brand navy & red hairline dividers
  doc.setDrawColor(0, 59, 112);
  doc.setLineWidth(0.8);
  doc.line(14, 26, pageWidth - 14, 26);
  doc.setDrawColor(227, 30, 36);
  doc.setLineWidth(0.6);
  doc.line(14, 27.5, 64, 27.5);

  autoTable(doc, {
    startY: 33,
    head: [params.headers],
    body: params.rows,
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [0, 59, 112], textColor: 255 },
    alternateRowStyles: { fillColor: [248, 250, 252] },
  });

  doc.save(params.fileName.endsWith('.pdf') ? params.fileName : `${params.fileName}.pdf`);
}

export function exportTableToExcel(params: {
  sheetName: string;
  headers: string[];
  rows: (string | number)[][];
  fileName: string;
}): void {
  const worksheetData = [params.headers, ...params.rows];
  const ws = XLSX.utils.aoa_to_sheet(worksheetData);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, params.sheetName.slice(0, 31));
  XLSX.writeFile(wb, params.fileName.endsWith('.xlsx') ? params.fileName : `${params.fileName}.xlsx`);
}
