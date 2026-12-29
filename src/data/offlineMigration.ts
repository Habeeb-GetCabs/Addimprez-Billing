import { BillDocument, Customer, Category, Product, BusinessSettings } from '../types';

// Snapshot of the existing Addimprez Billing workspace, exported before moving to device storage.
export const MIGRATED_CUSTOMERS: Customer[] = [
  { id: 'cust_a773e4d2-da36-404c-afb0-faff5bc3b796', name: 'Ads International', mobile: '978********', address: 'Coimbatore', createdAt: '2026-12-24T16:35:58.226Z' }
];

const baseItem = (id: string, productId: string, productName: string, categoryName: string, rate: number, amount: number, width: number, height: number, area: number, minRate: number, maxRate: number) => ({
  id, productId, productName, categoryName, calculationType: 'AREA' as const,
  width, height, area, quantity: 1, unit: 'Sq.ft', rate, amount, minRate, maxRate, notes: ''
});

export const MIGRATED_DOCUMENTS: BillDocument[] = [
  {
    id: 'doc_1798525371994', documentType: 'QUOTATION', documentNumber: 'ADD-QT-104',
    date: '2026-12-29T00:00:00.000Z', customerId: 'guest', customerName: 'Beauty parlour',
    customerMobile: '', customerAddress: 'Kuniyamuthur',
    items: [baseItem('item_1798525280964_x9kbd','pg_p1_item12','Form with Vinyl','Flex & Sign Boards',90,1440,4,4,16,90,105)],
    additionalCharges: [{ id: 'chg_1798525338448_9xe', type: 'Designing', label: 'Graphic & Artwork Designing Charges', amount: 400 }],
    subtotal: 1440, discountType: 'FIXED', discountValue: 0, discountAmount: 0,
    additionalChargesTotal: 400, gstEnabled: false, gstPercentage: 0, gstAmount: 0,
    grandTotal: 1840, advancePaid: 0, balanceDue: 1840, payments: [], termsAndConditions: [],
    status: 'Draft', quotationStatus: 'PENDING', validUntil: '2027-01-13T00:00:00.000Z',
    createdAt: '2026-12-29T06:22:51.994Z', updatedAt: '2026-12-29T06:22:51.994Z'
  },
  {
    id: 'inv_6daae733-a7b0-4066-987b-76d6d3d8cc4a', documentType: 'INVOICE', documentNumber: 'ADD-INV-201',
    date: '2026-12-24T00:00:00.000Z', customerId: 'guest', customerName: 'Ads International',
    customerMobile: '978********', customerAddress: 'Coimbatore',
    items: [baseItem('item_1798130123082_9xyyg','pg_p1_item1','Ordinary Flex Change','Flex & Sign Boards',25,1250,10,5,50,25,30)],
    additionalCharges: [], subtotal: 1250, discountType: 'FIXED', discountValue: 0, discountAmount: 0,
    additionalChargesTotal: 0, gstEnabled: true, gstPercentage: 18, gstAmount: 225,
    grandTotal: 1475, advancePaid: 0, balanceDue: 1475, payments: [], termsAndConditions: [],
    status: 'Draft', createdAt: '2026-12-24T17:52:08.761Z', updatedAt: '2026-12-25T07:23:06.366Z'
  },
  {
    id: 'doc_1798132794383', documentType: 'QUOTATION', documentNumber: 'ADD-QT-103',
    date: '2026-12-24T00:00:00.000Z', customerId: 'cust_a773e4d2-da36-404c-afb0-faff5bc3b796',
    customerName: 'Ads International', customerMobile: '978********', customerAddress: 'Coimbatore',
    items: [baseItem('item_1798132789555_6pn1b','pg_p1_item1','Ordinary Flex Change','Flex & Sign Boards',25,1250,10,5,50,25,30)],
    additionalCharges: [], subtotal: 1250, discountType: 'FIXED', discountValue: 0, discountAmount: 0,
    additionalChargesTotal: 0, gstEnabled: false, gstPercentage: 0, gstAmount: 0,
    grandTotal: 1250, advancePaid: 0, balanceDue: 1250, payments: [], termsAndConditions: [],
    status: 'Draft', quotationStatus: 'PENDING', validUntil: '2027-01-08T00:00:00.000Z',
    createdAt: '2026-12-24T17:19:54.383Z', updatedAt: '2026-12-24T17:19:54.383Z'
  },
  {
    id: 'doc_1798131097768', documentType: 'QUOTATION', documentNumber: 'ADD-QT-102',
    date: '2026-12-24T00:00:00.000Z', customerId: 'cust_a773e4d2-da36-404c-afb0-faff5bc3b796',
    customerName: 'Ads International', customerMobile: '978********', customerAddress: 'Coimbatore',
    items: [baseItem('item_1798131095962_hmhnc','pg_p1_item4','Flex With Frame Star','Flex & Sign Boards',70,3500,10,5,50,70,80)],
    additionalCharges: [], subtotal: 3500, discountType: 'FIXED', discountValue: 0, discountAmount: 0,
    additionalChargesTotal: 0, gstEnabled: false, gstPercentage: 0, gstAmount: 0,
    grandTotal: 3500, advancePaid: 0, balanceDue: 3500, payments: [], termsAndConditions: [],
    status: 'Draft', quotationStatus: 'PENDING', validUntil: '2027-01-08T00:00:00.000Z',
    createdAt: '2026-12-24T16:51:37.768Z', updatedAt: '2026-12-24T16:51:37.768Z'
  },
  {
    id: 'doc_1798130158224', documentType: 'QUOTATION', documentNumber: 'ADD-QT-101',
    date: '2026-12-24T00:00:00.000Z', customerId: 'guest', customerName: 'Ads International',
    customerMobile: '978********', customerAddress: 'Coimbatore',
    items: [baseItem('item_1798130123082_9xyyg','pg_p1_item1','Ordinary Flex Change','Flex & Sign Boards',25,1250,10,5,50,25,30)],
    additionalCharges: [], subtotal: 1250, discountType: 'FIXED', discountValue: 0, discountAmount: 0,
    additionalChargesTotal: 0, gstEnabled: false, gstPercentage: 0, gstAmount: 0,
    grandTotal: 1250, advancePaid: 0, balanceDue: 1250, payments: [], termsAndConditions: [],
    status: 'Converted', quotationStatus: 'PENDING', validUntil: '2027-01-08T00:00:00.000Z',
    convertedToInvoiceId: 'inv_6daae733-a7b0-4066-987b-76d6d3d8cc4a',
    createdAt: '2026-12-24T16:35:58.224Z', updatedAt: '2026-12-24T17:52:08.761Z'
  }
];

export const MIGRATED_EXTRA_CATEGORIES: Category[] = [
  { id: 'cat_1798133401218', name: 'Acrylic', description: 'Product' }
];

export const MIGRATED_EXTRA_PRODUCTS: Product[] = [
  { id: 'prod_1798133406801', name: 'Acrylic box', maxPrice: 80, minPrice: 50, categoryId: 'cat_1798133401218', defaultRate: 25, defaultUnit: 'Pcs', description: '', categoryName: 'Acrylic', calculationType: 'QUANTITY' }
];

export const MIGRATED_SETTINGS: Partial<BusinessSettings> = {
  nextQuotationNumber: 105,
  nextInvoiceNumber: 202,
  nextCashBillNumber: 1
};
