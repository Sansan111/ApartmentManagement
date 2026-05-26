import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface LineItem { id: string; type: string; description: string; amount: number; }
interface Invoice {
  id: string; type: string; status: string; billing_month: string | null;
  rent_amount: number; water_amount: number; electricity_amount: number;
  deposit_amount: number; total_amount: number;
  water_reading_prev: number | null; water_reading_curr: number | null;
  electricity_reading_prev: number | null; electricity_reading_curr: number | null;
  unit_name: string; tenant_name: string;
  line_items: LineItem[];
  payment: { id: string; method: string; status: string; transfer_slip_url: string | null } | null;
  receipt: { id: string; pdf_path: string } | null;
  void_reason: string | null;
}

export function InvoiceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [invoice, setInvoice] = useState<Invoice | null>(null);
  const [adhocDesc, setAdhocDesc] = useState('');
  const [adhocAmount, setAdhocAmount] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    api<Invoice>(`/invoices/${id}`).then(setInvoice);
  }

  useEffect(() => { load(); }, [id]);

  async function publish() {
    if (!confirm('Publish this invoice? It will become visible to the tenant and cannot be edited.')) return;
    setActionLoading(true);
    try { await api(`/invoices/${id}/publish`, { method: 'POST' }); await load(); }
    catch (e: unknown) { setError((e as Error).message); }
    finally { setActionLoading(false); }
  }

  async function voidInvoice() {
    const reason = prompt('Reason for voiding:');
    if (!reason) return;
    setActionLoading(true);
    try { await api(`/invoices/${id}/void`, { method: 'POST', body: JSON.stringify({ reason }) }); await load(); }
    catch (e: unknown) { setError((e as Error).message); }
    finally { setActionLoading(false); }
  }

  async function addAdhoc(e: FormEvent) {
    e.preventDefault();
    setActionLoading(true);
    try {
      await api(`/invoices/${id}/adhoc-charge`, {
        method: 'POST',
        body: JSON.stringify({ description: adhocDesc, amount: parseFloat(adhocAmount) }),
      });
      setAdhocDesc(''); setAdhocAmount('');
      await load();
    } catch (e: unknown) { setError((e as Error).message); }
    finally { setActionLoading(false); }
  }

  if (!invoice) return <div className="p-8 text-gray-400">Loading…</div>;

  const isDraft = invoice.status === 'draft';
  const isAdmin = user?.role !== 'tenant';

  return (
    <div className="pb-12">
      <PageHeader
        title={`Invoice — ${invoice.unit_name}`}
        subtitle={invoice.billing_month ? new Date(invoice.billing_month).toLocaleDateString('en-GB', { month: 'long', year: 'numeric' }) : 'Move-in'}
        action={isAdmin && isDraft ? (
          <div className="flex gap-2">
            <button onClick={publish} disabled={actionLoading} className="btn-primary">Publish</button>
            <button onClick={voidInvoice} disabled={actionLoading} className="btn-danger">Void</button>
          </div>
        ) : isAdmin && invoice.status === 'published' ? (
          <button onClick={voidInvoice} disabled={actionLoading} className="btn-danger">Void</button>
        ) : undefined}
      />

      <div className="px-8 max-w-2xl space-y-5">
        {error && <div className="bg-red-50 text-red-700 rounded-md px-4 py-3 text-sm">{error}</div>}

        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex justify-between mb-4">
            <div>
              <p className="text-sm text-gray-500">Tenant: {invoice.tenant_name}</p>
            </div>
            <Badge label={invoice.status} color={statusColor(invoice.status)} />
          </div>

          <table className="w-full text-sm">
            <tbody className="divide-y divide-gray-100">
              <tr><td className="py-2 text-gray-600">Rent</td><td className="py-2 text-right">฿{parseFloat(String(invoice.rent_amount)).toLocaleString()}</td></tr>
              {parseFloat(String(invoice.deposit_amount)) > 0 && (
                <tr><td className="py-2 text-gray-600">Deposit</td><td className="py-2 text-right">฿{parseFloat(String(invoice.deposit_amount)).toLocaleString()}</td></tr>
              )}
              <tr>
                <td className="py-2 text-gray-600">
                  Water{invoice.water_reading_prev != null && ` (${invoice.water_reading_prev} → ${invoice.water_reading_curr})`}
                </td>
                <td className="py-2 text-right">฿{parseFloat(String(invoice.water_amount)).toLocaleString()}</td>
              </tr>
              <tr>
                <td className="py-2 text-gray-600">
                  Electricity{invoice.electricity_reading_prev != null && ` (${invoice.electricity_reading_prev} → ${invoice.electricity_reading_curr})`}
                </td>
                <td className="py-2 text-right">฿{parseFloat(String(invoice.electricity_amount)).toLocaleString()}</td>
              </tr>
              {invoice.line_items.map((item) => (
                <tr key={item.id}>
                  <td className="py-2 text-gray-600">{item.description} <span className="text-xs text-gray-400">({item.type.replace('_', ' ')})</span></td>
                  <td className="py-2 text-right">฿{parseFloat(String(item.amount)).toLocaleString()}</td>
                </tr>
              ))}
              <tr className="border-t-2 border-gray-900">
                <td className="py-3 font-bold">Total</td>
                <td className="py-3 text-right font-bold">฿{parseFloat(String(invoice.total_amount)).toLocaleString()}</td>
              </tr>
            </tbody>
          </table>
        </div>

        {/* Add ad-hoc charge (draft only) */}
        {isDraft && isAdmin && (
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">Add Ad-hoc Charge</h3>
            <form onSubmit={addAdhoc} className="flex gap-3">
              <input className="input flex-1" placeholder="Description" value={adhocDesc} onChange={(e) => setAdhocDesc(e.target.value)} required />
              <input className="input w-28" type="number" placeholder="Amount" value={adhocAmount} onChange={(e) => setAdhocAmount(e.target.value)} required />
              <button type="submit" disabled={actionLoading} className="btn-primary whitespace-nowrap">Add</button>
            </form>
          </div>
        )}

        {/* Payment & receipt */}
        {invoice.payment && (
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-2">Payment</h3>
            <div className="text-sm space-y-1">
              <p>Method: <span className="capitalize">{invoice.payment.method.replace('_', ' ')}</span></p>
              <p>Status: <Badge label={invoice.payment.status} color={statusColor(invoice.payment.status)} /></p>
              {invoice.payment.transfer_slip_url && (
                <a href={invoice.payment.transfer_slip_url} target="_blank" rel="noreferrer" className="text-indigo-600 underline text-xs">View Transfer Slip</a>
              )}
            </div>
          </div>
        )}

        {invoice.receipt && (
          <div className="bg-green-50 border border-green-200 rounded-lg p-4">
            <p className="text-sm font-medium text-green-800">Receipt issued</p>
            <a href={invoice.receipt.pdf_path} target="_blank" rel="noreferrer" className="text-xs text-green-700 underline">Download PDF</a>
          </div>
        )}

        {invoice.void_reason && (
          <div className="bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-sm font-medium text-red-800">Voided</p>
            <p className="text-xs text-red-600">{invoice.void_reason}</p>
          </div>
        )}
      </div>
    </div>
  );
}
