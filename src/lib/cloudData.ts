import { supabase } from './supabase';
import { BillDocument, BusinessSettings, Category, Customer, Product, DocumentType } from '../types';
import { INITIAL_BUSINESS_SETTINGS } from '../data/initialDatabase';

export const ADDIMPREZ_BUSINESS_ID = 'd20b73df-ecb5-4a5b-ad9c-c2b64eb1be7f';

export type CloudWorkspace = {
  settings: BusinessSettings;
  categories: Category[];
  products: Product[];
  customers: Customer[];
  documents: BillDocument[];
};

function throwIfError(error: { message: string } | null) {
  if (error) throw new Error(error.message);
}

export async function loadCloudWorkspace(): Promise<CloudWorkspace> {
  const [recordsResult, settingsResult, documentsResult] = await Promise.all([
    supabase.from('business_records')
      .select('id, record_type, payload')
      .eq('business_id', ADDIMPREZ_BUSINESS_ID),
    supabase.from('business_settings')
      .select('payload')
      .eq('business_id', ADDIMPREZ_BUSINESS_ID)
      .maybeSingle(),
    supabase.from('billing_documents')
      .select('id, payload, created_by_name')
      .eq('business_id', ADDIMPREZ_BUSINESS_ID)
      .order('created_at', { ascending: false }),
  ]);

  throwIfError(recordsResult.error);
  throwIfError(settingsResult.error);
  throwIfError(documentsResult.error);

  const records = recordsResult.data ?? [];
  const byType = (type: string) => records
    .filter(row => row.record_type === type)
    .map(row => row.payload) as never[];

  return {
    settings: (settingsResult.data?.payload as BusinessSettings | undefined) ?? INITIAL_BUSINESS_SETTINGS,
    categories: byType('category') as Category[],
    products: byType('product') as Product[],
    customers: byType('customer') as Customer[],
    documents: (documentsResult.data ?? []).map(row => ({ ...(row.payload as BillDocument), createdByName: row.created_by_name ?? (row.payload as BillDocument).createdByName })),
  };
}

export async function saveCloudDocument(document: BillDocument, isNew: boolean): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  throwIfError(userError);
  if (!userResult.user) throw new Error('Your session has expired. Please sign in again.');

  if (isNew) {
    const { data: membership, error: membershipError } = await supabase.from('business_memberships')
      .select('display_name')
      .eq('business_id', ADDIMPREZ_BUSINESS_ID)
      .eq('user_id', userResult.user.id)
      .maybeSingle();
    throwIfError(membershipError);

    const { error } = await supabase.from('billing_documents').insert({
      id: document.id,
      business_id: ADDIMPREZ_BUSINESS_ID,
      created_by: userResult.user.id,
      created_by_name: membership?.display_name ?? 'Team member',
      document_type: document.documentType,
      document_number: document.documentNumber,
      payload: document,
    });
    throwIfError(error);
  } else {
    const { error } = await supabase.from('billing_documents')
      .update({
        document_type: document.documentType,
        document_number: document.documentNumber,
        payload: document,
        updated_at: new Date().toISOString(),
      })
      .eq('business_id', ADDIMPREZ_BUSINESS_ID)
      .eq('id', document.id)
      .select('id')
      .single();
    throwIfError(error);
  }
}

export async function deleteCloudDocument(documentId: string): Promise<void> {
  const { error } = await supabase.from('billing_documents')
    .delete()
    .eq('business_id', ADDIMPREZ_BUSINESS_ID)
    .eq('id', documentId)
    .select('id')
    .single();
  throwIfError(error);
}

export async function saveCloudRecord<T extends { id: string }>(
  recordType: 'category' | 'product' | 'customer',
  record: T,
): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  throwIfError(userError);
  if (!userResult.user) throw new Error('Your session has expired. Please sign in again.');

  const { error } = await supabase.from('business_records').upsert({
    id: record.id,
    business_id: ADDIMPREZ_BUSINESS_ID,
    record_type: recordType,
    payload: record,
    updated_by: userResult.user.id,
  }, { onConflict: 'business_id,record_type,id' });
  throwIfError(error);
}

export async function saveCloudSettings(settings: BusinessSettings): Promise<void> {
  const { data: userResult, error: userError } = await supabase.auth.getUser();
  throwIfError(userError);
  if (!userResult.user) throw new Error('Your session has expired. Please sign in again.');

  const { error } = await supabase.from('business_settings').upsert({
    business_id: ADDIMPREZ_BUSINESS_ID,
    payload: settings,
    updated_by: userResult.user.id,
  }, { onConflict: 'business_id' });
  throwIfError(error);
}

export async function allocateCloudDocumentNumber(type: DocumentType): Promise<string> {
  const { data: number, error } = await supabase.rpc('allocate_document_number', {
    p_business_id: ADDIMPREZ_BUSINESS_ID,
    p_document_type: type,
  });
  throwIfError(error);
  const { data: settings } = await supabase.from('business_settings')
    .select('payload')
    .eq('business_id', ADDIMPREZ_BUSINESS_ID)
    .maybeSingle();
  const config = (settings?.payload as BusinessSettings | undefined) ?? INITIAL_BUSINESS_SETTINGS;

  if (type === 'QUOTATION') return `${config.quotationPrefix || 'ADD-QT-'}${number}`;
  if (type === 'CASH_BILL') return `${config.cashBillPrefix || ''}${String(number).padStart(3, '0')}`;
  return `${config.invoicePrefix || 'ADD-INV-'}${number}`;
}

export async function deleteCloudRecord(recordType: 'category' | 'product' | 'customer', recordId: string): Promise<void> {
  const { error } = await supabase.from('business_records')
    .delete()
    .eq('business_id', ADDIMPREZ_BUSINESS_ID)
    .eq('record_type', recordType)
    .eq('id', recordId);
  throwIfError(error);
}
