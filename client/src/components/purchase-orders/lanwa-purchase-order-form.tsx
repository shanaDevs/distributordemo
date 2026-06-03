'use client';

import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { BankSelect } from '@/components/ui/bank-select';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { COMPANY } from '@/lib/company';
import type { LanwaPOFormData, PaymentMode, SupplyMode } from '@/lib/api/purchaseOrders';

const PAYMENT_MODES: { value: PaymentMode; label: string }[] = [
  { value: 'CHEQUE', label: 'Cheque' },
  { value: 'CASH', label: 'Cash' },
  { value: 'EBANKING', label: 'E-Banking' },
  { value: 'BANK_DRAFT', label: 'Bank Draft' },
  { value: 'OTHER', label: 'Other' },
];

const SUPPLY_MODES: { value: SupplyMode; label: string }[] = [
  { value: 'PICKUP', label: 'Pick up' },
  { value: 'FACTORY', label: 'Factory (Hambantota)' },
  { value: 'DELIVERED', label: 'Delivered' },
];

export function LanwaPurchaseOrderForm({
  form,
  onChange,
  readOnly = false,
  warehouses = [],
}: {
  form: LanwaPOFormData;
  onChange: (patch: Partial<LanwaPOFormData>) => void;
  readOnly?: boolean;
  warehouses?: { id: number; name: string }[];
}) {
  const disabled = readOnly;

  return (
    <div className="space-y-6">
      <div className="rounded-xl border border-border/60 bg-muted/20 p-4">
        <div className="flex flex-wrap gap-6 items-start justify-between">
          <div>
            <p className="text-lg font-black text-red-600 tracking-wide">{COMPANY.tagline}</p>
            <p className="text-[10px] text-muted-foreground">{COMPANY.lanwaWebsite}</p>
            <p className="text-[10px] text-muted-foreground mt-2">{COMPANY.lanwaSalesAddress}</p>
            <p className="text-[10px] text-muted-foreground">{COMPANY.lanwaFactoryAddress}</p>
          </div>
          <div className="rounded-lg border border-border min-w-[200px] text-xs">
            <p className="font-bold bg-muted/50 px-2 py-1 border-b border-border">For gate Security use</p>
            <div className="grid grid-cols-[90px_1fr] border-b border-border/50">
              <span className="px-2 py-1.5 font-semibold border-r border-border/50">Truck No</span>
              <Input
                value={form.truckNo ?? ''}
                onChange={(e) => onChange({ truckNo: e.target.value })}
                disabled={disabled}
                className="h-8 border-0 rounded-none text-xs"
              />
            </div>
            <div className="grid grid-cols-[90px_1fr] border-b border-border/50">
              <span className="px-2 py-1.5 font-semibold border-r border-border/50">Date &amp; Time</span>
              <Input
                type="datetime-local"
                value={form.gateDateTime?.slice(0, 16) ?? ''}
                onChange={(e) => onChange({ gateDateTime: e.target.value })}
                disabled={disabled}
                className="h-8 border-0 rounded-none text-xs"
              />
            </div>
            <div className="grid grid-cols-[90px_1fr] border-b border-border/50">
              <span className="px-2 py-1.5 font-semibold border-r border-border/50">Token No</span>
              <Input
                value={form.gateTokenNo ?? ''}
                onChange={(e) => onChange({ gateTokenNo: e.target.value })}
                disabled={disabled}
                className="h-8 border-0 rounded-none text-xs"
              />
            </div>
          </div>
        </div>
        <h2 className="text-center text-xl font-black underline mt-6 mb-4">Cement Purchase Order</h2>
        <div className="flex justify-end items-center gap-2 mb-4">
          <Label className="text-sm font-bold">Date</Label>
          <Input
            type="date"
            value={form.orderDate ?? ''}
            onChange={(e) => onChange({ orderDate: e.target.value })}
            disabled={disabled}
            className="w-40 h-9"
          />
        </div>
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label>Distributor Name</Label>
          <Input
            value={form.distributorName ?? ''}
            onChange={(e) => onChange({ distributorName: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Distributor Code</Label>
          <Input
            value={form.distributorCode ?? ''}
            onChange={(e) => onChange({ distributorCode: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Ship to code</Label>
          <Input
            value={form.shipToCode ?? ''}
            onChange={(e) => onChange({ shipToCode: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Sales order Number</Label>
          <Input
            value={form.salesOrderRef ?? ''}
            onChange={(e) => onChange({ salesOrderRef: e.target.value })}
            disabled={disabled}
            placeholder="e.g. 2026 - May - 19"
          />
        </div>
        {warehouses.length > 0 && (
          <div className="space-y-1.5 sm:col-span-2">
            <Label>Receiving warehouse (system)</Label>
            <Select
              value={form.warehouseId ? String(form.warehouseId) : ''}
              onValueChange={(v) => onChange({ warehouseId: parseInt(v, 10) })}
              disabled={disabled}
            >
              <SelectTrigger>
                <SelectValue placeholder="Select warehouse" />
              </SelectTrigger>
              <SelectContent>
                {warehouses.map((w) => (
                  <SelectItem key={w.id} value={String(w.id)}>
                    {w.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <p className="text-xs font-black uppercase tracking-wider">Payment mode / Bank Payment Reference</p>
        <div className="flex flex-wrap gap-2">
          {PAYMENT_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ paymentMode: m.value })}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                form.paymentMode === m.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/30 border-border hover:bg-muted/50'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="space-y-1.5">
            <Label>Cheque No.</Label>
            <Input
              value={form.paymentChequeNo ?? ''}
              onChange={(e) => onChange({ paymentChequeNo: e.target.value })}
              disabled={disabled}
            />
          </div>
          <div className="space-y-1.5">
            <Label>Bank</Label>
            <BankSelect
              value={form.paymentBank ?? ''}
              onValueChange={(paymentBank) => onChange({ paymentBank })}
              disabled={disabled}
              placeholder="Search bank..."
              includeOnlinePlatforms
            />
          </div>
          <div className="space-y-1.5">
            <Label>Branch</Label>
            <Input
              value={form.paymentBranch ?? ''}
              onChange={(e) => onChange({ paymentBranch: e.target.value })}
              disabled={disabled}
            />
          </div>
        </div>
      </div>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <p className="text-xs font-black uppercase tracking-wider">Supply mode</p>
        <div className="flex flex-wrap gap-2">
          {SUPPLY_MODES.map((m) => (
            <button
              key={m.value}
              type="button"
              disabled={disabled}
              onClick={() => onChange({ supplyMode: m.value })}
              className={cn(
                'px-3 py-1.5 rounded-lg text-xs font-bold border transition-colors',
                form.supplyMode === m.value
                  ? 'bg-primary text-primary-foreground border-primary'
                  : 'bg-muted/30 border-border hover:bg-muted/50'
              )}
            >
              {m.label}
            </button>
          ))}
        </div>
        <div className="space-y-1.5">
          <Label>Warehouse (on form)</Label>
          <Input
            value={form.supplyWarehouse ?? ''}
            onChange={(e) => onChange({ supplyWarehouse: e.target.value })}
            disabled={disabled}
            placeholder="Delivery warehouse name"
          />
        </div>
      </div>

      <div className="rounded-xl border border-border overflow-hidden">
        <table className="w-full text-sm">
          <thead>
            <tr className="bg-muted/50">
              <th className="border border-border px-4 py-2 text-left font-bold">Product</th>
              <th className="border border-border px-4 py-2 text-center font-bold w-28">OPC</th>
              <th className="border border-border px-4 py-2 text-center font-bold w-28">PCC</th>
              <th className="border border-border px-4 py-2 text-center font-bold w-28">PSC</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td className="border border-border px-4 py-2 font-bold">Bags</td>
              <td className="border border-border p-1">
                <Input
                  type="number"
                  min={0}
                  value={form.qtyOpc || ''}
                  onChange={(e) => onChange({ qtyOpc: Number(e.target.value) || 0 })}
                  disabled={disabled}
                  className="text-center h-9 border-0"
                />
              </td>
              <td className="border border-border p-1">
                <Input
                  type="number"
                  min={0}
                  value={form.qtyPcc || ''}
                  onChange={(e) => onChange({ qtyPcc: Number(e.target.value) || 0 })}
                  disabled={disabled}
                  className="text-center h-9 border-0"
                />
              </td>
              <td className="border border-border p-1">
                <Input
                  type="number"
                  min={0}
                  value={form.qtyPsc || ''}
                  onChange={(e) => onChange({ qtyPsc: Number(e.target.value) || 0 })}
                  disabled={disabled}
                  className="text-center h-9 border-0"
                />
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label>Driver&apos;s Name</Label>
          <Input
            value={form.driverName ?? ''}
            onChange={(e) => onChange({ driverName: e.target.value })}
            disabled={disabled}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Driver&apos;s Licence Number</Label>
          <Input
            value={form.driverLicenceNo ?? ''}
            onChange={(e) => onChange({ driverLicenceNo: e.target.value })}
            disabled={disabled}
            placeholder="Licence no."
          />
        </div>
        <div className="space-y-1.5">
          <Label>Vehicle Plate Number</Label>
          <Input
            value={form.vehiclePlateNumber ?? ''}
            onChange={(e) => onChange({ vehiclePlateNumber: e.target.value })}
            disabled={disabled}
            placeholder="e.g. WP CAB-1234"
          />
        </div>
      </div>
    </div>
  );
}
