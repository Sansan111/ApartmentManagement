import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface Invoice {
  id: string; type: string; status: string; billing_month: string | null;
  total_amount: number; unit_name: string; tenant_name: string; created_at: string;
}

const STATUS_TABS = ['all', 'draft', 'published', 'paid', 'void'];

export function InvoicesPage() {
  const { user } = useAuth();
  const [invoices, setInvoices] = useState<Invoice[]>([]);
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const statusFilter = params.get('status') ?? '';
  const [generating, setGenerating] = useState(false);

  async function load() {
    setLoading(true);
    const url = statusFilter ? `/invoices?status=${statusFilter}` : '/invoices';
    api<Invoice[]>(url).then(setInvoices).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [statusFilter]);

  async function triggerGenerate() {
    if (!confirm('Generate draft invoices for all active contracts this month?')) return;
    setGenerating(true);
    try {
      const r = await api<{ message: string }>('/invoices/generate', { method: 'POST' });
      alert(r.message);
      await load();
    } catch (e: unknown) { alert((e as Error).message); }
    finally { setGenerating(false); }
  }

  return (
    <div className="pb-12">
      <PageHeader
        title="Invoices"
        action={user?.role === 'owner' ? (
          <button onClick={triggerGenerate} disabled={generating} className="btn-secondary">
            {generating ? 'Generating…' : 'Generate Drafts'}
          </button>
        ) : undefined}
      />

      <div className="px-8">
        <div className="flex gap-2 mb-4">
          {STATUS_TABS.map((s) => (
            <Link key={s} to={s === 'all' ? '/invoices' : `/invoices?status=${s}`}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                (s === 'all' ? !statusFilter : statusFilter === s)
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
              }`}>
              {s.charAt(0).toUpperCase() + s.slice(1)}
            </Link>
          ))}
        </div>

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Unit</th>
                  <th className="table-th">Tenant</th>
                  <th className="table-th">Period</th>
                  <th className="table-th">Type</th>
                  <th className="table-th">Total (THB)</th>
                  <th className="table-th">Status</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoices.length === 0 && (
                  <tr><td colSpan={7} className="table-td text-center text-gray-400 py-8">No invoices found.</td></tr>
                )}
                {invoices.map((inv) => (
                  <tr key={inv.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">{inv.unit_name}</td>
                    <td className="table-td">{inv.tenant_name}</td>
                    <td className="table-td text-gray-500">
                      {inv.billing_month ? new Date(inv.billing_month).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—'}
                    </td>
                    <td className="table-td capitalize">{inv.type.replace('_', '-')}</td>
                    <td className="table-td">฿{parseFloat(String(inv.total_amount)).toLocaleString()}</td>
                    <td className="table-td"><Badge label={inv.status} color={statusColor(inv.status)} /></td>
                    <td className="table-td text-right">
                      <Link to={`/invoices/${inv.id}`} className="text-xs text-indigo-600 hover:underline">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
