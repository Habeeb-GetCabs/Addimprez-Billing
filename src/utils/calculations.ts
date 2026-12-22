import { BillingItem, AdditionalCharge } from '../types';

/**
 * Calculates Area in Sq.ft
 * Width (ft) × Height (ft) = Area (Sq.ft)
 */
export function calculateArea(width: number, height: number): number {
  const w = Math.max(0, Number(width) || 0);
  const h = Math.max(0, Number(height) || 0);
  const area = w * h;
  // Round to 2 decimal places to avoid floating point anomalies (e.g. 10.25 sqft)
  return Math.round(area * 100) / 100;
}

/**
 * Calculates item line total according to calculation type
 * AREA: Area × Sq.ft Rate × Quantity
 * QUANTITY: Quantity × Rate
 * PACKAGE: Package Quantity × Package Rate (e.g. 2 packages of 1000 flyers @ ₹2500 = ₹5000)
 */
export function calculateItemAmount(item: {
  calculationType: 'AREA' | 'QUANTITY' | 'PACKAGE';
  width?: number;
  height?: number;
  area?: number;
  quantity: number;
  rate: number;
}): number {
  const qty = Math.max(0, Number(item.quantity) || 0);
  const rate = Math.max(0, Number(item.rate) || 0);

  if (item.calculationType === 'AREA') {
    const area = item.area !== undefined && item.area !== null
      ? Math.max(0, Number(item.area) || 0)
      : calculateArea(item.width || 0, item.height || 0);
    return Math.round(area * rate * qty * 100) / 100;
  } else if (item.calculationType === 'PACKAGE') {
    // For package pricing: quantity is number of packages, rate is price per package
    return Math.round(qty * rate * 100) / 100;
  } else {
    return Math.round(qty * rate * 100) / 100;
  }
}

export interface DocumentSummaryCalculation {
  subtotal: number;
  discountAmount: number;
  additionalChargesTotal: number;
  taxableAmount: number;
  gstAmount: number;
  grandTotal: number;
  balanceDue: number;
}

export function calculateDocumentSummary(params: {
  items: BillingItem[];
  additionalCharges: AdditionalCharge[];
  discountType: 'PERCENT' | 'FIXED';
  discountValue: number;
  gstEnabled: boolean;
  gstPercentage: number;
  advancePaid: number;
}): DocumentSummaryCalculation {
  const subtotal = params.items.reduce((sum, item) => sum + (Number(item.amount) || 0), 0);
  
  const additionalChargesTotal = params.additionalCharges.reduce(
    (sum, chg) => sum + (Number(chg.amount) || 0), 
    0
  );

  let discountAmount = 0;
  const rawDiscount = Math.max(0, Number(params.discountValue) || 0);
  if (params.discountType === 'PERCENT') {
    discountAmount = (subtotal * Math.min(100, rawDiscount)) / 100;
  } else {
    discountAmount = Math.min(subtotal, rawDiscount);
  }
  discountAmount = Math.round(discountAmount * 100) / 100;

  const afterDiscount = Math.max(0, subtotal - discountAmount);
  const taxableAmount = Math.round((afterDiscount + additionalChargesTotal) * 100) / 100;

  let gstAmount = 0;
  if (params.gstEnabled) {
    const pct = Math.max(0, Number(params.gstPercentage) || 0);
    gstAmount = Math.round((taxableAmount * pct) / 100 * 100) / 100;
  }

  const grandTotal = Math.round((taxableAmount + gstAmount) * 100) / 100;
  const advance = Math.max(0, Number(params.advancePaid) || 0);
  const balanceDue = Math.max(0, Math.round((grandTotal - advance) * 100) / 100);

  return {
    subtotal: Math.round(subtotal * 100) / 100,
    discountAmount,
    additionalChargesTotal: Math.round(additionalChargesTotal * 100) / 100,
    taxableAmount,
    gstAmount,
    grandTotal,
    balanceDue
  };
}

/**
 * Formats currency in Indian numbering system e.g. ₹1,25,000.00 or ₹5,000
 */
export function formatCurrency(amount: number, symbol = '₹'): string {
  const val = Number(amount) || 0;
  const isNegative = val < 0;
  const absVal = Math.abs(val);

  // Format with Indian Rupee formatting
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: val % 1 !== 0 ? 2 : 0,
    maximumFractionDigits: 2,
  }).format(absVal);

  return `${isNegative ? '-' : ''}${symbol}${formatted}`;
}

export function formatDate(dateString: string): string {
  if (!dateString) return '';
  try {
    const d = new Date(dateString);
    if (isNaN(d.getTime())) return dateString;
    return d.toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  } catch {
    return dateString;
  }
}

/**
 * Automatically calculates the number of days since the original bill date:
 * CURRENT DATE - BILL DATE
 * Examples: 25 Days Due, 40 Days Due, 0 Days Due
 */
export function calculateDaysDue(billDateStr?: string): number {
  if (!billDateStr) return 0;
  try {
    const billDate = new Date(billDateStr);
    if (isNaN(billDate.getTime())) return 0;
    const now = new Date();
    // Compare dates at start of day
    const startOfDayBill = new Date(billDate.getFullYear(), billDate.getMonth(), billDate.getDate()).getTime();
    const startOfDayNow = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const diffTime = startOfDayNow - startOfDayBill;
    const diffDays = Math.floor(diffTime / (1000 * 60 * 60 * 24));
    return Math.max(0, diffDays);
  } catch {
    return 0;
  }
}

/**
 * Converts a numeric amount into Indian Rupee words (e.g. 13364 -> "Rupees Thirteen Thousand Three Hundred Sixty Four Only")
 */
export function numberToIndianWords(amount: number): string {
  const num = Math.round(Math.max(0, Number(amount) || 0));
  if (num === 0) return 'Rupees Zero Only';

  const ones = [
    '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
    'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
    'Seventeen', 'Eighteen', 'Nineteen'
  ];
  const tens = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

  const twoDigits = (n: number): string => {
    if (n < 20) return ones[n];
    const t = Math.floor(n / 10);
    const o = n % 10;
    return `${tens[t]}${o > 0 ? ' ' + ones[o] : ''}`;
  };

  const threeDigits = (n: number): string => {
    const h = Math.floor(n / 100);
    const r = n % 100;
    if (h === 0) return twoDigits(r);
    return `${ones[h]} Hundred${r > 0 ? ' ' + twoDigits(r) : ''}`;
  };

  const parts: string[] = [];
  let remaining = num;

  const crore = Math.floor(remaining / 10000000);
  if (crore > 0) {
    parts.push(`${threeDigits(crore)} Crore`);
    remaining %= 10000000;
  }

  const lakh = Math.floor(remaining / 100000);
  if (lakh > 0) {
    parts.push(`${twoDigits(lakh)} Lakh`);
    remaining %= 100000;
  }

  const thousand = Math.floor(remaining / 1000);
  if (thousand > 0) {
    parts.push(`${twoDigits(thousand)} Thousand`);
    remaining %= 1000;
  }

  if (remaining > 0) {
    parts.push(threeDigits(remaining));
  }

  return `Rupees ${parts.join(' ')} Only`;
}

