import api from './client';
import type { ApiResponse } from '@/types';

export type PaymentMode = 'CHEQUE' | 'CASH' | 'EBANKING' | 'BANK_DRAFT' | 'OTHER' | '';
export type SupplyMode = 'PICKUP' | 'FACTORY' | 'DELIVERED' | '';

export interface POLineItem {
  id?: number;
  productId: number;
  orderedQuantity: number;
  unitPrice: number;
  product?: { id: number; code: string; name: string; mrp?: number; costing?: number; selling?: number };
}

export interface LanwaPOFormData {
  warehouseId?: number;
  supplierId?: number | null;
  orderDate?: string;
  distributorName?: string;
  distributorCode?: string;
  shipToCode?: string;
  salesOrderRef?: string;
  paymentMode?: PaymentMode;
  paymentChequeNo?: string;
  paymentBank?: string;
  paymentBranch?: string;
  supplyMode?: SupplyMode;
  supplyWarehouse?: string;
  qtyOpc?: number;
  qtyPcc?: number;
  qtyPsc?: number;
  driverName?: string;
  driverLicenceNo?: string;
  vehiclePlateNumber?: string;
  truckNo?: string;
  gateTokenNo?: string;
  gateDateTime?: string;
}

export interface PurchaseOrderItem extends LanwaPOFormData {
  id: number;
  orderNumber: string;
  status: 'Pending' | 'Completed';
  isGrnCreated?: boolean;
  warehouse?: { id: number; code: string; name: string };
  supplier?: { id: number; name: string };
  lineItems?: POLineItem[];
  createdAt?: string;
  updatedAt?: string;
}

export interface POListResult {
  items: PurchaseOrderItem[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}

export interface POSummary {
  pendingPOs: number;
  completedPOs: number;
}

export const purchaseOrdersApi = {
  list: (params?: { page?: number; limit?: number; status?: string }) =>
    api.get<ApiResponse<POListResult>>('/purchase-orders', { params }).then((r) => r.data?.data),

  getById: (id: number | string) =>
    api.get<ApiResponse<PurchaseOrderItem>>(`/purchase-orders/${id}`).then((r) => r.data?.data),

  summary: () =>
    api.get<ApiResponse<POSummary>>('/purchase-orders/summary').then((r) => r.data?.data),

  create: (data: LanwaPOFormData) =>
    api.post<ApiResponse<PurchaseOrderItem>>('/purchase-orders', data).then((r) => r.data?.data),

  update: (id: number | string, data: LanwaPOFormData) =>
    api.put<ApiResponse<PurchaseOrderItem>>(`/purchase-orders/${id}`, data).then((r) => r.data?.data),

  complete: (id: number | string) =>
    api.post<ApiResponse<PurchaseOrderItem>>(`/purchase-orders/${id}/complete`).then((r) => r.data?.data),

  updateLines: (id: number | string, lineItems: { productId: number; orderedQuantity: number }[]) =>
    api.put<ApiResponse<PurchaseOrderItem>>(`/purchase-orders/${id}/lines`, { lineItems }).then((r) => r.data?.data),

  delete: (id: number | string) =>
    api.delete<ApiResponse<{ id: number }>>(`/purchase-orders/${id}`).then((r) => r.data?.data),

  revoke: (id: number | string) =>
    api.post<ApiResponse<{ id: number }>>(`/purchase-orders/${id}/revoke`).then((r) => r.data?.data),

  print: async (id: number | string) => {
    const resp = await api.get(`/purchase-orders/${id}/print`, { responseType: 'blob' });
    const blob = resp.data instanceof Blob ? resp.data : new Blob([resp.data], { type: 'text/html' });
    const url = window.URL.createObjectURL(blob);
    window.open(url, '_blank');
    setTimeout(() => window.URL.revokeObjectURL(url), 60000);
  },

  convertToGRN: (id: number | string) =>
    api.post<ApiResponse<{ id: number }>>(`/purchase-orders/${id}/convert-to-grn`).then((r) => r.data?.data),
};

export function defaultLanwaPOForm(): LanwaPOFormData {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return {
    orderDate: now.toISOString().slice(0, 10),
    distributorName: 'SMART DISTRIBUTORS',
    distributorCode: 'DSO-236',
    paymentMode: '',
    supplyMode: 'FACTORY',
    qtyOpc: 0,
    qtyPcc: 0,
    qtyPsc: 0,
    gateDateTime: `${now.toISOString().slice(0, 10)}T${pad(now.getHours())}:${pad(now.getMinutes())}`,
  };
}

export function poToForm(po: PurchaseOrderItem): LanwaPOFormData {
  return {
    warehouseId: po.warehouseId,
    supplierId: po.supplierId,
    orderDate: po.orderDate,
    distributorName: po.distributorName,
    distributorCode: po.distributorCode,
    shipToCode: po.shipToCode,
    salesOrderRef: po.salesOrderRef,
    paymentMode: (po.paymentMode as PaymentMode) || '',
    paymentChequeNo: po.paymentChequeNo,
    paymentBank: po.paymentBank,
    paymentBranch: po.paymentBranch,
    supplyMode: (po.supplyMode as SupplyMode) || '',
    supplyWarehouse: po.supplyWarehouse,
    qtyOpc: Number(po.qtyOpc) || 0,
    qtyPcc: Number(po.qtyPcc) || 0,
    qtyPsc: Number(po.qtyPsc) || 0,
    driverName: po.driverName,
    driverLicenceNo: po.driverLicenceNo,
    vehiclePlateNumber: po.vehiclePlateNumber,
    truckNo: po.truckNo,
    gateTokenNo: po.gateTokenNo,
    gateDateTime: po.gateDateTime,
  };
}
