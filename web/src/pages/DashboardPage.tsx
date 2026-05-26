import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface Overview {
  occupancy: {
    total_units: number;
    occupied_units: number;
    vacant_units: number;
    occupancy_rate: string;
    by_building: { id: string; name: string; total_units: number; occupied_units: number }[];
  };
  invoices: {
    draft_count: number; draft_total: number;
    published_count: number; published_total: number;
    paid_count: number; paid_total: number;
    overdue_count: number; overdue_total: number;
  };
  pending_verification: { count: number; total: number };
  revenue_chart: { month: string; revenue: string }[];
  expiring_contracts: { id: string; end_date: string; unit_name: string; tenant_name: string }[];
  month_to_month_count: number;
}

function Stat({ label, value, sub, color = 'text-gray-900' }: { label: string; value: string | number; sub?: string; color?: string }) {
  return (
    <div className="bg-white rounded-lg border border-gray-200 p-5">
      <p className="text-xs font-medium text-gray-500 uppercase tracking-wide">{label}</p>
      <p className={`mt-1 text-2xl font-bold ${color}`}>{value}</p>
      {sub && <p className="mt-0.5 text-xs text-gray-400">{sub}</p>}
    </div>
  );
}

function thb(n: string | number) {
  return `฿${parseFloat(String(n)).toLocaleString('th-TH', { minimumFractionDigits: 2 })}`;
}

export function DashboardPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Overview>('/reports/overview')
      .then(setData)
      .catch((e: Error) => setError(e.message))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="p-8 text-gray-500">Loading…</div>;
  if (error) return <div className="p-8 text-red-500">{error}</div>;
  if (!data) return null;

  const chartData = data.revenue_chart.map((r) => ({ month: r.month.slice(0, 7), revenue: parseFloat(r.revenue) }));

  return (
    <div className="pb-12">
      <PageHeader title="Dashboard" subtitle="Financial overview" />

      <div className="px-8 space-y-8">
        {/* Occupancy */}
        <section>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Occupancy</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Stat label="Total Units" value={data.occupancy.total_units} />
            <Stat label="Occupied" value={data.occupancy.occupied_units} color="text-green-700" />
            <Stat label="Vacant" value={data.occupancy.vacant_units} />
            <Stat label="Occupancy Rate" value={`${data.occupancy.occupancy_rate}%`} color="text-indigo-700" />
          </div>
        </section>

        {/* Invoice stats */}
        <section>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">This Month — Invoices</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <Stat label="Drafts" value={data.invoices.draft_count} sub={thb(data.invoices.draft_total)} />
            <Stat label="Pending Payment" value={data.invoices.published_count} sub={thb(data.invoices.published_total)} color="text-blue-700" />
            <Stat label="Pending Verification" value={data.pending_verification.count} sub={thb(data.pending_verification.total)} color="text-yellow-700" />
            <Stat label="Overdue" value={data.invoices.overdue_count} sub={thb(data.invoices.overdue_total)} color={data.invoices.overdue_count > 0 ? 'text-red-700' : 'text-gray-900'} />
          </div>
        </section>

        {/* Revenue chart */}
        <section>
          <h2 className="text-sm font-semibold text-gray-700 mb-3">Revenue — Last 12 Months</h2>
          <div className="bg-white rounded-lg border border-gray-200 p-4">
            <ResponsiveContainer width="100%" height={220}>
              <BarChart data={chartData}>
                <XAxis dataKey="month" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} tickFormatter={(v) => `฿${(v / 1000).toFixed(0)}k`} />
                <Tooltip formatter={(v: number) => [`฿${v.toLocaleString()}`, 'Revenue']} />
                <Bar dataKey="revenue" fill="#6366f1" radius={[3, 3, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </section>

        {/* Alerts */}
        {(data.expiring_contracts.length > 0 || data.month_to_month_count > 0) && (
          <section>
            <h2 className="text-sm font-semibold text-gray-700 mb-3">Contracts Needing Attention</h2>
            <div className="space-y-2">
              {data.month_to_month_count > 0 && (
                <div className="bg-yellow-50 border border-yellow-200 rounded-lg px-4 py-3 text-sm text-yellow-800">
                  {data.month_to_month_count} contract(s) are month-to-month and need renewal or move-out.{' '}
                  <Link to="/contracts?status=expired_month_to_month" className="underline">View</Link>
                </div>
              )}
              {data.expiring_contracts.map((c) => (
                <div key={c.id} className="bg-orange-50 border border-orange-200 rounded-lg px-4 py-3 text-sm text-orange-800 flex justify-between">
                  <span>{c.unit_name} ({c.tenant_name}) expires {new Date(c.end_date).toLocaleDateString('en-GB')}</span>
                  <Link to={`/contracts/${c.id}`} className="underline">View</Link>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
