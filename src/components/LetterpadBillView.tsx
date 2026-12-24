import React from 'react';
import { BillDocument, BusinessSettings } from '../types';
import { numberToIndianWords } from '../utils/calculations';

interface LetterpadBillViewProps {
  document: BillDocument;
  settings: BusinessSettings;
  className?: string;
  isPrintOnly?: boolean;
  /** Optional override to preview the same document under a different type */
  previewDocType?: 'QUOTATION' | 'CASH_BILL' | 'INVOICE';
}

// Helper to format Indian currency without decimals if whole number
export function formatIndianNumber(num: number): string {
  if (isNaN(num) || num === null || num === undefined) return '0';
  const rounded = Math.round(num);
  return new Intl.NumberFormat('en-IN').format(rounded);
}

// Helper to format Sqft nicely (e.g. 48 or 7.5)
function formatSqft(num: number): string {
  if (!num || isNaN(num)) return '-';
  const rounded = Math.round(num * 100) / 100;
  return String(rounded);
}

// Helper to format date like 10.11.2026 (DD.MM.YYYY)
export function formatLetterpadDate(dateStr?: string): string {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (isNaN(d.getTime())) return dateStr;
  const day = String(d.getDate()).padStart(2, '0');
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const year = String(d.getFullYear());
  return `${day}.${month}.${year}`;
}

export function getDocumentTypeTitle(docType: BillDocument['documentType']): string {
  if (docType === 'CASH_BILL') return 'CASH BILL';
  if (docType === 'INVOICE') return 'INVOICE';
  return 'Quotation';
}

