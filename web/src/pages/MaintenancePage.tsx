import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';

interface Job {
  id: string; status: string; description: string;
  unit_name: string | null; common_area_name: string | null;
  reporter_role: string; total_cost: number; created_at: string;
}

interface Unit { id: string; name: string; }

export function MaintenancePage() {
  const [jobs, setJobs] = useState<Job[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('');
  const [showCreate, setShowCreate] = useState(false);
  const [units, setUnits] = useState<Unit[]>([]);
  const [form, setForm] = useState({ unit_id: '', common_area_name: '', description: '', locationType: 'unit' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  async function load() {
    setLoading(true);
    const url = statusFilter ? `/maintenance?status=${statusFilter}` : '/maintenance';
    api<Job[]>(url).then(setJobs).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, [statusFilter]);

  useEffect(() => {
    // Load units for the create form
    api<any[]>('/buildings').then((buildings) => {
      const u: Unit[] = [];
      for (const b of buildings) {
        for (const f of b.floors ?? []) {
          for (const unit of f.units ?? []) {
            u.push({ id: unit.id, name: `${b.name} › ${unit.name}` });
          }
        }
      }
      setUnits(u);
    });
  }, []);

  async function createJob(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const body: Record<string, string> = { description: form.description };
      if (form.locationType === 'unit') body.unit_id = form.unit_id;
      else body.common_area_name = form.common_area_name;

      await api('/maintenance', { method: 'POST', body: JSON.stringify(body) });
      setShowCreate(false);
      setForm({ unit_id: '', common_area_name: '', description: '', locationType: 'unit' });
      await load();
    } catch (e: unknown) { setCreateError((e as Error).message); }
    finally { setCreating(false); }
  }

  return (
    <div className="pb-12">
      <PageHeader
        title="Maintenance"
        action={<button onClick={() => setShowCreate(true)} className="btn-primary">New Job</button>}
      />

      <div className="px-8">
        <div className="flex gap-2 mb-4">
          {['', 'open', 'in_progress', 'resolved'].map((s) => (
            <button key={s} onClick={() => setStatusFilter(s)}
              className={`px-3 py-1 rounded-full text-xs font-medium border transition-colors ${
                statusFilter === s ? 'bg-indigo-600 text-white border-indigo-600' : 'bg-white text-gray-600 border-gray-300'
              }`}>
              {s || 'All'}
            </button>
          ))}
        </div>

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Location</th>
                  <th className="table-th">Description</th>
                  <th className="table-th">Reporter</th>
                  <th className="table-th">Cost</th>
                  <th className="table-th">Status</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {jobs.length === 0 && (
                  <tr><td colSpan={6} className="table-td text-center text-gray-400 py-8">No jobs found.</td></tr>
                )}
                {jobs.map((job) => (
                  <tr key={job.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">{job.unit_name || job.common_area_name}</td>
                    <td className="table-td max-w-xs">
                      <p className="truncate">{job.description}</p>
                    </td>
                    <td className="table-td capitalize text-gray-500">{job.reporter_role}</td>
                    <td className="table-td">฿{parseFloat(String(job.total_cost)).toLocaleString()}</td>
                    <td className="table-td"><Badge label={job.status.replace('_', ' ')} color={statusColor(job.status)} /></td>
                    <td className="table-td text-right">
                      <Link to={`/maintenance/${job.id}`} className="text-xs text-indigo-600 hover:underline">View</Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-semibold">New Maintenance Job</h2>
              <button onClick={() => setShowCreate(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <form onSubmit={createJob} className="space-y-4">
              {createError && <p className="text-red-500 text-sm">{createError}</p>}
              <div>
                <label className="label">Location Type</label>
                <div className="flex gap-3">
                  <label className="flex items-center gap-2 text-sm">
                    <input type="radio" value="unit" checked={form.locationType === 'unit'} onChange={() => setForm((p) => ({ ...p, locationType: 'unit' }))} />
                    Unit
                  </label>
                  <label className="flex items-center gap-2 text-sm">
                    <input type="radio" value="common" checked={form.locationType === 'common'} onChange={() => setForm((p) => ({ ...p, locationType: 'common' }))} />
                    Common Area
                  </label>
                </div>
              </div>
              {form.locationType === 'unit' ? (
                <div>
                  <label className="label">Unit</label>
                  <select className="input" value={form.unit_id} onChange={(e) => setForm((p) => ({ ...p, unit_id: e.target.value }))} required>
                    <option value="">— select unit —</option>
                    {units.map((u) => <option key={u.id} value={u.id}>{u.name}</option>)}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="label">Common Area Name</label>
                  <input className="input" placeholder="e.g. Lobby, Parking" value={form.common_area_name}
                    onChange={(e) => setForm((p) => ({ ...p, common_area_name: e.target.value }))} required />
                </div>
              )}
              <div>
                <label className="label">Description</label>
                <textarea className="input min-h-[80px]" value={form.description}
                  onChange={(e) => setForm((p) => ({ ...p, description: e.target.value }))} required />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={creating} className="btn-primary">Create</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
