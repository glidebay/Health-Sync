export type DosageForm =
  | 'Tablet'
  | 'Capsule'
  | 'Syrup'
  | 'Injection'
  | 'Ointment'
  | 'Drops'
  | 'Inhaler'
  | 'Suspension'
  | 'Powder'
  | 'Other';

export type StockStatus = 'Available' | 'Low Stock' | 'Out of Stock';

export type ExpiryStatus = 'Valid' | 'Near Expiry' | 'Expired';

export type MovementType =
  | 'Purchase'
  | 'Dispensing'
  | 'Stock Adjustment'
  | 'Return'
  | 'Expired Stock'
  | 'Damaged Stock';

export interface Supplier {
  id: string;
  name: string;
  contactPerson?: string;
  email?: string;
  phone: string;
  address?: string;
  gstin?: string;
  lastPurchaseDate?: string;
  lastPurchasePrice?: number;
  createdAt?: string;
}

export interface MedicineBatch {
  id: string;
  medicineId: string;
  batchNumber: string;
  manufacturingDate: string;
  expiryDate: string;
  purchasePrice: number;
  sellingPrice: number;
  initialQuantity: number;
  availableQuantity: number;
  supplierId?: string;
  supplierName?: string;
  createdAt?: string;
}

export interface PurchaseRecord {
  id: string;
  medicineId: string;
  medicineName?: string;
  supplierId: string;
  supplierName: string;
  batchNumber: string;
  purchaseDate: string;
  quantityPurchased: number;
  purchasePrice: number;
  totalPurchaseAmount: number;
  invoiceNumber: string;
  expiryDate?: string;
  createdAt?: string;
}

export interface StockMovement {
  id: string;
  medicineId: string;
  medicineName?: string;
  batchId?: string;
  batchNumber?: string;
  movementType: MovementType;
  quantity: number;
  referenceNumber: string;
  responsibleUser: string;
  date: string;
  notes?: string;
  createdAt?: string;
}

