import { useState, useEffect } from 'react';
import { 
  X, 
  Download, 
  Printer, 
  FileCheck, 
  CreditCard, 
  Edit3, 
  Receipt,
  FileText,
  Link2,
  ExternalLink,
  Check,
  Loader2,
  MessageCircle,
  Image as ImageIcon,
  Banknote
} from 'lucide-react';
import { BillDocument, BusinessSettings, DocumentType, PaymentMethod, PaymentRecord } from '../types';
import { formatCurrency, formatDate } from '../utils/calculations';
import { 
  downloadBillPdf, 
  downloadBillAsImage,
  printBillPdf, 
  getPdfBlobUrlAsync, 
  openPdfInNewTab 
} from '../utils/pdfGenerator';
import { getShareableBillUrl } from '../utils/shareableLink';
import { LetterpadBillView } from './LetterpadBillView';
import { WhatsAppShareModal } from './WhatsAppShareModal';

interface DocumentDetailModalProps {
  document: BillDocument;
  settings: BusinessSettings;
  onClose: () => void;
  onEdit: (doc: BillDocument) => void;
  onConvertToInvoice: (quotation: BillDocument) => void;
  onConvertQuotation?: (quotation: BillDocument, targetType: 'INVOICE' | 'CASH_BILL') => void;
  onUpdatePayment: (docId: string, payment: PaymentRecord) => void;
}