export const LetterpadBillView: React.FC<LetterpadBillViewProps> = ({
  document: doc,
  settings,
  className = '',
  previewDocType,
}) => {
  const effectiveType = previewDocType || doc.documentType;
  const isQuotation = effectiveType === 'QUOTATION';
  const isCashBill = effectiveType === 'CASH_BILL';
  const isInvoice = effectiveType === 'INVOICE';
  const badgeTitle = getDocumentTypeTitle(effectiveType);

  // Company Identity (Logo file is permanently referenced from /public/assets/company-logo.png
  // so replacing that file in GitHub updates the logo everywhere automatically.)
  const logoSrc = './assets/company-logo.png';
  const footerGraphicSrc = './assets/footer-products.png';
  const watermarkSrc = './assets/addimprez-watermark.png';

  // Contact details from settings with exact template defaults
  const contactPerson = settings.contactPerson || 'Abdulla Nowfal.M';
  const phoneNumber = settings.phone || '9566 664 663';
  const emailAddress = settings.email || 'addimprez@gmail.com';
  const instagramHandle = settings.instagram || 'addimprez';
  const rawAddress = settings.address || '58/1, K.G Layout, Ukkadam, Coimbatore - 23.';

  // Split address nicely into two lines if comma present after Layout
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

  // Format total as 13,364/-
  const formattedGrandTotal = `${formatIndianNumber(doc.grandTotal)}/-`;
  const amountInWords = numberToIndianWords(doc.grandTotal);
  const hasGst = doc.gstEnabled;
  const hasDiscount = (doc.discountAmount || 0) > 0;
  const halfGstPct = doc.gstPercentage ? doc.gstPercentage / 2 : 9;
  const activeTerms = (doc.termsAndConditions || [])
    .map(t => t.trim())
    .filter(t => t.length > 0);

  // Build table rows from items + additional charges
  type RowData = {
    sno: string;
    description: string;
    hsn: string;
    sqft: string;
    qty: string;
    price: string;
    amount: string;
  };

  const rows: RowData[] = [];

  doc.items.forEach((item, idx) => {
    let descriptionText = item.productName;
    if (item.calculationType === 'AREA' && item.width && item.height) {
      descriptionText = `${item.width} x ${item.height} - Feet - ${item.productName}`;
    } else if (item.calculationType === 'PACKAGE') {
      const packageUnits = item.packageSize
        ? `${formatIndianNumber(item.packageSize)} ${item.packageUnit || 'Flyers'}`
        : '';
      descriptionText = packageUnits
        ? `${item.productName} (1 pkg = ${packageUnits})`
        : item.productName;
    }

    const hasArea = item.calculationType === 'AREA' && item.area > 0;
    const sqftDisplay = hasArea ? formatSqft(item.area) : '-';

    let qtyDisplay = `${item.quantity || 1}`;
    if (item.calculationType === 'PACKAGE') {
      qtyDisplay = item.quantity === 1 ? '1 Pkg' : `${item.quantity} Pkgs`;
    } else if (item.calculationType === 'AREA') {
      qtyDisplay = item.quantity && item.quantity > 1 ? String(item.quantity) : '-';
    }

    rows.push({
      sno: String(idx + 1),
      description: descriptionText,
      hsn: item.hsnCode || '998314',
      sqft: sqftDisplay,
      qty: qtyDisplay,
      price: formatIndianNumber(item.rate),
      amount: formatIndianNumber(item.amount),
    });
  });

  if (doc.additionalCharges && doc.additionalCharges.length > 0) {
    doc.additionalCharges.forEach((chg, cIdx) => {
      rows.push({
        sno: String(doc.items.length + cIdx + 1),
        description: chg.label,
        hsn: '-',
        sqft: '-',
        qty: '-',
        price: '-',
        amount: formatIndianNumber(chg.amount),
      });
    });
  }

  // Pad blank ruled rows to match the exact computer-bill look (min 12–13 rows)
  const targetMinRows = hasGst ? 11 : 12;
  const blankRowCount = Math.max(0, targetMinRows - rows.length);

  return (
    <div
      id="letterpad-bill-container"
      className={`relative bg-white text-[#1e1e1e] w-full max-w-[820px] mx-auto rounded-lg shadow-sm border border-slate-200 print:border-none print:shadow-none print:rounded-none px-6 sm:px-9 md:px-11 pt-6 sm:pt-8 pb-5 sm:pb-7 font-sans flex flex-col justify-between overflow-hidden ${className}`}
      style={{ minHeight: '1120px' }}
    >
      {/* ==================== TOP & BODY ==================== */}
      <div className="relative z-10 flex-1 flex flex-col">
        {/* ---------- 1. TOP HEADER (Logo | Contact Stack | Tri-Color Badge) ---------- */}
        <div className="flex flex-col sm:flex-row justify-between items-start gap-4 pb-3">
          {/* Left: Official addimprez Logo (exact uploaded file, replaceable at /public/assets/company-logo.png) */}
          <div className="shrink-0 pt-1">
            <img
              src={logoSrc}
              alt="addimprez - create the dreams..."
              className="h-[68px] sm:h-[82px] w-auto max-w-[290px] sm:max-w-[330px] object-contain select-none"
            />
          </div>

          {/* Right Group: Contact Info + Document Title Badge */}
          <div className="flex items-start justify-between sm:justify-end gap-4 sm:gap-5 w-full sm:w-auto">
            {/* Middle-Right: Contact Info with Colored Square Icons */}
            <div className="text-right text-[10.5px] sm:text-[11px] leading-[1.35] text-[#28282a] space-y-1 shrink-0">
              <div className="font-medium pr-[22px]">{contactPerson}</div>

              <div className="flex items-center justify-end gap-1.5">
                <span className="font-bold tracking-wide text-[11.5px]">{phoneNumber}</span>
                <img
                  src="./assets/icons/icon-phone.png"
                  alt="Phone"
                  className="w-[16px] h-[16px] rounded-[2px] shrink-0 object-contain"
                />
              </div>

              <div className="flex items-center justify-end gap-1.5">
                <span className="font-normal">{emailAddress}</span>
                <img
                  src="./assets/icons/icon-mail.png"
                  alt="Email"
                  className="w-[16px] h-[16px] rounded-[2px] shrink-0 object-contain"
                />
              </div>

              <div className="flex items-center justify-end gap-1.5">
                <span className="font-normal">{instagramHandle}</span>
                <img
                  src="./assets/icons/icon-instagram.png"
                  alt="Instagram"
                  className="w-[16px] h-[16px] rounded-[2px] shrink-0 object-contain"
                />
              </div>

              <div className="flex items-start justify-end gap-1.5 pt-0.5">
                <div className="font-normal leading-tight">
                  <div>{addressLine1}</div>
                  {addressLine2 && <div>{addressLine2}</div>}
                </div>
                <img
                  src="./assets/icons/icon-location.png"
                  alt="Location"
                  className="w-[16px] h-[16px] rounded-[2px] shrink-0 object-contain mt-0.5"
                />
              </div>
            </div>

            {/* Far Right: Slanted Tri-Color Badge + Date & Bill No */}
            <div className="w-[155px] sm:w-[172px] shrink-0 flex flex-col justify-between pt-0.5">
              {/* Exact Tri-Color Header Banner (Red | Blue | Yellow with diagonal white divider) */}
              <div className="relative h-[30px] w-full overflow-hidden flex items-center justify-center select-none">
                <svg
                  viewBox="0 0 180 32"
                  className="absolute inset-0 w-full h-full"
                  preserveAspectRatio="none"
                  aria-hidden="true"
                >
                  {/* Red left segment */}
                  <polygon points="0,0 32,0 32,32 0,32" fill="#e21e44" />
                  {/* Blue center segment */}
                  <polygon points="32,0 148,0 130,32 32,32" fill="#2a68b1" />
                  {/* Yellow right segment with crisp diagonal white gap */}
                  <polygon points="154,0 180,0 180,32 136,32" fill="#fac900" />
                </svg>
                <span className="relative z-10 text-white font-black text-[17px] sm:text-[18px] tracking-wide leading-none">
                  {badgeTitle}
                </span>
              </div>

              {/* Date & Bill No Dotted Fields */}
              <div className="mt-4 space-y-2 text-[11.5px] sm:text-[12px] text-[#28282a]">
                <div className="flex items-end gap-1.5">
                  <span className="font-semibold shrink-0 w-[44px]">Date</span>
                  <span className="font-bold shrink-0">:</span>
                  <span className="flex-1 border-b-[1.5px] border-dotted border-[#28282a] text-center font-extrabold text-[12px] leading-none pb-[2px] whitespace-nowrap">
                    {formatLetterpadDate(doc.date) || ''}
                  </span>
                </div>

                <div className="flex items-end gap-1.5">
                  <span className="font-semibold shrink-0 w-[44px]">Bill No</span>
                  <span className="font-bold shrink-0">:</span>
                  <span className="flex-1 border-b-[1.5px] border-dotted border-[#28282a] text-center font-extrabold text-[12px] leading-none pb-[2px] whitespace-nowrap">
                    {doc.documentNumber || ''}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* ---------- 2. 4-COLOR HORIZONTAL DIVIDER BAR ---------- */}
        <div className="w-full h-[3px] flex my-2" aria-hidden="true">
          <div className="w-[24%] bg-[#e21e44]" />
          <div className="w-[26%] bg-[#2a68b1]" />
          <div className="w-[25%] bg-[#fac900]" />
          <div className="w-[25%] bg-[#28282a]" />
        </div>

        {/* ---------- 3. CONSIGNEE M/s LINE ---------- */}
        <div className="mt-8 mb-5">
          <div className="flex items-end gap-2 text-[13px] sm:text-[14px]">
            <span className="font-extrabold text-[#1e1e1e] shrink-0 whitespace-nowrap">
              Consignee M/s
            </span>
            <span className="flex-1 border-b-[2px] border-dotted border-[#28282a] px-2 pb-[2px] font-extrabold text-[15px] sm:text-[17px] text-[#1e1e1e] leading-tight min-h-[24px]">
              {doc.customerName || ''}
            </span>
          </div>
          {(doc.customerAddress || (hasGst && doc.customerGst)) && (
            <div className="flex flex-wrap gap-x-4 text-[10.5px] text-slate-600 font-medium mt-1 pl-[106px]">
              {doc.customerMobile && <span>Ph: {doc.customerMobile}</span>}
              {doc.customerAddress && <span>{doc.customerAddress}</span>}
              {hasGst && doc.customerGst && (
                <span className="font-bold text-slate-700">GSTIN: {doc.customerGst}</span>
              )}
            </div>
          )}
        </div>

        {/* ---------- 4. CLASSIC BORDERED TABLE WITH CENTER WATERMARK ---------- */}
        <div className="relative w-full">
          <table className="w-full border-collapse border border-[#d6d3d1] text-[12px] sm:text-[13px] table-fixed">
            <colgroup>
              {hasGst ? (
                <>
                  <col style={{ width: '7%' }} />
                  <col style={{ width: '39%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '8%' }} />
                  <col style={{ width: '10%' }} />
                  <col style={{ width: '14%' }} />
                </>
              ) : (
                <>
                  <col style={{ width: '7%' }} />
                  <col style={{ width: '43%' }} />
                  <col style={{ width: '13%' }} />
                  <col style={{ width: '9%' }} />
                  <col style={{ width: '12%' }} />
                  <col style={{ width: '16%' }} />
                </>
              )}
            </colgroup>

            <thead>
              <tr className="bg-[#e6e2df] text-[#1e1e1e] font-extrabold text-[12px] sm:text-[13px]">
                <th className="border border-[#d6d3d1] py-2.5 px-1.5 text-center">S.No.</th>
                <th className="border border-[#d6d3d1] py-2.5 px-3 text-center">Description of Goods</th>
                {hasGst && (
                  <th className="border border-[#d6d3d1] py-2.5 px-1 text-center">HSN</th>
                )}
                <th className="border border-[#d6d3d1] py-2.5 px-1.5 text-center whitespace-nowrap">Total Sqft</th>
                <th className="border border-[#d6d3d1] py-2.5 px-1.5 text-center">Qty</th>
                <th className="border border-[#d6d3d1] py-2.5 px-1.5 text-center">Price</th>
                <th className="border border-[#d6d3d1] py-2.5 px-2 text-center">Amount</th>
              </tr>
            </thead>

            <tbody className="relative z-10 bg-transparent">
              {rows.map((row, idx) => (
                <tr key={idx} className="h-[38px] text-[#28282a] font-bold">
                  <td className="border border-[#dcd9d6] px-1.5 py-1.5 text-center align-middle bg-transparent">
                    {row.sno}
                  </td>
                  <td className="border border-[#dcd9d6] px-3 py-1.5 text-left align-middle bg-transparent break-words">
                    {row.description}
                  </td>
                  {hasGst && (
                    <td className="border border-[#dcd9d6] px-1 py-1.5 text-center align-middle font-semibold text-[11px] bg-transparent">
                      {row.hsn}
                    </td>
                  )}
                  <td className="border border-[#dcd9d6] px-1.5 py-1.5 text-center align-middle bg-transparent">
                    {row.sqft}
                  </td>
                  <td className="border border-[#dcd9d6] px-1.5 py-1.5 text-center align-middle bg-transparent">
                    {row.qty}
                  </td>
                  <td className="border border-[#dcd9d6] px-1.5 py-1.5 text-center align-middle bg-transparent">
                    {row.price}
                  </td>
                  <td className="border border-[#dcd9d6] px-2 py-1.5 text-right pr-3 align-middle bg-transparent">
                    {row.amount}
                  </td>
                </tr>
              ))}

              {/* Blank Ruled Filler Rows */}
              {Array.from({ length: blankRowCount }).map((_, bIdx) => (
                <tr key={`blank-${bIdx}`} className="h-[38px]">
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  {hasGst && <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>}
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                </tr>
              ))}

              {/* Optional Discount Row inside Table */}
              {hasDiscount && (
                <tr className="h-[34px] text-[#28282a] font-bold">
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  {hasGst && <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>}
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                  <td className="border border-[#dcd9d6] text-center text-[11.5px] font-extrabold bg-transparent">
                    Discount
                  </td>
                  <td className="border border-[#dcd9d6] text-right pr-3 font-extrabold bg-transparent">
                    -{formatIndianNumber(doc.discountAmount)}
                  </td>
                </tr>
              )}

              {/* GST Rows (CGST / SGST) matching Quotation reference template */}
              {hasGst && (
                <>
                  <tr className="h-[36px] text-[#1e1e1e]">
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] text-center font-extrabold text-[11.5px] sm:text-[12px] bg-transparent">
                      CGST {halfGstPct ? `(${halfGstPct}%)` : ''}
                    </td>
                    <td className="border border-[#dcd9d6] text-right pr-3 font-bold bg-transparent">
                      {formatIndianNumber(doc.gstAmount ? doc.gstAmount / 2 : 0)}
                    </td>
                  </tr>
                  <tr className="h-[36px] text-[#1e1e1e]">
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] bg-transparent">&nbsp;</td>
                    <td className="border border-[#dcd9d6] text-center font-extrabold text-[11.5px] sm:text-[12px] bg-transparent">
                      SGST {halfGstPct ? `(${halfGstPct}%)` : ''}
                    </td>
                    <td className="border border-[#dcd9d6] text-right pr-3 font-bold bg-transparent">
                      {formatIndianNumber(doc.gstAmount ? doc.gstAmount / 2 : 0)}
                    </td>
                  </tr>
                </>
              )}

              {/* Grand Total Row Inside Table */}
              <tr className="h-[46px] text-[#1e1e1e]">
                <td
                  colSpan={hasGst ? 5 : 4}
                  className="border border-[#d6d3d1] border-r-0 bg-white"
                >
                  &nbsp;
                </td>
                <td className="border border-[#d6d3d1] border-l-0 text-right pr-3 font-extrabold text-[15px] bg-white">
                  Total
                </td>
                <td className="border border-[#d6d3d1] text-center font-black text-[20px] sm:text-[23px] tracking-tight px-2 whitespace-nowrap bg-white">
                  {formattedGrandTotal}
                </td>
              </tr>
            </tbody>
          </table>

          {/* Centered Light Emblem Watermark overlaid softly behind the transparent table cells */}
          <div
            aria-hidden="true"
            className={`pointer-events-none absolute inset-x-0 top-[42px] ${
              hasGst ? 'bottom-[118px]' : hasDiscount ? 'bottom-[82px]' : 'bottom-[48px]'
            } flex items-center justify-center overflow-hidden z-0`}
          >
            <img
              src={watermarkSrc}
              alt=""
              className="w-[215px] sm:w-[235px] h-auto object-contain select-none -translate-x-[5%] translate-y-[5%]"
            />
          </div>
        </div>

        {/* ---------- 5. AMOUNT IN WORDS & SIGNATURE (Cash Bill & Invoice) ---------- */}
        {(isCashBill || isInvoice) && (
          <div className="mt-6 space-y-6">
            <div className="flex items-end gap-2 text-[12.5px] sm:text-[13.5px]">
              <span className="font-extrabold text-[#1e1e1e] shrink-0 whitespace-nowrap">
                Amount In Words
              </span>
              <span className="flex-1 border-b-[2px] border-dotted border-[#28282a] px-2 pb-[2px] font-semibold text-[12px] sm:text-[13px] text-[#28282a] leading-tight">
                {amountInWords}
              </span>
            </div>

            <div className="flex items-end justify-between gap-4 pt-1">
              {/* Optional compact Payment Status badge on Invoice/Cash Bill */}
              <div className="text-[11px] font-bold">
                {(isInvoice || isCashBill) && doc.grandTotal > 0 && (
                  doc.balanceDue <= 0 ? (
                    <span className="inline-block text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded">
                      PAID
                    </span>
                  ) : doc.advancePaid > 0 ? (
                    <span className="inline-block text-amber-800 bg-amber-50 border border-amber-200 px-2.5 py-0.5 rounded">
                      Advance: ₹{formatIndianNumber(doc.advancePaid)} | Balance: ₹{formatIndianNumber(doc.balanceDue)}
                    </span>
                  ) : null
                )}
              </div>

              <div className="text-right text-[20px] sm:text-[22px] text-[#1e1e1e] pr-1">
                <span className="font-normal">For </span>
                <span className="font-black tracking-tight">addimprez</span>
              </div>
            </div>
          </div>
        )}

        {/* For Quotation: subtle signature / optional payment status if advance entered */}
        {isQuotation && doc.advancePaid > 0 && (
          <div className="mt-3 text-[11px] font-semibold text-slate-600 text-right">
            Advance Paid: ₹{formatIndianNumber(doc.advancePaid)} | Balance: ₹{formatIndianNumber(doc.balanceDue)}
          </div>
        )}

        {/* ---------- 6. OPTIONAL PRODUCT SHOWCASE IMAGE ---------- */}
        {doc.showcaseImage && (
          <div className="mt-5 rounded border border-[#dcd9d6] bg-slate-50/60 p-2.5">
            <div className="text-[10px] font-bold text-slate-500 uppercase tracking-wider mb-1.5">
              Design Reference &amp; Product Showcase
            </div>
            <div className="w-full flex items-center justify-center max-h-56 overflow-hidden bg-white border border-slate-200 rounded p-1">
              <img
                src={doc.showcaseImage}
                alt="Product Design Showcase"
                className="max-h-52 w-auto max-w-full object-contain"
              />
            </div>
          </div>
        )}
      </div>

      {/* ==================== 7. BOTTOM TERMS & CONDITIONS + FOOTER ==================== */}
      <div className="relative z-10 mt-auto pt-4 space-y-3">
        {/* Order-specific Terms & Conditions anchored at bottom of page (only shown if entered) */}
        {activeTerms.length > 0 && (
          <div className="border-t border-[#d6d3d1] pt-2.5">
            <div className="text-[11px] font-bold text-[#28282a] uppercase tracking-wider mb-1">
              Terms &amp; Conditions
            </div>
            <ul className="space-y-0.5 text-[11px] leading-snug text-[#28282a] font-normal">
              {activeTerms.map((line, idx) => (
                <li key={idx} className="flex items-start gap-1.5">
                  <span className="font-semibold shrink-0">{idx + 1}.</span>
                  <span>{line}</span>
                </li>
              ))}
            </ul>
          </div>
        )}

        <div className="flex items-end gap-3 sm:gap-4">
          {/* Left: Printing Products Collage extracted from uploaded template */}
          <div className="w-[34%] max-w-[235px] shrink-0">
            <img
              src={footerGraphicSrc}
              alt="Designing, Printing, Branding, Signages"
              className="w-full h-auto object-contain select-none"
            />
          </div>

          {/* Right: Solid Grey Services Strip aligned to bottom */}
          <div className="flex-1 bg-[#e0dcd9] py-2 px-2.5 text-center mb-1">
            <p className="text-[9.5px] sm:text-[11px] font-extrabold text-[#1e1e1e] tracking-wide whitespace-nowrap">
              Designing | Printing | Branding | Led Sign | Stickers | Cards | Stamps
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
