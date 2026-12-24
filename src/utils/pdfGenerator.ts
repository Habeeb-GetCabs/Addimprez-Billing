import { jsPDF } from 'jspdf';
import { Capacitor } from '@capacitor/core';
import { Filesystem, Directory } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import html2canvas from 'html2canvas';
import { BillDocument, BusinessSettings, DocumentType } from '../types';
import { formatLetterpadDate, formatIndianNumber, getDocumentTypeTitle } from '../components/LetterpadBillView';
import { numberToIndianWords } from './calculations';
import { getShareableBillUrl } from './shareableLink';
import {
  ADDIMPREZ_LOGO_BASE64,
  ADDIMPREZ_FOOTER_GRAPHIC_BASE64,
  ADDIMPREZ_WATERMARK_BASE64,
  ADDIMPREZ_LOGO_PATH,
  ADDIMPREZ_ICON_PHONE_BASE64,
  ADDIMPREZ_ICON_MAIL_BASE64,
  ADDIMPREZ_ICON_INSTAGRAM_BASE64,
  ADDIMPREZ_ICON_LOCATION_BASE64,
} from '../assets/brandingData';

// Helper to draw dotted horizontal line in jsPDF
function drawDottedLine(
  pdf: jsPDF,
  x1: number,
  x2: number,
  y: number,
  dotGap: number = 1.15
) {
  pdf.setFillColor(40, 40, 42);
  for (let x = x1; x <= x2; x += dotGap) {
    pdf.circle(x, y, 0.2, 'F');
  }
}

// Runtime logo & Ubuntu font caches so PDFs use genuine Ubuntu TTF & live GitHub logo
let cachedRuntimeLogo: string | null = null;
let cachedUbuntuFonts: { regular: string; medium: string; bold: string } | null = null;

