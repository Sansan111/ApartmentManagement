import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface Pending {
  invoice_id: string;
  unit_id: string;
  unit_name: string;
  tenant_name: string;
  water_reading_curr: number | null;
  electricity_reading_curr: number | null;
  water_rate_snapshot: number;
  electricity_rate_snapshot: number;
}

export function MeterReadingsPage() {
  const [pending, setPending] = useState<Pending[]>([]);
  const [current, setCurrent] = useState(0);
  const [reading, setReading] = useState('');
  const [type, setType] = useState<'water' | 'electricity'>('water');
  const [preview, setPreview] = useState<{ prev: number; delta: number; charge: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function load() {
    setLoading(true);
    api<Pending[]>('/meter-readings/pending').then((data) => { setPending(data); setLoading(false); });
  }

  useEffect(() => { load(); }, []);

  const entry = pending[current];

  // Determine which reading type is needed next
  const needsWater = entry && entry.water_reading_curr == null;
  const needsElec = entry && entry.electricity_reading_curr == null;

  useEffect(() => {
    if (needsWater) setType('water');
    else if (needsElec) setType('electricity');
    setReading('');
    setPreview(null);
    setError('');
  }, [current, needsWater, needsElec]);

  async function handleSave() {
    if (!entry || !reading) return;
    setSaving(true);
    setError('');
    try {
      const result = await api<{ previous_reading: number; delta: number; charge: number }>('/meter-readings', {
        method: 'POST',
        body: JSON.stringify({ invoice_id: entry.invoice_id, type, reading: parseFloat(reading) }),
      });
      setPreview({ prev: result.previous_reading, delta: result.delta, charge: result.charge });

      // Move to next reading or next unit
      const still = { ...entry };
      if (type === 'water') still.water_reading_curr = parseFloat(reading);
      else still.electricity_reading_curr = parseFloat(reading);

      const needsMore = (type === 'water' && still.electricity_reading_curr == null) ||
                        (type === 'electricity' && still.water_reading_curr == null);
      if (needsMore) {
        // Stay on same unit, switch type
        setPending((p) => p.map((x, i) => i === current ? still : x));
      } else {
        // Move to next unit
        await load();
        setCurrent((c) => Math.min(c, pending.length - 2));
      }
    } catch (e: unknown) {
      setError((e as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="p-8 text-gray-400">Loading…</div>;

  return (
    <div className="pb-12">
      <PageHeader
        title="Meter Readings"
        subtitle={`${pending.length} unit(s) pending readings`}
      />

      <div className="px-8 max-w-lg">
        {pending.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <p className="text-lg">All meter readings are entered for this month.</p>
            <Link to="/invoices?status=draft" className="text-sm text-indigo-600 mt-2 inline-block underline">Review draft invoices →</Link>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Progress */}
            <div className="flex items-center gap-3">
              <div className="flex-1 bg-gray-200 rounded-full h-2">
                <div className="bg-indigo-600 h-2 rounded-full" style={{ width: `${((current) / pending.length) * 100}%` }} />
              </div>
              <span className="text-xs text-gray-500">{current + 1} / {pending.length}</span>
            </div>

            {/* Current unit */}
            <div className="bg-white rounded-xl border border-gray-200 p-6 space-y-4">
              <div>
                <h2 className="text-xl font-bold text-gray-900">{entry.unit_name}</h2>
                <p className="text-sm text-gray-500">{entry.tenant_name}</p>
              </div>

              <div className="flex gap-3">
                {(['water', 'electricity'] as const).map((t) => {
                  const done = t === 'water' ? entry.water_reading_curr != null : entry.electricity_reading_curr != null;
                  return (
                    <button
                      key={t}
                      onClick={() => { setType(t); setReading(''); setPreview(null); }}
                      className={`flex-1 py-2 rounded-lg text-sm font-medium border transition-colors ${
                        type === t ? 'bg-indigo-600 text-white border-indigo-600'
                          : done ? 'bg-green-50 text-green-700 border-green-300'
                          : 'bg-white text-gray-700 border-gray-300'
                      }`}
                    >
                      {t.charAt(0).toUpperCase() + t.slice(1)} {done ? '✓' : ''}
                    </button>
                  );
                })}
              </div>

              <div>
                <label className="label">Current {type} reading</label>
                <input
                  className="input text-2xl font-mono py-3"
                  type="number"
                  step="0.001"
                  min="0"
                  placeholder="0.000"
                  value={reading}
                  onChange={(e) => setReading(e.target.value)}
                  autoFocus
                />
                <p className="text-xs text-gray-400 mt-1">
                  Rate: ฿{type === 'water' ? entry.water_rate_snapshot : entry.electricity_rate_snapshot}/unit
                </p>
              </div>

              {preview && (
                <div className="bg-blue-50 rounded-lg px-4 py-3 text-sm text-blue-800 space-y-0.5">
                  <p>Previous: {preview.prev} · Delta: {preview.delta}</p>
                  <p className="font-semibold">Charge: ฿{preview.charge.toLocaleString()}</p>
                </div>
              )}

              {error && <p className="text-red-500 text-sm">{error}</p>}

              <div className="flex gap-3">
                <button onClick={handleSave} disabled={!reading || saving} className="btn-primary flex-1">
                  {saving ? 'Saving…' : 'Save Reading'}
                </button>
                {current < pending.length - 1 && (
                  <button onClick={() => { setCurrent((c) => c + 1); }} className="btn-secondary">
                    Skip
                  </button>
                )}
              </div>
            </div>

            {/* Unit list */}
            <div className="text-xs text-gray-400 space-y-1">
              {pending.map((p, i) => (
                <button
                  key={p.invoice_id}
                  onClick={() => setCurrent(i)}
                  className={`block w-full text-left px-3 py-1 rounded hover:bg-gray-100 ${i === current ? 'text-indigo-600 font-medium' : ''}`}
                >
                  {i + 1}. {p.unit_name}
                  {p.water_reading_curr == null && ' · W'}
                  {p.electricity_reading_curr == null && ' · E'}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
