import { useState, useEffect } from 'react';
import { LogOut, LoaderCircle } from 'lucide-react';
import { supabase } from './lib/supabase';
import { LoginScreen, ChangePasswordScreen, loadStaffMembership, StaffMembership } from './components/LoginScreen';
import {
  BillDocument, Customer, Product, Category, BusinessSettings, PaymentRecord, DocumentType
} from './types';
import {
  loadCloudWorkspace, saveCloudDocument, deleteCloudDocument, saveCloudRecord,
  deleteCloudRecord, saveCloudSettings, allocateCloudDocumentNumber
} from './lib/cloudData';
import { INITIAL_CATEGORIES, INITIAL_PRODUCTS, INITIAL_BUSINESS_SETTINGS } from './data/initialDatabase';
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

export default function App() {
  const [membership, setMembership] = useState<StaffMembership | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [workspaceReady, setWorkspaceReady] = useState(false);
  const [workspaceError, setWorkspaceError] = useState('');
  const [activeTab, setActiveTab] = useState<NavigationTab>('dashboard');
  const [settings, setSettings] = useState<BusinessSettings>(INITIAL_BUSINESS_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [documents, setDocuments] = useState<BillDocument[]>([]);
  const [editingDoc, setEditingDoc] = useState<BillDocument | null>(null);
  const [defaultBillingType, setDefaultBillingType] = useState<DocumentType>('QUOTATION');
  const [viewingDoc, setViewingDoc] = useState<BillDocument | null>(null);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(async ({ data }) => {
      if (!active) return;
      if (data.session?.user) {
        try {\n          const staffMembership = await loadStaffMembership(data.session.user.id);\n          setMembership({ ...staffMembership, must_change_password: data.session.user.user_metadata?.must_change_password !== false });\n        }
        catch { setMembership(null); }
      }
      if (active) setAuthReady(true);
    });
    const { data: listener } = supabase.auth.onAuthStateChange((_event, session) => {
      if (!session) {
        setMembership(null);
        setWorkspaceReady(false);
      }
    });
    return () => { active = false; listener.subscription.unsubscribe(); };
  }, []);

  const refreshWorkspace = async () => {
    const workspace = await loadCloudWorkspace();
    setSettings(workspace.settings);
    setCategories(workspace.categories);
    setProducts(workspace.products);
    setCustomers(workspace.customers);
    setDocuments(workspace.documents);
  };

  useEffect(() => {
    if (!membership) return;
    let active = true;
    setWorkspaceReady(false);
    setWorkspaceError('');
    (async () => {
      try {
        let workspace = await loadCloudWorkspace();
        // Seed only the shared starter product catalogue when the cloud catalogue is empty.
        // Never upload local sample customers or sample quotations.
        if (workspace.categories.length === 0 && workspace.products.length === 0) {
          await Promise.all([
            ...INITIAL_CATEGORIES.map(record => saveCloudRecord('category', record)),
            ...INITIAL_PRODUCTS.map(record => saveCloudRecord('product', record)),
          ]);
          workspace = await loadCloudWorkspace();
        }
        if (!active) return;
        setSettings(workspace.settings);
        setCategories(workspace.categories);
        setProducts(workspace.products);
        setCustomers(workspace.customers);
        setDocuments(workspace.documents);
        setWorkspaceReady(true);
      } catch (error) {
        if (active) {
          setWorkspaceError(error instanceof Error ? error.message : 'Unable to load the shared workspace.');
          setWorkspaceReady(true);
        }
      }
    })();
    return () => { active = false; };
  }, [membership?.user_id]);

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

  const withSaving = async (task: () => Promise<void>) => {
    setSaving(true);
    setWorkspaceError('');
    try { await task(); }
    catch (error) {
      const message = error instanceof Error ? error.message : 'The change could not be saved.';
      setWorkspaceError(message);
      alert(message);
      throw error;
    } finally { setSaving(false); }
  };

  const handleStartNewBilling = (type: DocumentType) => {
    setEditingDoc(null);
    setDefaultBillingType(type);
    setActiveTab('billing');
  };

  const handleNewBillingForCustomer = async (customer: Customer, type: DocumentType) => {
    await withSaving(async () => {
      const nextNumber = await allocateCloudDocumentNumber(type);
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
    await withSaving(async () => {
      const exists = documents.some(item => item.id === doc.id);
      const updated = { ...doc, updatedAt: new Date().toISOString() };
      await saveCloudDocument(updated, !exists);
      await refreshWorkspace();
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
    await withSaving(async () => {
      await deleteCloudDocument(docId);
      await refreshWorkspace();
      if (viewingDoc?.id === docId) setViewingDoc(null);
    });
  };

  const handleConvertQuotation = async (quotation: BillDocument, targetType: 'INVOICE' | 'CASH_BILL') => {
    await withSaving(async () => {
      const number = await allocateCloudDocumentNumber(targetType);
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
      await saveCloudDocument(updatedQuotation, false);
      await saveCloudDocument(newDoc, true);
      await refreshWorkspace();
      setViewingDoc(newDoc);
    });
  };

  const handleConvertToInvoice = (quotation: BillDocument) => handleConvertQuotation(quotation, 'INVOICE');

  const handleRecordPayment = async (docId: string, payment: PaymentRecord) => {
    await withSaving(async () => {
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
      await saveCloudDocument(updated, false);
      await refreshWorkspace();
      setViewingDoc(updated);
    });
  };

  const handleSaveCustomer = async (customer: Customer) => {
    await withSaving(async () => {
      await saveCloudRecord('customer', customer);
      await refreshWorkspace();
    });
  };

  const handleSaveProduct = async (product: Product) => {
    await withSaving(async () => {
      await saveCloudRecord('product', product);
      await refreshWorkspace();
    });
  };

  const handleDeleteProduct = async (productId: string) => {
    await withSaving(async () => {
      await deleteCloudRecord('product', productId);
      await refreshWorkspace();
    });
  };

  const handleAddCategory = async (category: Category) => {
    await withSaving(async () => {
      await saveCloudRecord('category', category);
      await refreshWorkspace();
    });
  };

  const handleResetToDefaults = async () => {
    await withSaving(async () => {
      await Promise.all([
        ...INITIAL_CATEGORIES.map(record => saveCloudRecord('category', record)),
        ...INITIAL_PRODUCTS.map(record => saveCloudRecord('product', record)),
      ]);
      await refreshWorkspace();
      alert('Starter product catalogue restored.');
    });
  };

  const handleSaveSettings = async (newSettings: BusinessSettings) => {
    if (membership.role !== 'admin') {
      alert('Only Noufal can change business settings.');
      return;
    }
    await withSaving(async () => {
      await saveCloudSettings(newSettings);
      await refreshWorkspace();
    });
  };

  const reloadAllData = () => { void refreshWorkspace().catch(error => setWorkspaceError(error.message)); };

  if (!authReady) return <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white">Loading secure workspace…</div>;
  if (!membership) return <LoginScreen onAuthenticated={setMembership} />;\n  if (membership.must_change_password) return <ChangePasswordScreen onComplete={() => setMembership(current => current ? { ...current, must_change_password: false } : current)} />;
  if (!workspaceReady) return <div className="min-h-screen flex items-center justify-center bg-slate-950 text-white"><LoaderCircle className="mr-2 animate-spin" />Loading Addimprez workspace…</div>;
  if (workspaceError && categories.length === 0 && products.length === 0 && documents.length === 0 && customers.length === 0) {
    return <div className="min-h-screen bg-slate-950 p-6 text-white"><h1 className="text-xl font-bold">Unable to open Addimprez</h1><p className="mt-3 text-sm text-red-300">{workspaceError}</p><button className="mt-5 rounded-xl bg-white px-4 py-2 font-semibold text-slate-900" onClick={() => { setWorkspaceReady(false); setWorkspaceError(''); void refreshWorkspace().then(() => setWorkspaceReady(true)).catch(error => { setWorkspaceError(error.message); setWorkspaceReady(true); }); }}>Retry</button></div>;
  }

  return (
    <div className="min-h-screen bg-slate-100 text-slate-900 flex flex-col font-sans selection:bg-indigo-100 selection:text-indigo-900">
      <AndroidHeader settings={settings} activeTab={activeTab} onOpenSearch={() => setIsSearchOpen(true)} onNewBilling={handleStartNewBilling} onOpenSettings={() => { if (membership.role === 'admin') setActiveTab('settings'); else alert('Business settings are managed by Noufal.'); }} />
      <div className="mx-auto flex w-full max-w-5xl items-center justify-between px-4 py-2 text-xs text-slate-500">
        <span>Signed in as <strong className="text-slate-700">{membership.display_name}</strong> · {membership.role === 'admin' ? 'Admin access' : 'Personal workspace'}</span>
        <div className="flex items-center gap-2">{saving && <span className="inline-flex items-center gap-1"><LoaderCircle size={13} className="animate-spin" />Saving</span>}<button onClick={async () => { await supabase.auth.signOut(); setMembership(null); }} className="inline-flex items-center gap-1 rounded-lg px-2 py-1 font-semibold text-slate-600 hover:bg-slate-200"><LogOut size={14} /> Sign out</button></div>
      </div>
      {workspaceError && <div role="alert" className="mx-auto my-2 w-full max-w-5xl rounded-lg bg-red-50 px-4 py-2 text-sm text-red-700">{workspaceError}</div>}
      <main className="flex-1 w-full max-w-5xl mx-auto">
        {activeTab === 'dashboard' && <DashboardView documents={documents} customers={customers} settings={settings} onNewBilling={handleStartNewBilling} onSelectDocument={doc => setViewingDoc(doc)} onConvertToInvoice={handleConvertToInvoice} onNavigateToTab={setActiveTab} />}
        {activeTab === 'billing' && <BillingScreen initialDocument={editingDoc} defaultType={defaultBillingType} categories={categories} products={products} customers={customers} settings={settings} onSaveDocument={handleSaveDocument} onPreviewDocument={doc => setViewingDoc(doc)} onCancel={() => { setEditingDoc(null); setActiveTab('dashboard'); }} onAddNewCustomer={handleSaveCustomer} onAddNewProduct={handleSaveProduct} onAllocateDocumentNumber={allocateCloudDocumentNumber} />}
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
}