function arrayBufferToBase64(buffer: ArrayBuffer): string {
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  let binary = '';
  for (let i = 0; i < bytes.length; i += chunkSize) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

async function fetchFontBase64(url: string): Promise<string> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Failed to fetch font ${url}`);
  const buf = await res.arrayBuffer();
  return arrayBufferToBase64(buf);
}

async function ensureUbuntuFontsLoaded(): Promise<boolean> {
  if (cachedUbuntuFonts) return true;
  if (typeof window === 'undefined' || !window.fetch) return false;
  try {
    const [regular, medium, bold] = await Promise.all([
      fetchFontBase64('./assets/fonts/Ubuntu-Regular.ttf'),
      fetchFontBase64('./assets/fonts/Ubuntu-Medium.ttf'),
      fetchFontBase64('./assets/fonts/Ubuntu-Bold.ttf'),
    ]);
    cachedUbuntuFonts = { regular, medium, bold };
    return true;
  } catch (err) {
    console.warn('Could not load Ubuntu TTF fonts for PDF, falling back to Helvetica:', err);
    return false;
  }
}

function registerUbuntuFonts(pdf: jsPDF): string {
  if (!cachedUbuntuFonts) return 'helvetica';
  try {
    pdf.addFileToVFS('Ubuntu-Regular.ttf', cachedUbuntuFonts.regular);
    pdf.addFont('Ubuntu-Regular.ttf', 'Ubuntu', 'normal');
    pdf.addFileToVFS('Ubuntu-Bold.ttf', cachedUbuntuFonts.bold);
    pdf.addFont('Ubuntu-Bold.ttf', 'Ubuntu', 'bold');
    pdf.addFileToVFS('Ubuntu-Medium.ttf', cachedUbuntuFonts.medium);
    pdf.addFont('Ubuntu-Medium.ttf', 'Ubuntu', 'medium');
    pdf.setFont('Ubuntu', 'normal');
    return 'Ubuntu';
  } catch (err) {
    console.warn('Failed to register Ubuntu fonts in jsPDF:', err);
    return 'helvetica';
  }
}

async function getLiveLogoBase64(): Promise<string> {
  if (cachedRuntimeLogo) return cachedRuntimeLogo;
  if (typeof window === 'undefined' || !window.fetch) return ADDIMPREZ_LOGO_BASE64;
  try {
    const res = await fetch(ADDIMPREZ_LOGO_PATH, { cache: 'no-cache' });
    if (!res.ok) return ADDIMPREZ_LOGO_BASE64;
    const blob = await res.blob();
    const dataUrl = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader();
      reader.onloadend = () => resolve(reader.result as string);
      reader.onerror = reject;
      reader.readAsDataURL(blob);
    });
    if (dataUrl && dataUrl.startsWith('data:image')) {
      cachedRuntimeLogo = dataUrl;
      return dataUrl;
    }
  } catch {
    // Fallback to bundled base64 asset
  }
  return ADDIMPREZ_LOGO_BASE64;
}

/**
 * Generates an A4 PDF matching the exact uploaded addimprez Quotation / Cash Bill / Invoice template.
 */
export function generateBillPdf(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideLogoBase64?: string,
  overrideDocType?: DocumentType
): jsPDF {
  const pdf = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  });

  // Register genuine Ubuntu font when loaded (falls back gracefully to helvetica if sync pre-load)
  const fontFamily = registerUbuntuFonts(pdf);

  const effectiveType: DocumentType = overrideDocType || doc.documentType;
  const isCashBill = effectiveType === 'CASH_BILL';
  const isInvoice = effectiveType === 'INVOICE';
  const badgeTitle = getDocumentTypeTitle(effectiveType);

  pdf.setProperties({
    title: `${badgeTitle} - ${doc.documentNumber}`,
    subject: 'addimprez Document',
    author: 'addimprez',
    keywords: 'addimprez, Quotation, Cash Bill, Invoice',
    creator: 'addimprez Billing System',
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const margin = 13;
  const rightEdge = pageWidth - margin;
  const contentWidth = pageWidth - margin * 2;
  let y = 13;

  // Exact Brand Colors sampled from the uploaded logo & templates
  const red: [number, number, number] = [226, 30, 68];       // #e21e44
  const blue: [number, number, number] = [42, 104, 177];     // #2a68b1
  const yellow: [number, number, number] = [250, 201, 0];    // #fac900
  const dark: [number, number, number] = [40, 40, 42];       // #28282a
  const headerGrey: [number, number, number] = [230, 226, 223]; // #e6e2df
  const footerGrey: [number, number, number] = [224, 220, 217]; // #e0dcd9
  const borderGrey: [number, number, number] = [214, 211, 209]; // #d6d3d1

  // Contact Details
  const contactPerson = settings.contactPerson || 'Abdulla Nowfal.M';
  const phoneNumber = settings.phone || '9566 664 663';
  const emailAddress = settings.email || 'addimprez@gmail.com';
  const instagramHandle = settings.instagram || 'addimprez';
  const rawAddress = settings.address || '58/1, K.G Layout, Ukkadam, Coimbatore - 23.';

  let addressLine1 = rawAddress;
  let addressLine2 = '';
  const layoutIdx = rawAddress.indexOf('Layout,');
  if (layoutIdx >= 0) {
    addressLine1 = rawAddress.slice(0, layoutIdx + 7).trim();
    addressLine2 = rawAddress.slice(layoutIdx + 7).trim();
  } else {
    const parts = rawAddress.split(',');
    if (parts.length >= 3) {
      addressLine1 = parts.slice(0, 2).join(',').trim() + ',';
      addressLine2 = parts.slice(2).join(',').trim();
    }
  }

  // ===================== 1. TOP HEADER =====================
  // Left: Exact uploaded addimprez logo
  const logoToUse = overrideLogoBase64 || cachedRuntimeLogo || ADDIMPREZ_LOGO_BASE64;
  const logoW = 78;
  const logoH = 21.9; // maintains exact 919x258 aspect ratio
  try {
    pdf.addImage(logoToUse, 'PNG', margin, y + 1, logoW, logoH);
  } catch {
    pdf.setTextColor(dark[0], dark[1], dark[2]);
    pdf.setFont('helvetica', 'bolditalic');
    pdf.setFontSize(22);
    pdf.text('addIMPREZ', margin, y + 14);
  }

  // Far Right: Tri-color slanted title badge + Date & Bill No
  const badgeW = 45;
  const badgeH = 8.0;
  const badgeX = rightEdge - badgeW;
  const badgeY = y + 0.8;

  // Red segment
  pdf.setFillColor(red[0], red[1], red[2]);
  pdf.rect(badgeX, badgeY, 8.0, badgeH, 'F');
  // Blue center segment
  pdf.setFillColor(blue[0], blue[1], blue[2]);
  pdf.triangle(badgeX + 8.0, badgeY, badgeX + 37.0, badgeY, badgeX + 8.0, badgeY + badgeH, 'F');
  pdf.triangle(badgeX + 37.0, badgeY, badgeX + 32.5, badgeY + badgeH, badgeX + 8.0, badgeY + badgeH, 'F');
  // Yellow right segment with crisp diagonal white gap
  pdf.setFillColor(yellow[0], yellow[1], yellow[2]);
  pdf.triangle(badgeX + 38.4, badgeY, badgeX + badgeW, badgeY, badgeX + 33.9, badgeY + badgeH, 'F');
  pdf.triangle(badgeX + badgeW, badgeY, badgeX + badgeW, badgeY + badgeH, badgeX + 33.9, badgeY + badgeH, 'F');

  // Badge Title Text
  pdf.setTextColor(255, 255, 255);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(13);
  pdf.text(badgeTitle, badgeX + badgeW / 2, badgeY + 5.7, { align: 'center' });

  // Date & Bill No dotted lines below badge
  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFontSize(9.5);
  const metaLabelX = badgeX;
  const metaValStartX = badgeX + 14.5;
  const dateStr = formatLetterpadDate(doc.date) || '';

  // Date row
  pdf.setFont(fontFamily, 'normal');
  pdf.text('Date', metaLabelX, badgeY + 15.2);
  pdf.setFont(fontFamily, 'bold');
  pdf.text(':', metaLabelX + 11.8, badgeY + 15.2);
  drawDottedLine(pdf, metaValStartX, rightEdge, badgeY + 16.0);
  if (dateStr) {
    pdf.setFont(fontFamily, 'bold');
    pdf.text(dateStr, (metaValStartX + rightEdge) / 2, badgeY + 14.6, { align: 'center' });
  }

  // Bill No row
  pdf.setFont(fontFamily, 'normal');
  pdf.text('Bill No', metaLabelX, badgeY + 22.0);
  pdf.setFont(fontFamily, 'bold');
  pdf.text(':', metaLabelX + 11.8, badgeY + 22.0);
  drawDottedLine(pdf, metaValStartX, rightEdge, badgeY + 22.8);
  if (doc.documentNumber) {
    pdf.setFont(fontFamily, 'bold');
    pdf.text(doc.documentNumber, (metaValStartX + rightEdge) / 2, badgeY + 21.4, { align: 'center' });
  }

  // Middle-Right: Contact Info Stack with authentic original PNG icons
  const iconSize = 4.1;
  const iconX = badgeX - 9.0;
  const textRightX = iconX - 1.8;

  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(8.5);
  pdf.text(contactPerson, textRightX, y + 3.2, { align: 'right' });

  // Phone row (Blue square + original handset icon)
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(9.4);
  pdf.text(phoneNumber, textRightX, y + 8.0, { align: 'right' });
  pdf.addImage(ADDIMPREZ_ICON_PHONE_BASE64, 'PNG', iconX, y + 4.8, iconSize, iconSize);

  // Email row (Yellow square + original envelope icon)
  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(8.5);
  pdf.text(emailAddress, textRightX, y + 12.8, { align: 'right' });
  pdf.addImage(ADDIMPREZ_ICON_MAIL_BASE64, 'PNG', iconX, y + 9.6, iconSize, iconSize);

  // Instagram row (Red square + original Instagram camera icon)
  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(8.5);
  pdf.text(instagramHandle, textRightX, y + 17.6, { align: 'right' });
  pdf.addImage(ADDIMPREZ_ICON_INSTAGRAM_BASE64, 'PNG', iconX, y + 14.4, iconSize, iconSize);

  // Address row (Dark square + original location pin icon)
  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'normal');
  pdf.setFontSize(8.2);
  pdf.text(addressLine1, textRightX, y + 22.0, { align: 'right' });
  if (addressLine2) {
    pdf.text(addressLine2, textRightX, y + 25.5, { align: 'right' });
  }
  pdf.addImage(ADDIMPREZ_ICON_LOCATION_BASE64, 'PNG', iconX, y + 19.6, iconSize, iconSize);

  y += 29.5;

  // ===================== 2. 4-COLOR HORIZONTAL DIVIDER BAR =====================
  const segW = contentWidth / 4;
  pdf.setFillColor(red[0], red[1], red[2]);
  pdf.rect(margin, y, segW, 0.85, 'F');
  pdf.setFillColor(blue[0], blue[1], blue[2]);
  pdf.rect(margin + segW, y, segW, 0.85, 'F');
  pdf.setFillColor(yellow[0], yellow[1], yellow[2]);
  pdf.rect(margin + segW * 2, y, segW, 0.85, 'F');
  pdf.setFillColor(dark[0], dark[1], dark[2]);
  pdf.rect(margin + segW * 3, y, segW, 0.85, 'F');

  y += 13;

  // ===================== 3. CONSIGNEE M/s LINE =====================
  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(10.8);
  pdf.text('Consignee M/s', margin, y);
  const nameStartX = margin + 30.5;
  drawDottedLine(pdf, nameStartX, rightEdge, y + 0.7, 1.25);
  if (doc.customerName) {
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(13.5);
    pdf.text(doc.customerName, nameStartX + 3, y - 0.8);
  }
  y += 5;
  if (doc.customerMobile || doc.customerAddress || (doc.gstEnabled && doc.customerGst)) {
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(8.3);
    pdf.setTextColor(95, 95, 100);
    const metaParts: string[] = [];
    if (doc.customerMobile) metaParts.push(`Ph: ${doc.customerMobile}`);
    if (doc.customerAddress) metaParts.push(doc.customerAddress);
    if (doc.gstEnabled && doc.customerGst) metaParts.push(`GSTIN: ${doc.customerGst}`);
    pdf.text(metaParts.join('  |  '), nameStartX + 3, y);
  }

  y += 6;

  // ===================== 4. TABLE SECTION =====================
  const hasGst = doc.gstEnabled;
  const hasDiscount = (doc.discountAmount || 0) > 0;
  const halfGstPct = doc.gstPercentage ? doc.gstPercentage / 2 : 9;

  // Column widths summing to contentWidth (184mm)
  const cW = hasGst
    ? [12, 72, 18, 22, 15, 19, 26]
    : [13, 80, 24, 17, 22, 28];

  const colX: number[] = [];
  let cx = margin;
  for (let i = 0; i < cW.length; i++) {
    colX.push(cx);
    cx += cW[i];
  }

  const tableHeaderH = 10.5;
  const rowH = 9.8;
  const tableStartY = y;

  // Active order-specific Terms & Conditions (empty by default; only rendered if user entered lines)
  const activeTerms = (doc.termsAndConditions || [])
    .map(t => t.trim())
    .filter(t => t.length > 0);

  // Pre-measure Terms & Conditions height so we can trim filler blank rows cleanly when needed
  const termsLineH = 4.4;
  let termsWrappedLines: string[] = [];
  if (activeTerms.length > 0) {
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(8.8);
    activeTerms.forEach((line, idx) => {
      const wrapped = pdf.splitTextToSize(`${idx + 1}. ${line}`, contentWidth - 2) as string[];
      termsWrappedLines.push(...wrapped);
    });
  }
  const termsBlockH = termsWrappedLines.length > 0 ? 7 + termsWrappedLines.length * termsLineH : 0;

  // Prepare rows
  const rows: { sno: string; desc: string; hsn: string; sqft: string; qty: string; price: string; amount: string }[] = [];
  doc.items.forEach((item, idx) => {
    let desc = item.productName;
    if (item.calculationType === 'AREA' && item.width && item.height) {
      desc = `${item.width} x ${item.height} - Feet - ${item.productName}`;
    } else if (item.calculationType === 'PACKAGE') {
      const packageUnits = item.packageSize
        ? ` (1 pkg = ${formatIndianNumber(item.packageSize)} ${item.packageUnit || 'flyers'})`
        : '';
      desc = `${item.productName}${packageUnits}`;
    }
    const sqft = item.calculationType === 'AREA' && item.area > 0
      ? String(Math.round(item.area * 100) / 100)
      : '-';
    let qty = `${item.quantity || 1}`;
    if (item.calculationType === 'PACKAGE') {
      qty = item.quantity === 1 ? '1 Pkg' : `${item.quantity} Pkgs`;
    } else if (item.calculationType === 'AREA') {
      qty = item.quantity && item.quantity > 1 ? String(item.quantity) : '-';
    }

    rows.push({
      sno: String(idx + 1),
      desc,
      hsn: item.hsnCode || '998314',
      sqft,
      qty,
      price: formatIndianNumber(item.rate),
      amount: formatIndianNumber(item.amount),
    });
  });

  if (doc.additionalCharges) {
    doc.additionalCharges.forEach((chg, cIdx) => {
      rows.push({
        sno: String(doc.items.length + cIdx + 1),
        desc: chg.label,
        hsn: '-',
        sqft: '-',
        qty: '-',
        price: '-',
        amount: formatIndianNumber(chg.amount),
      });
    });
  }

  // Reserve space cleanly for footer, optional terms, and GST/discount rows
  const footerBaseY = pageHeight - 11;
  const collageW = 58;
  const collageH = 29; // maintains 342x171 aspect ratio
  const footerTopY = footerBaseY - collageH - 2;
  const extraAfterRowsH =
    (hasDiscount ? 9.0 : 0) +
    (hasGst ? 18.8 : 0) +
    13.5 +
    (isCashBill || isInvoice ? 26 : 0) +
    (termsBlockH > 0 ? termsBlockH + 6 : 0);
  const maxBodyHeight = Math.max(rowH * 6, footerTopY - (tableStartY + tableHeaderH) - extraAfterRowsH - 4);
  const baseMinRows = hasGst ? 10 : 11;
  const dynamicMinRows = Math.max(6, Math.min(baseMinRows, Math.floor(maxBodyHeight / rowH)));
  const totalDataRows = Math.max(rows.length, dynamicMinRows);
  const bodyHeight = totalDataRows * rowH;

  // Draw Centered Light Watermark inside Table Body FIRST so text and gridlines sit cleanly on top
  try {
    const wmW = 62;
    const wmH = wmW * (516 / 524); // exact aspect ratio of tightly trimmed emblem
    // Optical offset compensates for the tilted triangle shape so the emblem feels dead-center
    const wmX = margin + (contentWidth - wmW) / 2 - wmW * 0.055;
    const wmY = tableStartY + tableHeaderH + (bodyHeight - wmH) / 2 + wmH * 0.05;
    pdf.addImage(ADDIMPREZ_WATERMARK_BASE64, 'PNG', wmX, wmY, wmW, wmH);
  } catch {
    // skip if image missing
  }

  // Draw Header Row
  pdf.setFillColor(headerGrey[0], headerGrey[1], headerGrey[2]);
  pdf.setDrawColor(borderGrey[0], borderGrey[1], borderGrey[2]);
  pdf.setLineWidth(0.25);
  pdf.rect(margin, y, contentWidth, tableHeaderH, 'FD');

  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(10);

  const headers = hasGst
    ? ['S.No.', 'Description of Goods', 'HSN', 'Total Sqft', 'Qty', 'Price', 'Amount']
    : ['S.No.', 'Description of Goods', 'Total Sqft', 'Qty', 'Price', 'Amount'];

  for (let i = 0; i < cW.length; i++) {
    pdf.rect(colX[i], y, cW[i], tableHeaderH, 'S');
    pdf.text(headers[i], colX[i] + cW[i] / 2, y + 6.8, { align: 'center' });
  }
  y += tableHeaderH;

  // Helper to clip text strictly inside column width at the larger font size
  const fitText = (text: string, maxWidth: number): string => {
    if (pdf.getTextWidth(text) <= maxWidth) return text;
    let out = text;
    while (out.length > 3 && pdf.getTextWidth(out + '..') > maxWidth) {
      out = out.slice(0, -1);
    }
    return out + '..';
  };

  // Draw Data + Blank Filler Rows
  pdf.setFontSize(9.8);
  for (let r = 0; r < totalDataRows; r++) {
    // Draw horizontal/vertical cell borders (no fill so watermark remains visible!)
    for (let i = 0; i < cW.length; i++) {
      pdf.rect(colX[i], y, cW[i], rowH, 'S');
    }

    if (r < rows.length) {
      const row = rows[r];
      pdf.setTextColor(dark[0], dark[1], dark[2]);
      pdf.setFont(fontFamily, 'bold');

      if (hasGst) {
        pdf.text(row.sno, colX[0] + cW[0] / 2, y + 6.2, { align: 'center' });
        pdf.text(fitText(row.desc, cW[1] - 4.5), colX[1] + 2.5, y + 6.2);
        pdf.setFont(fontFamily, 'normal');
        pdf.text(row.hsn, colX[2] + cW[2] / 2, y + 6.2, { align: 'center' });
        pdf.setFont(fontFamily, 'bold');
        pdf.text(row.sqft, colX[3] + cW[3] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.qty, colX[4] + cW[4] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.price, colX[5] + cW[5] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.amount, colX[6] + cW[6] - 3, y + 6.2, { align: 'right' });
      } else {
        pdf.text(row.sno, colX[0] + cW[0] / 2, y + 6.2, { align: 'center' });
        pdf.text(fitText(row.desc, cW[1] - 5), colX[1] + 2.8, y + 6.2);
        pdf.text(row.sqft, colX[2] + cW[2] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.qty, colX[3] + cW[3] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.price, colX[4] + cW[4] / 2, y + 6.2, { align: 'center' });
        pdf.text(row.amount, colX[5] + cW[5] - 3, y + 6.2, { align: 'right' });
      }
    }
    y += rowH;
  }

  // Optional Discount Row inside Table
  if (hasDiscount) {
    const dRowH = 9.0;
    for (let i = 0; i < cW.length; i++) {
      pdf.rect(colX[i], y, cW[i], dRowH, 'S');
    }
    const labelCol = cW.length - 2;
    const amtCol = cW.length - 1;
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(9.3);
    pdf.text('Discount', colX[labelCol] + cW[labelCol] / 2, y + 5.9, { align: 'center' });
    pdf.text(`-${formatIndianNumber(doc.discountAmount)}`, colX[amtCol] + cW[amtCol] - 3, y + 5.9, { align: 'right' });
    y += dRowH;
  }

  // GST Rows (CGST / SGST) matching Quotation reference template
  if (hasGst) {
    const gstRowH = 9.4;
    const labelCol = cW.length - 2;
    const amtCol = cW.length - 1;
    const halfGstAmt = formatIndianNumber(doc.gstAmount ? doc.gstAmount / 2 : 0);

    // CGST
    for (let i = 0; i < cW.length; i++) {
      pdf.rect(colX[i], y, cW[i], gstRowH, 'S');
    }
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(9.3);
    pdf.text(`CGST (${halfGstPct}%)`, colX[labelCol] + cW[labelCol] / 2, y + 6.1, { align: 'center' });
    pdf.text(halfGstAmt, colX[amtCol] + cW[amtCol] - 3, y + 6.1, { align: 'right' });
    y += gstRowH;

    // SGST
    for (let i = 0; i < cW.length; i++) {
      pdf.rect(colX[i], y, cW[i], gstRowH, 'S');
    }
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(9.3);
    pdf.text(`SGST (${halfGstPct}%)`, colX[labelCol] + cW[labelCol] / 2, y + 6.1, { align: 'center' });
    pdf.text(halfGstAmt, colX[amtCol] + cW[amtCol] - 3, y + 6.1, { align: 'right' });
    y += gstRowH;
  }

  // Grand Total Row Inside Table
  const totalRowH = 13.5;
  const lastIdx = cW.length - 1;
  const leftSpanW = contentWidth - cW[lastIdx];
  pdf.rect(margin, y, leftSpanW, totalRowH, 'S');
  pdf.rect(colX[lastIdx], y, cW[lastIdx], totalRowH, 'S');

  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(12);
  pdf.text('Total', colX[lastIdx] - 5, y + 8.5, { align: 'right' });

  pdf.setFontSize(17);
  pdf.text(`${formatIndianNumber(doc.grandTotal)}/-`, colX[lastIdx] + cW[lastIdx] / 2, y + 9.0, {
    align: 'center',
  });
  y += totalRowH;

  // ===================== 5. AMOUNT IN WORDS & FOR ADDIMPREZ =====================
  if (isCashBill || isInvoice) {
    y += 10.5;
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(10.5);
    pdf.setTextColor(dark[0], dark[1], dark[2]);
    pdf.text('Amount In Words', margin, y);
    drawDottedLine(pdf, margin + 33.5, rightEdge, y + 0.7, 1.25);

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(9.6);
    const wordsText = fitText(numberToIndianWords(doc.grandTotal), rightEdge - (margin + 36));
    pdf.text(wordsText, margin + 36, y - 0.8);

    y += 12.5;
    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(15);
    const forText = 'For ';
    const brandText = 'addimprez';
    pdf.setFont(fontFamily, 'bold');
    const boldBrandW = pdf.getTextWidth(brandText);
    pdf.text(brandText, rightEdge, y, { align: 'right' });
    pdf.setFont(fontFamily, 'normal');
    pdf.text(forText, rightEdge - boldBrandW, y, { align: 'right' });
  }

  // ===================== 5.5 OPTIONAL SHOWCASE IMAGE =====================
  if (doc.showcaseImage && doc.showcaseImage.startsWith('data:image')) {
    try {
      const imgWidth = 65;
      const imgHeight = 32;
      const bottomLimit = termsBlockH > 0 ? footerTopY - termsBlockH - 6 : footerTopY - 4;
      if (y + imgHeight + 8 < bottomLimit) {
        y += 6;
        pdf.setFontSize(7.8);
        pdf.setFont(fontFamily, 'bold');
        pdf.setTextColor(100, 100, 100);
        pdf.text('DESIGN REFERENCE & PRODUCT SHOWCASE:', margin, y + 2.5);
        pdf.addImage(doc.showcaseImage, 'JPEG', margin, y + 4, imgWidth, imgHeight);
      }
    } catch {
      // ignore invalid showcase image
    }
  }

  // ===================== 5.8 ORDER-SPECIFIC TERMS & CONDITIONS (Bottom of page, above footer) =====================
  if (termsWrappedLines.length > 0) {
    const preferredTermsStartY = footerTopY - termsBlockH - 3;
    const termsStartY = Math.max(y + 5, preferredTermsStartY);

    pdf.setDrawColor(borderGrey[0], borderGrey[1], borderGrey[2]);
    pdf.setLineWidth(0.25);
    pdf.line(margin, termsStartY, rightEdge, termsStartY);

    pdf.setTextColor(dark[0], dark[1], dark[2]);
    pdf.setFont(fontFamily, 'bold');
    pdf.setFontSize(9.5);
    pdf.text('TERMS & CONDITIONS', margin, termsStartY + 4.8);

    pdf.setFont(fontFamily, 'normal');
    pdf.setFontSize(8.8);
    let ty = termsStartY + 9.2;
    for (const wLine of termsWrappedLines) {
      if (ty > footerTopY - 1.5) break;
      pdf.text(wLine, margin, ty);
      ty += termsLineH;
    }
  }

  // ===================== 6. BOTTOM FOOTER (Collage + Grey Services Bar) =====================
  try {
    pdf.addImage(ADDIMPREZ_FOOTER_GRAPHIC_BASE64, 'PNG', margin, footerBaseY - collageH + 1, collageW, collageH);
  } catch {
    // skip if missing
  }

  const barX = margin + collageW + 4;
  const barW = rightEdge - barX;
  const barH = 8;
  const barY = footerBaseY - barH - 2;
  pdf.setFillColor(footerGrey[0], footerGrey[1], footerGrey[2]);
  pdf.rect(barX, barY, barW, barH, 'F');

  pdf.setTextColor(dark[0], dark[1], dark[2]);
  pdf.setFont(fontFamily, 'bold');
  pdf.setFontSize(8.5);
  pdf.text(
    'Designing | Printing | Branding | Led Sign | Stickers | Cards | Stamps',
    barX + barW / 2,
    barY + 5.2,
    { align: 'center' }
  );

  return pdf;
}

/**
 * Downloads or saves the generated PDF to user device.
 */
export async function downloadBillPdf(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): Promise<{ success: boolean; message: string }> {
  const effectiveType = overrideDocType || doc.documentType;
  try {
    const [liveLogo] = await Promise.all([
      getLiveLogoBase64(),
      ensureUbuntuFontsLoaded(),
    ]);
    const pdf = generateBillPdf(doc, settings, liveLogo, effectiveType);
    const cleanNum = doc.documentNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    const fileName = `${cleanNum}_${effectiveType.toLowerCase()}.pdf`;

    if (Capacitor.isNativePlatform()) {
      const base64Data = pdf.output('datauristring').split(',')[1];
      const result = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      await Share.share({
        title: fileName,
        text: `${doc.documentNumber} - ${doc.customerName || 'addimprez Document'}`,
        url: result.uri,
        dialogTitle: 'Save PDF to Device or Drive',
      });
      return { success: true, message: 'PDF generated successfully' };
    }

    pdf.save(fileName);
    return { success: true, message: 'PDF downloaded' };
  } catch (err) {
    console.error('Error in downloadBillPdf:', err);
    try {
      const pdf = generateBillPdf(doc, settings, undefined, effectiveType);
      const cleanNum = doc.documentNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
      const fileName = `${cleanNum}_${effectiveType.toLowerCase()}.pdf`;
      const blob = pdf.output('blob');
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      setTimeout(() => {
        document.body.removeChild(a);
        URL.revokeObjectURL(url);
      }, 1500);
      return { success: true, message: 'PDF downloaded' };
    } catch (fallbackErr) {
      console.error('Fallback download failed:', fallbackErr);
      return { success: false, message: 'Could not save PDF' };
    }
  }
}

/**
 * Exports the letterpad quotation, cash bill, or invoice as a high-resolution PNG image.
 */
export async function downloadBillAsImage(
  doc: BillDocument,
  elementId: string = 'letterpad-bill-container',
  overrideDocType?: DocumentType
): Promise<{ success: boolean; message: string }> {
  const effectiveType = overrideDocType || doc.documentType;
  try {
    const el = document.getElementById(elementId);
    if (!el) {
      return { success: false, message: 'Document preview element not found' };
    }

    const canvas = await html2canvas(el, {
      scale: 2,
      useCORS: true,
      backgroundColor: '#ffffff',
      logging: false,
    });

    const cleanNum = doc.documentNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    const fileName = `${cleanNum}_${effectiveType.toLowerCase()}.png`;

    if (Capacitor.isNativePlatform()) {
      const base64Data = canvas.toDataURL('image/png').split(',')[1];
      const result = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      await Share.share({
        title: fileName,
        text: `${doc.documentNumber} - ${doc.customerName || 'addimprez'}`,
        url: result.uri,
        dialogTitle: 'Save / Share Document Image',
      });
      return { success: true, message: 'Image exported successfully' };
    }

    const link = document.createElement('a');
    link.download = fileName;
    link.href = canvas.toDataURL('image/png');
    document.body.appendChild(link);
    link.click();
    setTimeout(() => {
      document.body.removeChild(link);
    }, 1000);
    return { success: true, message: 'Image downloaded' };
  } catch (err) {
    console.error('Failed to export bill as image', err);
    return { success: false, message: 'Failed to generate image' };
  }
}

export function getPdfBlobUrl(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): string {
  const pdf = generateBillPdf(doc, settings, undefined, overrideDocType);
  const blob = pdf.output('blob');
  return URL.createObjectURL(blob);
}

export async function getPdfBlobUrlAsync(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): Promise<string> {
  const [liveLogo] = await Promise.all([
    getLiveLogoBase64(),
    ensureUbuntuFontsLoaded(),
  ]);
  const pdf = generateBillPdf(doc, settings, liveLogo, overrideDocType);
  const blob = pdf.output('blob');
  return URL.createObjectURL(blob);
}

export async function openPdfInNewTab(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): Promise<void> {
  const [liveLogo] = await Promise.all([
    getLiveLogoBase64(),
    ensureUbuntuFontsLoaded(),
  ]);
  const pdf = generateBillPdf(doc, settings, liveLogo, overrideDocType);
  const blob = pdf.output('blob');
  const url = URL.createObjectURL(blob);
  window.open(url, '_blank');
}

export function getPdfDataUrl(doc: BillDocument, settings: BusinessSettings): string {
  const pdf = generateBillPdf(doc, settings);
  return pdf.output('datauristring');
}

export async function printBillPdf(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): Promise<{ success: boolean; message: string }> {
  const effectiveType = overrideDocType || doc.documentType;
  try {
    if (Capacitor.isNativePlatform()) {
      const [liveLogo] = await Promise.all([
        getLiveLogoBase64(),
        ensureUbuntuFontsLoaded(),
      ]);
      const pdf = generateBillPdf(doc, settings, liveLogo, effectiveType);
      const cleanNum = doc.documentNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
      const fileName = `${cleanNum}_${effectiveType.toLowerCase()}.pdf`;
      const base64Data = pdf.output('datauristring').split(',')[1];

      const result = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      await Share.share({
        title: `Print ${doc.documentNumber}`,
        text: `Print document ${doc.documentNumber}`,
        url: result.uri,
        dialogTitle: 'Select System Printer or PDF Viewer to Print',
      });
      return { success: true, message: 'Print sheet opened' };
    }

    if (typeof window !== 'undefined') {
      window.print();
      return { success: true, message: 'Print dialog opened' };
    }

    return { success: false, message: 'Print not supported' };
  } catch (err) {
    console.error('Error in printBillPdf:', err);
    if (typeof window !== 'undefined') {
      window.print();
    }
    return { success: false, message: 'Could not trigger print' };
  }
}

export async function shareBillPdfFile(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): Promise<boolean> {
  const effectiveType = overrideDocType || doc.documentType;
  try {
    const [liveLogo] = await Promise.all([
      getLiveLogoBase64(),
      ensureUbuntuFontsLoaded(),
    ]);
    const pdf = generateBillPdf(doc, settings, liveLogo, effectiveType);
    const cleanNum = doc.documentNumber.replace(/[^a-zA-Z0-9-_]/g, '_');
    const fileName = `${cleanNum}_${effectiveType.toLowerCase()}.pdf`;
    const label = getDocumentTypeTitle(effectiveType);
    const msgSummary = `${label} ${doc.documentNumber} from addimprez for Rs. ${formatIndianNumber(doc.grandTotal)}/-`;

    if (Capacitor.isNativePlatform()) {
      const base64Data = pdf.output('datauristring').split(',')[1];
      const writeResult = await Filesystem.writeFile({
        path: fileName,
        data: base64Data,
        directory: Directory.Cache,
        recursive: true,
      });

      await Share.share({
        title: fileName,
        text: msgSummary,
        url: writeResult.uri,
        dialogTitle: 'Share PDF Document',
      });
      return true;
    }

    if (navigator.share) {
      const blob = pdf.output('blob');
      const file = new File([blob], fileName, { type: 'application/pdf' });
      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: fileName,
          text: msgSummary,
          files: [file],
        });
        return true;
      }
    }

    await downloadBillPdf(doc, settings, effectiveType);
    return true;
  } catch (err) {
    console.error('Error sharing PDF file:', err);
    return false;
  }
}

export function buildWhatsAppMessage(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): string {
  const effectiveType = overrideDocType || doc.documentType;
  const label = getDocumentTypeTitle(effectiveType).toUpperCase();
  const isBill = effectiveType === 'INVOICE' || effectiveType === 'CASH_BILL';
  const shareableLink = getShareableBillUrl(doc);

  const lines = [
    `*${label} - ADDIMPREZ*`,
    `No: ${doc.documentNumber}`,
    `Date: ${formatLetterpadDate(doc.date)}`,
    `Customer: ${doc.customerName || 'Valued Client'}`,
    `--------------------------------`,
    `*Total Amount: Rs. ${formatIndianNumber(doc.grandTotal)}/-*`,
    isBill
      ? (doc.balanceDue <= 0 ? `Payment Status: PAID` : `Balance Due: Rs. ${formatIndianNumber(doc.balanceDue)}/-`)
      : `Thank you for your enquiry!`,
    `--------------------------------`,
    `View & Download Document:`,
    shareableLink,
    `--------------------------------`,
    `*addimprez* - create the dreams...`,
    `${settings.contactPerson || 'Abdulla Nowfal.M'}`,
    `${settings.address || '58/1, K.G Layout, Ukkadam, Coimbatore - 23.'}`,
    `Phone: ${settings.phone || '9566 664 663'}`,
    `Email: ${settings.email || 'addimprez@gmail.com'}`,
  ];

  return lines.join('\n');
}

export function shareViaWhatsAppDirect(
  doc: BillDocument,
  settings: BusinessSettings,
  recipientMobile: string,
  overrideDocType?: DocumentType
): void {
  const cleanMobile = recipientMobile.replace(/\D/g, '');
  const msg = buildWhatsAppMessage(doc, settings, overrideDocType);
  const waUrl = `https://wa.me/91${cleanMobile.slice(-10)}?text=${encodeURIComponent(msg)}`;
  window.open(waUrl, '_blank');
}

export function shareViaWhatsAppContactPicker(
  doc: BillDocument,
  settings: BusinessSettings,
  overrideDocType?: DocumentType
): void {
  const msg = buildWhatsAppMessage(doc, settings, overrideDocType);
  const waUrl = `https://wa.me/?text=${encodeURIComponent(msg)}`;
  window.open(waUrl, '_blank');
}

export function shareViaWhatsApp(
  doc: BillDocument,
  settings: BusinessSettings,
  recipientMobile?: string,
  overrideDocType?: DocumentType
): void {
  if (recipientMobile) {
    shareViaWhatsAppDirect(doc, settings, recipientMobile, overrideDocType);
  } else {
    shareViaWhatsAppContactPicker(doc, settings, overrideDocType);
  }
}
