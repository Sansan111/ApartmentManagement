import { useEffect, useState } from 'react';
import { useParams, Link, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface Contract {
  id: string; status: string; start_date: string; end_date: string;
  rent_amount: number; deposit_amount: number; unit_name: string;
  tenant_name: string; tenant_email: string;
  recurring_fees: { id: string; name: string; amount: number }[];
  invoices: { id: string; type: string; status: string; billing_month: string | null; total_amount: number }[];
}

export function ContractDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [contract, setContract] = useState<Contract | null>(null);

  useEffect(() => {
    api<Contract>(`/contracts/${id}`).then(setContract);
  }, [id]);

  if (!contract) return <div className="p-8 text-gray-400">Loading…</div>;

  const isActive = ['active', 'expired_month_to_month'].includes(contract.status);

  return (
    <div className="pb-12">
      <PageHeader
        title={`Contract — ${contract.unit_name}`}
        subtitle={`Tenant: ${contract.tenant_name}`}
        action={user?.role === 'owner' && isActive ? (
          <div className="flex gap-2">
            <button onClick={() => navigate(`/contracts/${id}/renew`)} className="btn-secondary">Renew</button>
            <button onClick={() => navigate(`/settlements/${id}`)} className="btn-danger">Move-out</button>
          </div>
        ) : undefined}
      />

      <div className="px-8 max-w-3xl space-y-6">
        {/* Summary */}
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-gray-500">Status</dt><dd className="mt-1"><Badge label={contract.status.replace(/_/g, ' ')} color={statusColor(contract.status)} /></dd></div>
            <div><dt className="text-gray-500">Unit</dt><dd className="mt-1 font-medium">{contract.unit_name}</dd></div>
            <div><dt className="text-gray-500">Start Date</dt><dd className="mt-1">{new Date(contract.start_date).toLocaleDateString('en-GB')}</dd></div>
            <div><dt className="text-gray-500">End Date</dt><dd className="mt-1">{new Date(contract.end_date).toLocaleDateString('en-GB')}</dd></div>
            <div><dt className="text-gray-500">Monthly Rent</dt><dd className="mt-1 font-medium">฿{parseFloat(String(contract.rent_amount)).toLocaleString()}</dd></div>
            <div><dt className="text-gray-500">Deposit</dt><dd className="mt-1">฿{parseFloat(String(contract.deposit_amount)).toLocaleString()}</dd></div>
            <div><dt className="text-gray-500">Tenant Email</dt><dd className="mt-1">{contract.tenant_email}</dd></div>
          </dl>
        </div>

        {/* Recurring fees */}
        {contract.recurring_fees.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">Recurring Fees</h3>
            <table className="w-full text-sm">
              <tbody className="divide-y divide-gray-100">
                {contract.recurring_fees.map((f) => (
                  <tr key={f.id}>
                    <td className="py-2 text-gray-700">{f.name}</td>
                    <td className="py-2 text-right font-medium">฿{parseFloat(String(f.amount)).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Invoices */}
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex justify-between items-center mb-3">
            <h3 className="font-semibold text-gray-900">Invoices</h3>
            <Link to={`/invoices?contract_id=${id}`} className="text-xs text-indigo-600 hover:underline">View all</Link>
          </div>
          {contract.invoices.length === 0 ? (
            <p className="text-sm text-gray-400">No invoices yet.</p>
          ) : (
            <table className="w-full text-sm">
              <thead><tr>
                <th className="table-th">Type</th>
                <th className="table-th">Period</th>
                <th className="table-th">Total</th>
                <th className="table-th">Status</th>
                <th className="table-th"></th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {contract.invoices.slice(0, 10).map((inv) => (
                  <tr key={inv.id}>
                    <td className="table-td capitalize">{inv.type.replace('_', '-')}</td>
                    <td className="table-td">{inv.billing_month ? new Date(inv.billing_month).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : '—'}</td>
                    <td className="table-td">฿{parseFloat(String(inv.total_amount)).toLocaleString()}</td>
                    <td className="table-td"><Badge label={inv.status} color={statusColor(inv.status)} /></td>
                    <td className="table-td text-right"><Link to={`/invoices/${inv.id}`} className="text-xs text-indigo-600 hover:underline">View</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
}