export function DocumentDetailModal({
  document: doc,
  settings,
  onClose,
  onEdit,
  onConvertToInvoice,
  onConvertQuotation,
  onUpdatePayment
}: DocumentDetailModalProps) {
  const [previewDocType, setPreviewDocType] = useState<DocumentType>(doc.documentType);
  const [showPaymentForm, setShowPaymentForm] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState<number>(doc.balanceDue);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('UPI');
  const [paymentRef, setPaymentRef] = useState('');
  const [showPdfIframe, setShowPdfIframe] = useState(false);
  const [pdfUrl, setPdfUrl] = useState<string>('');
  const [isLoadingPdfPreview, setIsLoadingPdfPreview] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [isSavingPdf, setIsSavingPdf] = useState(false);
  const [isSavingImg, setIsSavingImg] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const [saveStatus, setSaveStatus] = useState<string | null>(null);
  const [imgStatus, setImgStatus] = useState<string | null>(null);
  const [showWhatsAppModal, setShowWhatsAppModal] = useState(false);

  // Sync preview format when switching to a different saved document
  useEffect(() => {
    setPreviewDocType(doc.documentType);
    setPaymentAmount(doc.balanceDue);
  }, [doc.id, doc.documentType, doc.balanceDue]);

  // Regenerate inline PDF preview when toggling format while iframe is open
  useEffect(() => {
    if (!showPdfIframe) return;
    let cancelled = false;
    setIsLoadingPdfPreview(true);
    getPdfBlobUrlAsync(doc, settings, previewDocType)
      .then(url => {
        if (!cancelled) setPdfUrl(url);
      })
      .catch(err => console.error(err))
      .finally(() => {
        if (!cancelled) setIsLoadingPdfPreview(false);
      });
    return () => {
      cancelled = true;
    };
  }, [showPdfIframe, previewDocType, doc, settings]);

  const isQuotation = doc.documentType === 'QUOTATION';
  const activeTypeLabel =
    previewDocType === 'CASH_BILL'
      ? 'CASH BILL'
      : previewDocType === 'INVOICE'
      ? 'INVOICE'
      : 'QUOTATION';

  const handleRecordPayment = (e: React.FormEvent) => {
    e.preventDefault();
    if (paymentAmount <= 0) {
      alert('Payment amount must be greater than zero.');
      return;
    }
    const newRecord: PaymentRecord = {
      id: `pay_${Date.now()}`,
      amount: paymentAmount,
      method: paymentMethod,
      date: new Date().toISOString(),
      reference: paymentRef.trim() || undefined
    };
    onUpdatePayment(doc.id, newRecord);
    setShowPaymentForm(false);
  };

  const handlePreviewPdfToggle = () => {
    setShowPdfIframe(prev => !prev);
  };

  const handleSavePdf = async () => {
    if (isSavingPdf) return;
    setIsSavingPdf(true);
    try {
      const res = await downloadBillPdf(doc, settings, previewDocType);
      setSaveStatus(res.message || 'Saved!');
      setTimeout(() => setSaveStatus(null), 3000);
    } catch (err) {
      console.error(err);
      setSaveStatus('Error saving');
      setTimeout(() => setSaveStatus(null), 3000);
    } finally {
      setIsSavingPdf(false);
    }
  };

  const handleSaveImage = async () => {
    if (isSavingImg) return;
    setIsSavingImg(true);
    try {
      // Ensure letterpad DOM is visible during capture
      if (showPdfIframe) {
        setShowPdfIframe(false);
        await new Promise(r => setTimeout(r, 80));
      }
      const res = await downloadBillAsImage(doc, 'letterpad-bill-container', previewDocType);
      setImgStatus(res.message || 'Saved!');
      setTimeout(() => setImgStatus(null), 3000);
    } catch (err) {
      console.error(err);
      setImgStatus('Error');
      setTimeout(() => setImgStatus(null), 3000);
    } finally {
      setIsSavingImg(false);
    }
  };

  const handlePrint = async () => {
    if (isPrinting) return;
    setIsPrinting(true);
    try {
      await printBillPdf(doc, settings, previewDocType);
    } catch (err) {
      console.error(err);
    } finally {
      setIsPrinting(false);
    }
  };

  const handleCopyLink = () => {
    try {
      const url = getShareableBillUrl(doc);
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(url).then(() => {
          setCopiedLink(true);
          setTimeout(() => setCopiedLink(false), 2500);
        }).catch(() => {
          prompt('Copy this link to view or share the bill:', url);
        });
      } else {
        prompt('Copy this link to view or share the bill:', url);
      }
    } catch (e) {
      console.error(e);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/70 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto print:p-0 print:bg-white print:static">
      <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[96vh] flex flex-col shadow-2xl overflow-hidden border border-slate-200 print:border-none print:shadow-none print:max-w-none print:max-h-none print:rounded-none">
        {/* Modal Top Control Bar */}
        <div className="no-print p-3.5 bg-slate-900 text-white flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <span className={`p-1.5 rounded-lg text-white ${
              previewDocType === 'CASH_BILL'
                ? 'bg-[#e21e44]'
                : previewDocType === 'INVOICE'
                ? 'bg-[#2a68b1]'
                : 'bg-indigo-600'
            }`}>
              {previewDocType === 'CASH_BILL' ? (
                <Banknote size={17} />
              ) : previewDocType === 'INVOICE' ? (
                <Receipt size={17} />
              ) : (
                <FileText size={17} />
              )}
            </span>
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="font-extrabold text-sm">{doc.documentNumber}</h3>
                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full uppercase ${
                  previewDocType === 'CASH_BILL'
                    ? 'bg-rose-500/30 text-rose-200'
                    : previewDocType === 'INVOICE'
                    ? 'bg-blue-500/30 text-blue-200'
                    : 'bg-indigo-500/30 text-indigo-200'
                }`}>
                  {activeTypeLabel}
                </span>
                {doc.convertedToInvoiceId && (
                  <span className="text-[10px] font-semibold bg-emerald-500/30 text-emerald-200 px-2 py-0.5 rounded-full">
                    Converted
                  </span>
                )}
              </div>
              <p className="text-[11px] text-slate-400">
                Created on {formatDate(doc.date)}
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="p-1.5 rounded-lg hover:bg-slate-800 text-slate-400 hover:text-white transition"
          >
            <X size={20} />
          </button>
        </div>

        {/* 3-Way Printout Format Switcher (Same data, choose Quotation / Cash Bill / Invoice) */}
        <div className="no-print bg-white px-3 py-2 border-b border-slate-200 flex items-center justify-between gap-2 flex-wrap shrink-0">
          <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-600 uppercase tracking-wider">
            <span>Print As:</span>
          </div>
          <div className="flex items-center bg-slate-100 p-1 rounded-xl gap-1">
            <button
              type="button"
              onClick={() => setPreviewDocType('QUOTATION')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                previewDocType === 'QUOTATION'
                  ? 'bg-indigo-600 text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FileText size={13} />
              <span>Quotation</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDocType('CASH_BILL')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                previewDocType === 'CASH_BILL'
                  ? 'bg-[#e21e44] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Banknote size={13} />
              <span>Cash Bill</span>
            </button>
            <button
              type="button"
              onClick={() => setPreviewDocType('INVOICE')}
              className={`px-3 py-1 rounded-lg text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                previewDocType === 'INVOICE'
                  ? 'bg-[#2a68b1] text-white shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <Receipt size={13} />
              <span>Invoice</span>
            </button>
          </div>
        </div>

        {/* Action Button Bar */}
        <div className="no-print bg-slate-100 p-2.5 border-b border-slate-200 flex items-center gap-1.5 overflow-x-auto shrink-0">
          {/* Preview PDF */}
          <button
            type="button"
            onClick={handlePreviewPdfToggle}
            className={`px-3 py-2 sm:py-1.5 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation ${
              showPdfIframe 
                ? 'bg-indigo-600 text-white shadow-xs' 
                : 'bg-white hover:bg-slate-50 text-slate-700 border border-slate-300'
            }`}
          >
            <FileText size={14} />
            <span>{showPdfIframe ? 'Hide PDF' : 'Preview PDF'}</span>
          </button>

          {/* Save PDF */}
          <button
            type="button"
            disabled={isSavingPdf}
            onClick={handleSavePdf}
            className="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation disabled:opacity-60"
            title="Download or save PDF file"
          >
            {isSavingPdf ? (
              <Loader2 size={14} className="animate-spin text-indigo-600" />
            ) : saveStatus ? (
              <Check size={14} className="text-emerald-600" />
            ) : (
              <Download size={14} />
            )}
            <span>{isSavingPdf ? 'Saving PDF...' : saveStatus ? saveStatus : 'Save PDF'}</span>
          </button>

          {/* Save Image (PNG) */}
          <button
            type="button"
            disabled={isSavingImg}
            onClick={handleSaveImage}
            className="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation disabled:opacity-60"
            title="Download as PNG image"
          >
            {isSavingImg ? (
              <Loader2 size={14} className="animate-spin text-indigo-600" />
            ) : imgStatus ? (
              <Check size={14} className="text-emerald-600" />
            ) : (
              <ImageIcon size={14} />
            )}
            <span>{isSavingImg ? 'Saving...' : imgStatus ? imgStatus : 'Save Image'}</span>
          </button>

          {/* Print Letterpad / Bill */}
          <button
            type="button"
            disabled={isPrinting}
            onClick={handlePrint}
            className="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation disabled:opacity-60"
            title="Print bill or open print dialog"
          >
            {isPrinting ? (
              <Loader2 size={14} className="animate-spin text-indigo-600" />
            ) : (
              <Printer size={14} />
            )}
            <span>{isPrinting ? 'Opening...' : 'Print'}</span>
          </button>

          {/* WhatsApp Share */}
          <button
            type="button"
            onClick={() => setShowWhatsAppModal(true)}
            className="px-3 py-2 sm:py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation"
            title="Share bill directly on WhatsApp"
          >
            <MessageCircle size={14} className="fill-white/30" />
            <span>WhatsApp Share</span>
          </button>

          {/* Copy Shareable Online Link */}
          <button
            type="button"
            onClick={handleCopyLink}
            className="px-3 py-2 sm:py-1.5 bg-white hover:bg-slate-50 text-slate-700 rounded-lg text-xs font-bold border border-slate-300 transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation"
            title="Copy online link for customer to view this bill directly"
          >
            {copiedLink ? <Check size={14} className="text-emerald-600" /> : <Link2 size={14} />}
            <span>{copiedLink ? 'Link Copied!' : 'Copy Link'}</span>
          </button>

          {/* Convert Quotation -> Cash Bill or Invoice Buttons */}
          {isQuotation && !doc.convertedToInvoiceId && (
            <>
              {onConvertQuotation && (
                <button
                  type="button"
                  onClick={() => onConvertQuotation(doc, 'CASH_BILL')}
                  className="px-3 py-2 sm:py-1.5 bg-[#e21e44] hover:bg-rose-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 shrink-0 ml-auto cursor-pointer select-none active:scale-95 touch-manipulation"
                >
                  <Banknote size={14} />
                  <span>To Cash Bill</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => (onConvertQuotation ? onConvertQuotation(doc, 'INVOICE') : onConvertToInvoice(doc))}
                className={`px-3 py-2 sm:py-1.5 bg-violet-600 hover:bg-violet-700 text-white rounded-lg text-xs font-bold shadow-xs transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation ${
                  onConvertQuotation ? '' : 'ml-auto'
                }`}
              >
                <FileCheck size={14} />
                <span>To Invoice</span>
              </button>
            </>
          )}

          {/* Edit Button */}
          <button
            type="button"
            onClick={() => onEdit(doc)}
            className="px-3 py-2 sm:py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-800 rounded-lg text-xs font-bold transition flex items-center gap-1.5 shrink-0 cursor-pointer select-none active:scale-95 touch-manipulation"
          >
            <Edit3 size={14} />
            <span>Edit</span>
          </button>
        </div>

        {/* Body Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-slate-50">
          {/* If PDF Iframe is toggled */}
          {showPdfIframe && (
            <div className="border border-slate-300 rounded-xl overflow-hidden bg-white shadow-md">
              <div className="p-2.5 bg-slate-800 text-white text-xs font-bold flex justify-between items-center flex-wrap gap-2">
                <span className="flex items-center gap-1.5">
                  <FileText size={14} className="text-indigo-400" />
                  <span>A4 PDF Document ({activeTypeLabel})</span>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openPdfInNewTab(doc, settings, previewDocType)}
                    className="text-[11px] bg-indigo-600 hover:bg-indigo-700 text-white font-semibold px-2 py-0.5 rounded transition flex items-center gap-1"
                  >
                    <ExternalLink size={12} />
                    <span>Open in New Tab</span>
                  </button>
                  <button
                    type="button"
                    disabled={isSavingPdf}
                    onClick={handleSavePdf}
                    className="text-[11px] bg-slate-700 hover:bg-slate-600 text-white font-semibold px-2 py-0.5 rounded transition flex items-center gap-1 cursor-pointer select-none"
                  >
                    {isSavingPdf ? <Loader2 size={12} className="animate-spin" /> : <Download size={12} />}
                    <span>{isSavingPdf ? 'Saving...' : 'Download'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowPdfIframe(false)}
                    className="text-[11px] text-slate-300 hover:text-white px-1.5 py-0.5"
                  >
                    Close
                  </button>
                </div>
              </div>
              <div className="relative bg-slate-100 min-h-[380px]">
                {isLoadingPdfPreview ? (
                  <div className="flex items-center justify-center h-96 text-slate-500 text-xs gap-2">
                    <Loader2 size={16} className="animate-spin" />
                    <span>Rendering {activeTypeLabel} PDF...</span>
                  </div>
                ) : pdfUrl ? (
                  <iframe
                    src={pdfUrl}
                    className="w-full h-96 border-none"
                    title="PDF Document"
                  />
                ) : null}
                {/* Fallback footer for mobile browsers that do not render inline PDFs */}
                <div className="p-2 bg-slate-100 text-[11px] text-slate-500 text-center border-t border-slate-200 flex items-center justify-center gap-2 flex-wrap">
                  <span>If your browser or phone does not display inline PDFs:</span>
                  <button
                    type="button"
                    onClick={() => openPdfInNewTab(doc, settings, previewDocType)}
                    className="font-bold text-indigo-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    <ExternalLink size={11} /> Open Full PDF
                  </button>
                  <span>or</span>
                  <button
                    type="button"
                    onClick={() => downloadBillPdf(doc, settings, previewDocType)}
                    className="font-bold text-indigo-600 hover:underline inline-flex items-center gap-0.5"
                  >
                    <Download size={11} /> Download File
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* Letterpad Document View matching the exact uploaded reference template */}
          <div className="w-full flex justify-center">
            <LetterpadBillView document={doc} settings={settings} previewDocType={previewDocType} />
          </div>

          {/* Payment Records Section & Add Payment Trigger (Hidden during print) */}
          <div className="no-print max-w-[820px] mx-auto p-4 bg-white rounded-xl border border-slate-200 shadow-xs space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-black text-slate-700 uppercase tracking-wider flex items-center gap-1.5">
                <CreditCard size={15} className="text-indigo-600" />
                <span>Payment & Transaction History</span>
              </span>

              {doc.balanceDue > 0 && !showPaymentForm && (
                <button
                  onClick={() => setShowPaymentForm(true)}
                  className="text-xs font-bold text-indigo-600 hover:text-indigo-800 bg-indigo-50 hover:bg-indigo-100 px-3 py-1 rounded-lg transition"
                >
                  + Record Payment
                </button>
              )}
            </div>

            {/* Recorded payments list */}
            {doc.payments && doc.payments.length > 0 ? (
              <div className="divide-y divide-slate-100 text-xs">
                {doc.payments.map((p, idx) => (
                  <div key={p.id || idx} className="py-2 flex items-center justify-between">
                    <div>
                      <span className="font-bold text-slate-800">{formatCurrency(p.amount)}</span>
                      <span className="text-slate-500 text-[11px] ml-2">via {p.method} on {formatDate(p.date)}</span>
                      {p.reference && (
                        <span className="text-[10px] text-slate-400 block mt-0.5">Ref: {p.reference}</span>
                      )}
                    </div>
                    <span className="text-[10px] font-bold text-emerald-700 bg-emerald-100 px-2 py-0.5 rounded-full">
                      Received
                    </span>
                  </div>
                ))}
              </div>
            ) : (
              <p className="text-xs text-slate-400">No payment transactions recorded yet.</p>
            )}

            {/* Record Payment Form */}
            {showPaymentForm && (
              <form onSubmit={handleRecordPayment} className="p-3 bg-slate-50 rounded-xl border border-indigo-200 space-y-2.5 mt-2">
                <div className="font-bold text-xs text-slate-800">
                  Record New Payment (Balance: {formatCurrency(doc.balanceDue)})
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600">Amount (₹)</label>
                    <input
                      type="number"
                      min="1"
                      max={doc.balanceDue}
                      value={paymentAmount}
                      onChange={e => setPaymentAmount(Number(e.target.value) || 0)}
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-bold"
                      required
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] font-semibold text-slate-600">Payment Mode</label>
                    <select
                      value={paymentMethod}
                      onChange={e => setPaymentMethod(e.target.value as PaymentMethod)}
                      className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs font-medium"
                    >
                      <option value="UPI">UPI (GPay/PhonePe)</option>
                      <option value="Cash">Cash</option>
                      <option value="Bank transfer">Bank Transfer (NEFT/IMPS)</option>
                      <option value="Card">Card / POS</option>
                      <option value="Other">Other</option>
                    </select>
                  </div>
                </div>
                <input
                  type="text"
                  placeholder="Transaction reference ID or note..."
                  value={paymentRef}
                  onChange={e => setPaymentRef(e.target.value)}
                  className="w-full bg-white border border-slate-300 rounded px-2 py-1 text-xs"
                />
                <div className="flex justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowPaymentForm(false)}
                    className="px-2.5 py-1 text-xs font-semibold text-slate-600 hover:bg-slate-200 rounded"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-3 py-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold rounded shadow-xs"
                  >
                    Confirm Payment
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      </div>

      {/* WhatsApp Share Modal */}
      {showWhatsAppModal && (
        <WhatsAppShareModal
          document={doc}
          settings={settings}
          overrideDocType={previewDocType}
          onClose={() => setShowWhatsAppModal(false)}
        />
      )}
    </div>
  );
}
