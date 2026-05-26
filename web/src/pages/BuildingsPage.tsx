import { FormEvent, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface Building {
  id: string;
  name: string;
  floor_count: number;
  unit_count: number;
  occupied_count: number;
}

export function BuildingsPage() {
  const [buildings, setBuildings] = useState<Building[]>([]);
  const [loading, setLoading] = useState(true);
  const [showModal, setShowModal] = useState<'manual' | 'auto' | null>(null);

  async function load() {
    const data = await api<Building[]>('/buildings');
    setBuildings(data);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  return (
    <div className="pb-12">
      <PageHeader
        title="Buildings & Units"
        action={
          <div className="flex gap-2">
            <button onClick={() => setShowModal('manual')} className="btn-secondary">Add Building</button>
            <button onClick={() => setShowModal('auto')} className="btn-primary">Auto-Generate</button>
          </div>
        }
      />

      <div className="px-8">
        {loading ? (
          <p className="text-gray-400">Loading…</p>
        ) : buildings.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <p className="text-lg">No buildings yet.</p>
            <p className="text-sm mt-1">Use "Auto-Generate" to scaffold a building with floors and units.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {buildings.map((b) => (
              <Link key={b.id} to={`/buildings/${b.id}`}
                className="bg-white rounded-lg border border-gray-200 p-5 hover:shadow-md transition-shadow">
                <h3 className="font-semibold text-gray-900">{b.name}</h3>
                <div className="mt-2 text-sm text-gray-500 space-y-0.5">
                  <p>{b.floor_count} floors · {b.unit_count} units</p>
                  <p className="text-green-600">{b.occupied_count} occupied</p>
                  <p className="text-gray-400">{(b.unit_count ?? 0) - (b.occupied_count ?? 0)} vacant</p>
                </div>
              </Link>
            ))}
          </div>
        )}
      </div>

      {showModal === 'manual' && <AddBuildingModal onClose={() => setShowModal(null)} onSaved={load} />}
      {showModal === 'auto' && <AutoGenerateModal onClose={() => setShowModal(null)} onSaved={load} />}
    </div>
  );
}

function AddBuildingModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [name, setName] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/buildings', { method: 'POST', body: JSON.stringify({ name }) });
      onSaved();
      onClose();
    } catch (err: unknown) { setError((err as Error).message); }
    finally { setLoading(false); }
  }

  return (
    <Modal title="Add Building" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <div>
          <label className="label">Building Name</label>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} required />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={loading} className="btn-primary">Create</button>
        </div>
      </form>
    </Modal>
  );
}

function AutoGenerateModal({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [form, setForm] = useState({ building_name: '', floor_count: '5', units_per_floor: '10', base_price: '0' });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  function set(k: string) { return (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [k]: e.target.value })); }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setLoading(true);
    try {
      await api('/buildings/auto-generate', {
        method: 'POST',
        body: JSON.stringify({
          building_name: form.building_name,
          floor_count: parseInt(form.floor_count),
          units_per_floor: parseInt(form.units_per_floor),
          base_price: parseFloat(form.base_price),
        }),
      });
      onSaved();
      onClose();
    } catch (err: unknown) { setError((err as Error).message); }
    finally { setLoading(false); }
  }

  return (
    <Modal title="Auto-Generate Building" onClose={onClose}>
      <form onSubmit={submit} className="space-y-4">
        {error && <p className="text-red-600 text-sm">{error}</p>}
        <p className="text-sm text-gray-500">
          Creates a building with uniformly numbered units (e.g. 5 floors × 10 units → 101–110, 201–210…)
        </p>
        <div>
          <label className="label">Building Name</label>
          <input className="input" value={form.building_name} onChange={set('building_name')} required />
        </div>
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="label">Number of Floors</label>
            <input className="input" type="number" min="1" max="100" value={form.floor_count} onChange={set('floor_count')} required />
          </div>
          <div>
            <label className="label">Units per Floor</label>
            <input className="input" type="number" min="1" max="100" value={form.units_per_floor} onChange={set('units_per_floor')} required />
          </div>
        </div>
        <div>
          <label className="label">Base Price (THB)</label>
          <input className="input" type="number" min="0" value={form.base_price} onChange={set('base_price')} />
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">Cancel</button>
          <button type="submit" disabled={loading} className="btn-primary">Generate</button>
        </div>
      </form>
    </Modal>
  );
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  return (
    <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
        <div className="flex justify-between items-center mb-5">
          <h2 className="text-lg font-semibold text-gray-900">{title}</h2>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 text-xl leading-none">×</button>
        </div>
        {children}
      </div>
    </div>
  );
}

declare module 'react' {
  interface CSSProperties { [key: string]: unknown; }
}
