import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { useAuth } from '../lib/auth';

interface Announcement {
  id: string; title: string; body: string;
  target_type: string; sent_at: string; created_by_name: string;
}
interface Building { id: string; name: string; floors: { id: string; floor_number: number }[] }

export function AnnouncementsPage() {
  const { user } = useAuth();
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [form, setForm] = useState({ title: '', body: '', target_type: 'all', target_building_id: '', target_floor_id: '' });
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');

  async function load() {
    setLoading(true);
    api<Announcement[]>('/announcements').then(setAnnouncements).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  useEffect(() => {
    if (user?.role !== 'tenant') api<Building[]>('/buildings').then(setBuildings);
  }, [user]);

  async function sendAnnouncement(e: FormEvent) {
    e.preventDefault();
    setCreating(true);
    setCreateError('');
    try {
      const body: Record<string, string> = {
        title: form.title, body: form.body, target_type: form.target_type,
      };
      if (form.target_type === 'building' && form.target_building_id) body.target_building_id = form.target_building_id;
      if (form.target_type === 'floor' && form.target_floor_id) body.target_floor_id = form.target_floor_id;

      const r = await api<{ notified_count: number }>('/announcements', { method: 'POST', body: JSON.stringify(body) });
      setShowCreate(false);
      setForm({ title: '', body: '', target_type: 'all', target_building_id: '', target_floor_id: '' });
      alert(`Announcement sent to ${r.notified_count} tenant(s).`);
      await load();
    } catch (e: unknown) { setCreateError((e as Error).message); }
    finally { setCreating(false); }
  }

  const selectedBuilding = buildings.find((b) => b.id === form.target_building_id);

  return (
    <div className="pb-12">
      <PageHeader
        title="Announcements"
        action={user?.role !== 'tenant' ? (
          <button onClick={() => setShowCreate(true)} className="btn-primary">New Announcement</button>
        ) : undefined}
      />

      <div className="px-8 space-y-4 max-w-2xl">
        {loading ? <p className="text-gray-400">Loading…</p> : (
          announcements.length === 0 ? (
            <p className="text-gray-400">No announcements yet.</p>
          ) : (
            announcements.map((a) => (
              <div key={a.id} className="bg-white rounded-lg border border-gray-200 p-5">
                <div className="flex justify-between mb-2">
                  <h3 className="font-semibold text-gray-900">{a.title}</h3>
                  <span className="text-xs text-gray-400">{new Date(a.sent_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}</span>
                </div>
                <p className="text-sm text-gray-700 whitespace-pre-wrap">{a.body}</p>
                {user?.role !== 'tenant' && (
                  <p className="text-xs text-gray-400 mt-3">
                    Sent by {a.created_by_name} · Target: {a.target_type}
                  </p>
                )}
              </div>
            ))
          )
        )}
      </div>

      {showCreate && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-lg p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-semibold">New Announcement</h2>
              <button onClick={() => setShowCreate(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <form onSubmit={sendAnnouncement} className="space-y-4">
              {createError && <p className="text-red-500 text-sm">{createError}</p>}
              <div><label className="label">Title</label><input className="input" value={form.title} onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))} required /></div>
              <div><label className="label">Message</label><textarea className="input min-h-[100px]" value={form.body} onChange={(e) => setForm((p) => ({ ...p, body: e.target.value }))} required /></div>
              <div>
                <label className="label">Audience</label>
                <select className="input" value={form.target_type} onChange={(e) => setForm((p) => ({ ...p, target_type: e.target.value, target_building_id: '', target_floor_id: '' }))}>
                  <option value="all">All Tenants</option>
                  <option value="building">Specific Building</option>
                  <option value="floor">Specific Floor</option>
                </select>
              </div>
              {form.target_type === 'building' && (
                <div>
                  <label className="label">Building</label>
                  <select className="input" value={form.target_building_id} onChange={(e) => setForm((p) => ({ ...p, target_building_id: e.target.value }))} required>
                    <option value="">— select —</option>
                    {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                  </select>
                </div>
              )}
              {form.target_type === 'floor' && (
                <>
                  <div>
                    <label className="label">Building</label>
                    <select className="input" value={form.target_building_id} onChange={(e) => setForm((p) => ({ ...p, target_building_id: e.target.value, target_floor_id: '' }))}>
                      <option value="">— select —</option>
                      {buildings.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select>
                  </div>
                  {selectedBuilding && (
                    <div>
                      <label className="label">Floor</label>
                      <select className="input" value={form.target_floor_id} onChange={(e) => setForm((p) => ({ ...p, target_floor_id: e.target.value }))} required>
                        <option value="">— select —</option>
                        {selectedBuilding.floors.map((f) => <option key={f.id} value={f.id}>Floor {f.floor_number}</option>)}
                      </select>
                    </div>
                  )}
                </>
              )}
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowCreate(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={creating} className="btn-primary">Send</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