export interface MedicineMaster {
  id: string;
  sku: string;
  brandName: string;
  genericName: string;
  manufacturer: string;
  category: string;
  dosageForm: DosageForm;
  strength: string;
  unit: string;
  barcode?: string;
  minimumStockLevel: number;
  batches: MedicineBatch[];
  totalStock: number;
  stockStatus: StockStatus;
  expiryStatus: ExpiryStatus;
  supplier?: Supplier;
  lastPurchaseDate?: string;
  lastPurchasePrice?: number;
  sellingPrice?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface CsvValidationError {
  row: number;
  field: string;
  value: string;
  reason: string;
}

export interface CsvParsedRow {
  rowNumber: number;
  sku: string;
  brandName: string;
  genericName: string;
  manufacturer: string;
  category: string;
  dosageForm: DosageForm;
  strength: string;
  unit: string;
  barcode?: string;
  batchNumber: string;
  mfgDate: string;
  expiryDate: string;
  purchasePrice: number;
  sellingPrice: number;
  quantity: number;
  minStockLevel: number;
  supplierName?: string;
  supplierPhone?: string;
  invoiceNumber?: string;
  errors: CsvValidationError[];
  isValid: boolean;
  isDuplicate: boolean;
  isExisting: boolean;
}

export interface CsvImportSummary {
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  newMedicinesCount: number;
  updatedMedicinesCount: number;
  successfullyImported: number;
  skippedRows: number;
  failedRows: number;
  errors: CsvValidationError[];
}

export type POStatus =
  | 'draft'
  | 'ordered'
  | 'partially_received'
  | 'received'
  | 'cancelled';

export type PurchasePaymentMode = 'credit' | 'cash' | 'upi' | 'bank' | 'card';
export type PurchasePaymentStatus = 'pending' | 'partial' | 'paid';
export type PurchaseReturnReason = 'expired' | 'near_expiry' | 'damaged' | 'excess' | 'other';

export interface PurchaseOrderItem {
  id: string;
  purchaseOrderId: string;
  clinicId: string;
  locationId: string;
  medicineId?: string;
  medicineName: string;
  unitPack: string;
  orderedQty: number;
  freeQty: number;
  receivedQty: number;
  receivedFreeQty: number;
  ptr: number;
  discountPct: number;
  gstPct: number;
  lineTotal: number;
  createdAt?: string;
}

export interface PurchaseOrder {
  id: string;
  clinicId: string;
  locationId: string;
  poNumber: string;
  supplierId?: string;
  supplierName: string;
  supplierGstin?: string;
  supplierPhone?: string;
  poDate: string;
  expectedDeliveryDate?: string;
  status: POStatus;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
  updatedAt?: string;
  items: PurchaseOrderItem[];
}

export interface CreatePurchaseOrderItemInput {
  medicineId?: string;
  medicineName: string;
  unitPack: string;
  orderedQty: number;
  freeQty: number;
  ptr: number;
  discountPct: number;
  gstPct: number;
}

export interface CreatePurchaseOrderPayload {
  clinicId: string;
  locationId: string;
  supplierId?: string;
  supplierName: string;
  supplierGstin?: string;
  supplierPhone?: string;
  poDate: string;
  expectedDeliveryDate?: string;
  status: 'draft' | 'ordered';
  notes?: string;
  createdBy?: string;
  items: CreatePurchaseOrderItemInput[];
}

export interface PurchaseGRNItem {
  id: string;
  grnId: string;
  purchaseOrderItemId?: string;
  medicineId?: string;
  medicineName: string;
  batchNumber: string;
  expiryDate: string;
  receivedQty: number;
  freeQty: number;
  ptr: number;
  discountPct: number;
  gstPct: number;
  mrp: number;
  sellingPrice: number;
  lineTotal: number;
  batchId?: string;
}

export interface PurchaseGRN {
  id: string;
  clinicId: string;
  locationId: string;
  purchaseOrderId?: string;
  grnNumber: string;
  supplierId?: string;
  supplierName: string;
  supplierInvoiceNo?: string;
  supplierInvoiceDate?: string;
  receivedDate: string;
  paymentMode: PurchasePaymentMode;
  paymentStatus: PurchasePaymentStatus;
  paymentDueDate?: string;
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  totalAmount: number;
  notes?: string;
  receivedBy?: string;
  createdAt?: string;
  items?: PurchaseGRNItem[];
}

export interface ReceiveGRNItemInput {
  purchase_order_item_id?: string;
  medicine_id?: string;
  medicine_name: string;
  batch_number: string;
  expiry_date: string;
  received_qty: number;
  free_qty: number;
  ptr: number;
  discount_pct: number;
  gst_pct: number;
  mrp: number;
  selling_price: number;
}

export interface ReceiveGRNPayload {
  clinicId: string;
  locationId: string;
  purchaseOrderId: string;
  supplierInvoiceNo: string;
  supplierInvoiceDate: string;
  paymentMode: PurchasePaymentMode;
  paymentStatus: PurchasePaymentStatus;
  paymentDueDate?: string;
  notes?: string;
  receivedBy?: string;
  allowExcess?: boolean;
  items: ReceiveGRNItemInput[];
}

export interface PurchaseReturn {
  id: string;
  clinicId: string;
  locationId: string;
  returnNumber: string;
  supplierId?: string;
  supplierName: string;
  grnId?: string;
  medicineId?: string;
  medicineName: string;
  batchId?: string;
  batchNumber: string;
  returnQty: number;
  returnReason: PurchaseReturnReason;
  creditAmount: number;
  notes?: string;
  createdBy?: string;
  createdAt?: string;
}

export interface CreatePurchaseReturnPayload {
  clinicId: string;
  locationId: string;
  batchId: string;
  returnQty: number;
  supplierId?: string;
  supplierName: string;
  grnId?: string;
  returnReason: PurchaseReturnReason;
  creditAmount: number;
  notes?: string;
  createdBy?: string;
}

