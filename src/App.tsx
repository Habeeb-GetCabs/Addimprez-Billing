import { useState, useEffect } from 'react';
import { LoaderCircle } from 'lucide-react';
import {
  BillDocument, Customer, Product, Category, BusinessSettings, PaymentRecord, DocumentType
} from './types';
import {
  getBusinessSettings, getCategories, getProducts, getCustomers, getDocuments,
  saveBusinessSettings, saveCategories, saveProducts, saveCustomers,
  saveDocument, deleteDocument, saveCustomer, saveProduct, deleteProduct,
  generateNextNumber
} from './utils/storage';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS } from './data/initialDatabase';
import { AndroidHeader } from './components/AndroidHeader';
import { AndroidBottomNav, NavigationTab } from './components/AndroidBottomNav';
import { DashboardView } from './components/DashboardView';
import { BillingScreen } from './components/BillingScreen';
import { DocumentListView } from './components/DocumentListView';
import { CustomerManagement } from './components/CustomerManagement';
import { PriceCatalogAdmin } from './components/PriceCatalogAdmin';
import { SettingsAndBackup } from './components/SettingsAndBackup';
import { DocumentDetailModal } from './components/DocumentDetailModal';
import { GlobalSearchModal } from './components/GlobalSearchModal';
import { parseBillFromUrl } from './utils/shareableLink';
import { SplashIntro, shouldShowSplashIntro } from './components/SplashIntro';
import { MIGRATED_CUSTOMERS, MIGRATED_DOCUMENTS, MIGRATED_EXTRA_CATEGORIES, MIGRATED_EXTRA_PRODUCTS, MIGRATED_SETTINGS } from './data/offlineMigration';

