import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface OrgSettings {
  name: string;
  water_rate: number;
  electricity_rate: number;
  overdue_threshold_days: number;
}

export function OrgSettingsPage() {
  const [settings, setSettings] = useState<OrgSettings | null>(null);
  const [form, setForm] = useState({ water_rate: '', electricity_rate: '', overdue_threshold_days: '' });
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<OrgSettings>('/orgs/settings').then((s) => {
      setSettings(s);
      setForm({
        water_rate: String(s.water_rate),
        electricity_rate: String(s.electricity_rate),
        overdue_threshold_days: String(s.overdue_threshold_days),
      });
    });
  }, []);

  async function save(e: FormEvent) {
    e.preventDefault();
    setSaving(true);
    setError('');
    setSaved(false);
    try {
      await api('/orgs/settings', {
        method: 'PUT',
        body: JSON.stringify({
          water_rate: parseFloat(form.water_rate),
          electricity_rate: parseFloat(form.electricity_rate),
          overdue_threshold_days: parseInt(form.overdue_threshold_days),
        }),
      });
      setSaved(true);
      setTimeout(() => setSaved(false), 3000);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setSaving(false);
    }
  }

  if (!settings) return <div className="p-8 text-gray-400">Loading…</div>;

  return (
    <div className="pb-12">
      <PageHeader title="Organization Settings" />

      <div className="px-8 max-w-xl">
        <form onSubmit={save} className="space-y-6">
          {error && <div className="bg-red-50 text-red-700 rounded-md px-4 py-3 text-sm">{error}</div>}
          {saved && <div className="bg-green-50 text-green-700 rounded-md px-4 py-3 text-sm">Settings saved.</div>}

          <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h3 className="font-semibold text-gray-900">Organization</h3>
            <div>
              <label className="label">Name</label>
              <input className="input bg-gray-50" value={settings.name} disabled />
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h3 className="font-semibold text-gray-900">Utility Rates</h3>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="label">Water Rate (฿/unit)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.water_rate}
                  onChange={(e) => setForm((p) => ({ ...p, water_rate: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label">Electricity Rate (฿/unit)</label>
                <input
                  className="input"
                  type="number"
                  min="0"
                  step="0.01"
                  value={form.electricity_rate}
                  onChange={(e) => setForm((p) => ({ ...p, electricity_rate: e.target.value }))}
                  required
                />
              </div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h3 className="font-semibold text-gray-900">Invoice Settings</h3>
            <div>
              <label className="label">Overdue Threshold (days after due date)</label>
              <input
                className="input"
                type="number"
                min="1"
                value={form.overdue_threshold_days}
                onChange={(e) => setForm((p) => ({ ...p, overdue_threshold_days: e.target.value }))}
                required
              />
            </div>
          </div>

          <div className="flex justify-end">
            <button type="submit" disabled={saving} className="btn-primary">
              {saving ? 'Saving…' : 'Save Settings'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
