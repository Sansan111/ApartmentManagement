import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface Contract {
  id: string;
  status: string;
  start_date: string;
  end_date: string;
  rent_amount: number;
  unit_name: string;
  tenant_name: string;
  tenant_email: string;
}

export function ContractsPage() {
  const { user } = useAuth();
  const [contracts, setContracts] = useState<Contract[]>([]);
  const [loading, setLoading] = useState(true);
  const [params] = useSearchParams();
  const statusFilter = params.get('status') ?? '';

  useEffect(() => {
    const url = statusFilter ? `/contracts?status=${statusFilter}` : '/contracts';
    api<Contract[]>(url).then(setContracts).finally(() => setLoading(false));
  }, [statusFilter]);

  return (
    <div className="pb-12">
      <PageHeader
        title="Contracts"
        action={user?.role === 'owner' ? (
          <Link to="/contracts/new" className="btn-primary">New Contract</Link>
        ) : undefined}
      />

      <div className="px-8">
        <div className="flex gap-2 mb-4">
          {(['', 'active', 'expired_month_to_month', 'terminated'] as const).map((s) => (
            <Link key={s} to={s ? `/contracts?status=${s}` : '/contracts'}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                statusFilter === s ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300 hover:border-indigo-400'
              }`}>
              {s || 'All'}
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
                  <th className="table-th">Start</th>
                  <th className="table-th">End</th>
                  <th className="table-th">Rent (THB)</th>
                  <th className="table-th">Status</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {contracts.length === 0 && (
                  <tr><td colSpan={7} className="table-td text-center text-gray-400 py-8">No contracts found.</td></tr>
                )}
                {contracts.map((c) => (
                  <tr key={c.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">{c.unit_name}</td>
                    <td className="table-td">
                      <p>{c.tenant_name}</p>
                      <p className="text-xs text-gray-400">{c.tenant_email}</p>
                    </td>
                    <td className="table-td">{new Date(c.start_date).toLocaleDateString('en-GB')}</td>
                    <td className="table-td">{new Date(c.end_date).toLocaleDateString('en-GB')}</td>
                    <td className="table-td">฿{parseFloat(String(c.rent_amount)).toLocaleString()}</td>
                    <td className="table-td">
                      <Badge label={c.status.replace(/_/g, ' ')} color={statusColor(c.status)} />
                    </td>
                    <td className="table-td text-right">
                      <Link to={`/contracts/${c.id}`} className="text-indigo-600 hover:underline text-xs">View</Link>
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
