import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface Parcel {
  id: string; status: string; unit_name: string;
  tenant_name: string; note: string | null; photo_url: string | null; created_at: string;
}
interface Unit { id: string; name: string; }

export function ParcelsPage() {
  const { user } = useAuth();
  const [parcels, setParcels] = useState<Parcel[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('awaiting_pickup');
  const [showLog, setShowLog] = useState(false);
  const [units, setUnits] = useState<Unit[]>([]);
  const [form, setForm] = useState({ unit_id: '', note: '' });
  const [logging, setLogging] = useState(false);

  async function load() {
    setLoading(true);
    api<Parcel[]>(`/parcels?status=${filter}`).then(setParcels).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [filter]);

  useEffect(() => {
    if (user?.role !== 'tenant') {
      api<any[]>('/buildings').then((buildings) => {
        const u: Unit[] = [];
        for (const b of buildings) {
          for (const f of b.floors ?? []) {
            for (const unit of f.units ?? []) {
              if (unit.status === 'occupied') u.push({ id: unit.id, name: `${b.name} › ${unit.name}` });
            }
          }
        }
        setUnits(u);
      });
    }
  }, [user]);

  async function collect(id: string) {
    await api(`/parcels/${id}/collect`, { method: 'POST' });
    await load();
  }

  async function logParcel(e: FormEvent) {
    e.preventDefault();
    setLogging(true);
    try {
      await api('/parcels', { method: 'POST', body: JSON.stringify({ unit_id: form.unit_id, note: form.note || undefined }) });
      setShowLog(false);
      setForm({ unit_id: '', note: '' });
      await load();
    } finally { setLogging(false); }
  }

  return (
    <div className="pb-12">
      <PageHeader
        title="Parcels"
        action={user?.role !== 'tenant' ? (
          <button onClick={() => setShowLog(true)} className="btn-primary">Log Arrival</button>
        ) : undefined}
      />

      <div className="px-8">
        {user?.role !== 'tenant' && (
          <div className="flex gap-2 mb-4">
            {['awaiting_pickup', 'collected'].map((s) => (
              <button key={s} onClick={() => setFilter(s)}
                className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                  filter === s ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300'
                }`}>
                {s.replace('_', ' ')}
              </button>
            ))}
          </div>
        )}

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Unit</th>
                  <th className="table-th">Tenant</th>
                  <th className="table-th">Note</th>
                  <th className="table-th">Arrived</th>
                  <th className="table-th">Status</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {parcels.length === 0 && (
                  <tr><td colSpan={6} className="table-td text-center text-gray-400 py-8">No parcels.</td></tr>
                )}
                {parcels.map((p) => (
                  <tr key={p.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">{p.unit_name}</td>
                    <td className="table-td">{p.tenant_name}</td>
                    <td className="table-td text-gray-500">{p.note || '—'}</td>
                    <td className="table-td">{new Date(p.created_at).toLocaleDateString('en-GB')}</td>
                    <td className="table-td"><Badge label={p.status.replace('_', ' ')} color={statusColor(p.status)} /></td>
                    <td className="table-td text-right">
                      {p.photo_url && (
                        <a href={p.photo_url} target="_blank" rel="noreferrer" className="text-xs text-indigo-600 underline mr-3">Photo</a>
                      )}
                      {p.status === 'awaiting_pickup' && user?.role !== 'tenant' && (
                        <button onClick={() => collect(p.id)} className="text-xs text-green-600 hover:underline">Collected</button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showLog && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-semibold">Log Parcel Arrival</h2>
              <button onClick={() => setShowLog(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <form onSubmit={logParcel} className="space-y-4">
              <div>
                <label className="label">Unit</label>
                <select className="input" value={form.unit_id} onChange={(e) => setForm((p) => ({ ...p, unit_id: e.target.value }))} required>
                  <option value="">— select unit —</option>
                  {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                </select>
              </div>
              <div>
                <label className="label">Note (optional)</label>
                <input className="input" placeholder="e.g. DHL, fragile" value={form.note} onChange={(e) => setForm((p) => ({ ...p, note: e.target.value }))} />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowLog(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={logging} className="btn-primary">Log</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
