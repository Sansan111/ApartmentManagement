import { FormEvent, useEffect, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';
import { useAuth } from '../lib/auth';

interface Part { id: string; name: string; quantity: number; unit_cost: number; }
interface Job {
  id: string; status: string; description: string;
  unit_name: string | null; common_area_name: string | null;
  total_cost: number; photos: { id: string; url: string }[];
  parts: Part[]; reporter_name: string | null; resolved_at: string | null;
}

export function MaintenanceDetailPage() {
  const { id } = useParams<{ id: string }>();
  const { user } = useAuth();
  const [job, setJob] = useState<Job | null>(null);
  const [partForm, setPartForm] = useState({ name: '', quantity: '', unit_cost: '' });
  const [saving, setSaving] = useState(false);

  async function load() { api<Job>(`/maintenance/${id}`).then(setJob); }
  useEffect(() => { load(); }, [id]);

  async function updateStatus(status: string) {
    await api(`/maintenance/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
    await load();
  }

  async function addPart(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    try {
      await api(`/maintenance/${id}/parts`, {
        method: 'POST',
        body: JSON.stringify({ name: partForm.name, quantity: parseFloat(partForm.quantity), unit_cost: parseFloat(partForm.unit_cost) }),
      });
      setPartForm({ name: '', quantity: '', unit_cost: '' });
      await load();
    } finally { setSaving(false); }
  }

  if (!job) return <div className="p-8 text-gray-400">Loading…</div>;
  const isAdmin = user?.role !== 'tenant';

  return (
    <div className="pb-12">
      <PageHeader
        title={`Maintenance — ${job.unit_name || job.common_area_name}`}
        action={isAdmin ? (
          <div className="flex gap-2">
            {job.status === 'open' && <button onClick={() => updateStatus('in_progress')} className="btn-secondary">Mark In Progress</button>}
            {job.status === 'in_progress' && <button onClick={() => updateStatus('resolved')} className="btn-primary">Mark Resolved</button>}
          </div>
        ) : undefined}
      />

      <div className="px-8 max-w-2xl space-y-6">
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <div className="flex justify-between mb-3">
            <Badge label={job.status.replace('_', ' ')} color={statusColor(job.status)} />
          </div>
          <p className="text-gray-700">{job.description}</p>
          {job.reporter_name && <p className="text-xs text-gray-400 mt-2">Reported by: {job.reporter_name}</p>}
          {job.resolved_at && <p className="text-xs text-gray-400">Resolved: {new Date(job.resolved_at).toLocaleDateString('en-GB')}</p>}
        </div>

        {/* Parts */}
        <div className="bg-white rounded-lg border border-gray-200 p-5">
          <h3 className="font-semibold text-gray-900 mb-3">Parts ({job.parts.length})</h3>
          {job.parts.length > 0 && (
            <table className="w-full text-sm mb-4">
              <thead><tr>
                <th className="table-th">Part</th>
                <th className="table-th">Qty</th>
                <th className="table-th">Unit Cost</th>
                <th className="table-th">Total</th>
              </tr></thead>
              <tbody className="divide-y divide-gray-100">
                {job.parts.map((p) => (
                  <tr key={p.id}>
                    <td className="table-td">{p.name}</td>
                    <td className="table-td">{p.quantity}</td>
                    <td className="table-td">฿{parseFloat(String(p.unit_cost)).toLocaleString()}</td>
                    <td className="table-td font-medium">฿{(parseFloat(String(p.quantity)) * parseFloat(String(p.unit_cost))).toLocaleString()}</td>
                  </tr>
                ))}
                <tr className="border-t-2 border-gray-900">
                  <td colSpan={3} className="table-td font-bold">Total</td>
                  <td className="table-td font-bold">฿{parseFloat(String(job.total_cost)).toLocaleString()}</td>
                </tr>
              </tbody>
            </table>
          )}

          {isAdmin && (
            <form onSubmit={addPart} className="flex gap-3">
              <input className="input flex-1" placeholder="Part name" value={partForm.name} onChange={(e) => setPartForm((p) => ({ ...p, name: e.target.value }))} required />
              <input className="input w-20" type="number" placeholder="Qty" min="0" step="0.001" value={partForm.quantity} onChange={(e) => setPartForm((p) => ({ ...p, quantity: e.target.value }))} required />
              <input className="input w-24" type="number" placeholder="Unit ฿" min="0" value={partForm.unit_cost} onChange={(e) => setPartForm((p) => ({ ...p, unit_cost: e.target.value }))} required />
              <button type="submit" disabled={saving} className="btn-primary whitespace-nowrap">Add Part</button>
            </form>
          )}
        </div>

        {/* Photos */}
        {job.photos.length > 0 && (
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">Photos</h3>
            <div className="grid grid-cols-3 gap-3">
              {job.photos.map((photo) => (
                <a key={photo.id} href={photo.url} target="_blank" rel="noreferrer">
                  <img src={photo.url} alt="Maintenance photo" className="w-full h-32 object-cover rounded-lg" />
                </a>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
