import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';

interface Payment {
  id: string; status: string; method: string;
  amount: number; invoice_id: string; billing_month: string | null;
  unit_name: string; tenant_name: string;
  transfer_slip_url: string | null;
  created_at: string;
}

export function PaymentsPage() {
  const [payments, setPayments] = useState<Payment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('pending_verification');
  const [showCash, setShowCash] = useState(false);
  const [cashInvoiceId, setCashInvoiceId] = useState('');
  const [cashNote, setCashNote] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  async function load() {
    setLoading(true);
    api<Payment[]>(`/payments?status=${filter}`).then(setPayments).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [filter]);

  async function approve(id: string) {
    if (!confirm('Approve this payment?')) return;
    setActionLoading(true);
    try { await api(`/payments/${id}/approve`, { method: 'POST' }); await load(); }
    catch (e: unknown) { alert((e as Error).message); }
    finally { setActionLoading(false); }
  }

  async function reject(id: string) {
    const reason = prompt('Rejection reason (optional):') ?? '';
    setActionLoading(true);
    try { await api(`/payments/${id}/reject`, { method: 'POST', body: JSON.stringify({ reason }) }); await load(); }
    catch (e: unknown) { alert((e as Error).message); }
    finally { setActionLoading(false); }
  }

  async function submitCash(e: FormEvent) {
    e.preventDefault();
    setActionLoading(true);
    try {
      await api('/payments/cash', { method: 'POST', body: JSON.stringify({ invoice_id: cashInvoiceId, note: cashNote }) });
      setShowCash(false); setCashInvoiceId(''); setCashNote('');
      alert('Cash payment recorded successfully.');
    } catch (e: unknown) { alert((e as Error).message); }
    finally { setActionLoading(false); }
  }

  return (
    <div className="pb-12">
      <PageHeader
        title="Payments"
        action={
          <button onClick={() => setShowCash(true)} className="btn-secondary">Record Cash Payment</button>
        }
      />

      <div className="px-8">
        <div className="flex gap-2 mb-4">
          {['pending_verification', 'paid', 'rejected'].map((s) => (
            <button key={s} onClick={() => setFilter(s)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                filter === s ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300'
              }`}>
              {s.replace(/_/g, ' ')}
            </button>
          ))}
        </div>

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Unit / Tenant</th>
                  <th className="table-th">Period</th>
                  <th className="table-th">Amount</th>
                  <th className="table-th">Method</th>
                  <th className="table-th">Status</th>
                  <th className="table-th">Slip</th>
                  <th className="table-th">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {payments.length === 0 && (
                  <tr><td colSpan={7} className="table-td text-center text-gray-400 py-8">No payments.</td></tr>
                )}
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="table-td">
                      <p className="font-medium">{p.unit_name}</p>
                      <p className="text-xs text-gray-400">{p.tenant_name}</p>
                    </td>
                    <td className="table-td text-gray-500">
                      {p.billing_month ? new Date(p.billing_month).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="table-td font-medium">฿{parseFloat(String(p.amount)).toLocaleString()}</td>
                    <td className="table-td capitalize">{p.method.replace('_', ' ')}</td>
                    <td className="table-td"><Badge label={p.status.replace(/_/g, ' ')} color={statusColor(p.status)} /></td>
                    <td className="table-td">
                      {p.transfer_slip_url && (
                        <a href={p.transfer_slip_url} target="_blank" rel="noreferrer" className="text-indigo-600 underline text-xs">View</a>
                      )}
                    </td>
                    <td className="table-td">
                      {p.status === 'pending_verification' && (
                        <div className="flex gap-2">
                          <button onClick={() => approve(p.id)} disabled={actionLoading} className="text-xs text-green-600 hover:underline font-medium">Approve</button>
                          <button onClick={() => reject(p.id)} disabled={actionLoading} className="text-xs text-red-500 hover:underline">Reject</button>
                        </div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCash && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-semibold">Record Cash Payment</h2>
              <button onClick={() => setShowCash(false)} className="text-gray-400 hover:text-gray-600 text-xl">×</button>
            </div>
            <form onSubmit={submitCash} className="space-y-4">
              <div>
                <label className="label">Invoice ID</label>
                <input className="input" placeholder="Paste invoice UUID" value={cashInvoiceId} onChange={(e) => setCashInvoiceId(e.target.value)} required />
                <p className="text-xs text-gray-400 mt-1">Find the invoice ID on the Invoices page.</p>
              </div>
              <div>
                <label className="label">Note (optional)</label>
                <input className="input" placeholder="e.g. Paid in person 24 May" value={cashNote} onChange={(e) => setCashNote(e.target.value)} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCash(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={actionLoading} className="btn-primary">Record</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