export default function App() {
  const [showSplash, setShowSplash] = useState<boolean>(() => shouldShowSplashIntro());
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [settings, setSettings] = useState<BusinessSettings>(() => getBusinessSettings());
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [documents, setDocuments] = useState<BillDocument[]>([]);
  const [editingDoc, setEditingDoc] = useState<BillDocument | null>(null);
  const [defaultBillingType, setDefaultBillingType] = useState<DocumentType>('QUOTATION');
  const [viewingDoc, setViewingDoc] = useState<BillDocument | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  const refreshWorkspace = () => {
    setSettings(getBusinessSettings());
    setCategories(getCategories());
    setProducts(getProducts());
    setCustomers(getCustomers());
    setDocuments(getDocuments());
  };

  useEffect(() => {
    try {
      // One-time local catalogue initialization. Existing local edits are never overwritten.
      const storedCategories = getCategories();
      const storedProducts = getProducts();
      if (storedCategories.length === 0) saveCategories(INITIAL_CATEGORIES);
      if (storedProducts.length === 0) saveProducts(INITIAL_PRODUCTS);
      // Import the last cloud snapshot exactly once on this browser/device.
      if (localStorage.getItem('addimprez_offline_migration_v1') !== 'complete') {
        saveCategories([...getCategories(), ...MIGRATED_EXTRA_CATEGORIES.filter(item => !getCategories().some(existing => existing.id === item.id))]);
        saveProducts([...getProducts(), ...MIGRATED_EXTRA_PRODUCTS.filter(item => !getProducts().some(existing => existing.id === item.id))]);
        if (getCustomers().length === 0) saveCustomers(MIGRATED_CUSTOMERS);
        if (getDocuments().length === 0) {
          const importedDocs = MIGRATED_DOCUMENTS.map(doc => ({ ...doc, id: doc.id }));
          importedDocs.forEach(doc => saveDocument(doc));
        }
        saveBusinessSettings({ ...getBusinessSettings(), ...MIGRATED_SETTINGS });
        localStorage.setItem('addimprez_offline_migration_v1', 'complete');
      }
      refreshWorkspace();
      setWorkspaceReady(true);
    } catch (error) {
      setWorkspaceError(error instanceof Error ? error.message : 'Unable to open local workspace.');
      setWorkspaceReady(true);
    }
  }, []);

  useEffect(() => {
    if (!workspaceReady) return;
    const bill = parseBillFromUrl(documents);
    if (bill) setViewingDoc(bill);
    const checkUrlForBill = () => {
      const shared = parseBillFromUrl(documents);
      if (shared) setViewingDoc(shared);
    };
    window.addEventListener('hashchange', checkUrlForBill);
    return () => window.removeEventListener('hashchange', checkUrlForBill);
  }, [documents, workspaceReady]);

  const handleCloseViewingDoc = () => {
    setViewingDoc(null);
    if (window.location.hash.includes('bill=') || window.location.hash.includes('view=') || window.location.hash.includes('doc=')) {
      try { history.replaceState(null, '', window.location.pathname + window.location.search); }
      catch { window.location.hash = ''; }
    }
  };

  const withSaving = async (task: () => void | Promise<void>) => {
    setSaving(true);
    setWorkspaceError('');
    try { await task(); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'The change could not be saved.';
      setWorkspaceError(message);
      alert(message);
    } finally { setSaving(false); }
  };

  const allocateLocalDocumentNumber = async (type: DocumentType): Promise<string> => {
    const result = generateNextNumber(type);
    setSettings(result.updatedSettings);
    return result.documentNumber;
  };

  const handleStartNewBilling = (type: DocumentType) => {
    setEditingDoc(null);
    setDefaultBillingType(type);
    setActiveTab('billing');
  };

  const handleNewBillingForCustomer = async (customer: Customer, type: DocumentType) => {
    await withSaving(async () => {
      const nextNumber = await allocateLocalDocumentNumber(type);
      const now = new Date().toISOString();
      const blankDoc: BillDocument = {
        id: `doc_${crypto.randomUUID()}`, documentType: type, documentNumber: nextNumber,
        date: now, customerId: customer.id, customerName: customer.name,
        customerMobile: customer.mobile, customerAddress: customer.address, customerGst: customer.gstNumber,
        items: [], additionalCharges: [], subtotal: 0, discountType: 'FIXED', discountValue: 0,
        discountAmount: 0, additionalChargesTotal: 0, gstEnabled: settings.taxEnabledByDefault,
        gstPercentage: settings.defaultTaxPercentage, gstAmount: 0, grandTotal: 0, advancePaid: 0,
        balanceDue: 0, payments: [], termsAndConditions: [], status: 'Draft',
        createdAt: now, updatedAt: now
      };
      setEditingDoc(blankDoc);
      setDefaultBillingType(type);
      setActiveTab('billing');
    });
  };

  const handleSaveDocument = async (doc: BillDocument) => {
    await withSaving(() => {
      const updated = { ...doc, updatedAt: new Date().toISOString() };
      const next = saveDocument(updated);
      setDocuments(next);
      setViewingDoc(updated);
      setActiveTab('history');
    });
  };

  const handleEditDocument = (doc: BillDocument) => {
    setViewingDoc(null);
    setEditingDoc(doc);
    setDefaultBillingType(doc.documentType);
    setActiveTab('billing');
  };

  const handleDeleteDocument = async (docId: string) => {
    await withSaving(() => {
      setDocuments(deleteDocument(docId));
      if (viewingDoc?.id === docId) setViewingDoc(null);
    });
  };

  const handleConvertQuotation = async (quotation: BillDocument, targetType: 'INVOICE' | 'CASH_BILL') => {
    await withSaving(async () => {
      const number = await allocateLocalDocumentNumber(targetType);
      const now = new Date().toISOString();
      const newDoc: BillDocument = {
        ...quotation,
        id: `${targetType === 'CASH_BILL' ? 'cb' : 'inv'}_${crypto.randomUUID()}`,
        documentType: targetType,
        documentNumber: number,
        date: now,
        validUntil: undefined,
        status: quotation.balanceDue <= 0 && quotation.grandTotal > 0 ? 'Paid' : (quotation.advancePaid > 0 ? 'Partial' : 'Draft'),
        createdAt: now,
        updatedAt: now,
        convertedFromQuotationId: quotation.id,
      };
      const updatedQuotation = { ...quotation, convertedToInvoiceId: newDoc.id, status: 'Converted' as const, updatedAt: now };
      saveDocument(updatedQuotation);
      const next = saveDocument(newDoc);
      setDocuments(next);
      setViewingDoc(newDoc);
    });
  };

  const handleConvertToInvoice = (quotation: BillDocument) => handleConvertQuotation(quotation, 'INVOICE');

  const handleRecordPayment = async (docId: string, payment: PaymentRecord) => {
    await withSaving(() => {
      const doc = documents.find(item => item.id === docId);
      if (!doc) return;
      const payments = [...(doc.payments || []), { ...payment, id: payment.id || `pay_${crypto.randomUUID()}` }];
      const advancePaid = (doc.advancePaid || 0) + payment.amount;
      const balanceDue = Math.max(0, doc.grandTotal - advancePaid);
      const updated = {
        ...doc, payments, advancePaid, balanceDue,
        status: balanceDue <= 0 ? 'Paid' as const : 'Partial' as const,
        updatedAt: new Date().toISOString()
      };
      setDocuments(saveDocument(updated));
      setViewingDoc(updated);
    });
  };

  const handleSaveCustomer = async (customer: Customer) => {
    await withSaving(() => setCustomers(saveCustomer(customer)));
  };

  const handleSaveProduct = async (product: Product) => {
    await withSaving(() => setProducts(saveProduct(product)));
  };

  const handleDeleteProduct = async (productId: string) => {
    await withSaving(() => setProducts(deleteProduct(productId)));
  };

  const handleAddCategory = async (category: Category) => {
    await withSaving(() => {
      const current = getCategories();
      const index = current.findIndex(item => item.id === category.id);
      const updated = index >= 0 ? current.map(item => item.id === category.id ? category : item) : [...current, category];
      saveCategories(updated);
      setCategories(updated);
    });
  };

  const handleResetToDefaults = async () => {
    await withSaving(() => {
      const currentCategories = getCategories();
      const currentProducts = getProducts();
      saveCategories([...INITIAL_CATEGORIES, ...currentCategories.filter(item => !INITIAL_CATEGORIES.some(seed => seed.id === item.id))]);
      saveProducts([...INITIAL_PRODUCTS, ...currentProducts.filter(item => !INITIAL_PRODUCTS.some(seed => seed.id === item.id))]);
      refreshWorkspace();
      alert('Starter product catalogue restored. Your custom products were kept.');
    });
  };

  const handleSaveSettings = async (newSettings: BusinessSettings) => {
    await withSaving(() => {
      saveBusinessSettings(newSettings);
      setSettings(getBusinessSettings());
    });
  };

  const reloadAllData = () => refreshWorkspace();

  const content = !workspaceReady ? (
    <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white"><LoaderCircle className="mr-2 animate-spin" />Opening Addimprez on this device…</div>
  ) : workspaceError && categories.length === 0 && products.length === 0 && documents.length === 0 && customers.length === 0 ? (
    <div className="min-h-screen bg-slate-950 p-6 text-white"><h1 className="text-xl font-bold">Unable to open Addimprez</h1><p className="mt-3 text-sm text-red-300">{workspaceError}</p><button className="mt-5 rounded-xl bg-white px-4 py-2 font-semibold text-slate-900" onClick={() => { setWorkspaceError(''); refreshWorkspace(); }}>Retry</button></div>
  ) : (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <AndroidHeader settings={settings} activeTab={activeTab} onOpenSearch={() => setIsSearchOpen(true)} onNewBilling={handleStartNewBilling} onOpenSettings={() => setActiveTab('settings')} />
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-2 text-xs text-slate-500">
        <span><strong className="text-slate-700">Offline workspace</strong> · Data stored on this device</span>
        <div className="flex items-center gap-2">{saving && <span className="inline-flex items-center gap-1"><LoaderCircle size={13} className="animate-spin" />Saving</span>}<span className="rounded-lg bg-emerald-50 px-2 py-1 font-semibold text-emerald-700">Local data</span></div>
      </div>
      {workspaceError && <div role="alert" className="mx-auto my-2 w-full max-w-5xl rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{workspaceError}</div>}
      <main className="flex-1 w-full max-w-5xl mx-auto">
        {activeTab === 'dashboard' && <DashboardView documents={documents} customers={customers} settings={settings} onNewBilling={handleStartNewBilling} onSelectDocument={doc => setViewingDoc(doc)} onConvertToInvoice={handleConvertToInvoice} onNavigateToTab={setActiveTab} />}
        {activeTab === 'billing' && <BillingScreen initialDocument={editingDoc} defaultType={defaultBillingType} categories={categories} products={products} customers={customers} settings={settings} onSaveDocument={handleSaveDocument} onPreviewDocument={doc => setViewingDoc(doc)} onCancel={() => { setEditingDoc(null); setActiveTab('dashboard'); }} onAddNewCustomer={handleSaveCustomer} onAddNewProduct={handleSaveProduct} onAllocateDocumentNumber={allocateLocalDocumentNumber} />}
        {activeTab === 'history' && <DocumentListView documents={documents} settings={settings} onSelectDocument={doc => setViewingDoc(doc)} onNewDocument={handleStartNewBilling} onDeleteDocument={handleDeleteDocument} onUpdateDocument={handleSaveDocument} onConvertToInvoice={handleConvertToInvoice} />}
        {activeTab === 'customers' && <CustomerManagement customers={customers} documents={documents} settings={settings} onSaveCustomer={handleSaveCustomer} onSelectDocument={doc => setViewingDoc(doc)} onNewBillingForCustomer={handleNewBillingForCustomer} />}
        {activeTab === 'catalog' && <PriceCatalogAdmin categories={categories} products={products} onSaveProduct={handleSaveProduct} onDeleteProduct={handleDeleteProduct} onAddCategory={handleAddCategory} onResetToDefaults={handleResetToDefaults} />}
        {activeTab === 'settings' && <SettingsAndBackup settings={settings} onSaveSettings={handleSaveSettings} onDatabaseRestored={reloadAllData} />}
      </main>
      {viewingDoc && <DocumentDetailModal document={viewingDoc} settings={settings} onClose={handleCloseViewingDoc} onEdit={handleEditDocument} onConvertToInvoice={handleConvertToInvoice} onConvertQuotation={handleConvertQuotation} onUpdatePayment={handleRecordPayment} />}
      {isSearchOpen && <GlobalSearchModal documents={documents} customers={customers} products={products} onClose={() => setIsSearchOpen(false)} onSelectDocument={doc => setViewingDoc(doc)} onSelectCustomer={() => setActiveTab('customers')} onSelectProduct={() => setActiveTab('catalog')} />}
      <AndroidBottomNav activeTab={activeTab} onTabChange={(tab: NavigationTab) => { if (tab === 'billing') { setEditingDoc(null); setDefaultBillingType('QUOTATION'); } setActiveTab(tab); }} />
    </div>
  );

  return <>{content}{showSplash && <SplashIntro onComplete={() => setShowSplash(false)} />}</>;
}
