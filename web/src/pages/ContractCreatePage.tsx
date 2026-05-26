import { FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface VacantUnit {
  id: string; name: string; base_price: number; status: string;
  floor_number: number; building_id: string; building_name: string;
}

interface Fee { name: string; amount: string; }

export function ContractCreatePage() {
  const navigate = useNavigate();
  const [selectedUnit, setSelectedUnit] = useState('');
  const [allUnits, setAllUnits] = useState<(VacantUnit & { label: string })[]>([]);
  const [form, setForm] = useState({
    start_date: '', end_date: '',
    rent_amount: '', deposit_amount: '',
    water_move_in_reading: '0', electricity_move_in_reading: '0',
    tenant_name: '', tenant_email: '', tenant_phone: '', tenant_password: '',
  });
  const [fees, setFees] = useState<Fee[]>([{ name: '', amount: '' }]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<VacantUnit[]>('/units?status=vacant').then((units) => {
      setAllUnits(units.map((u) => ({
        ...u,
        label: `${u.building_name} › Floor ${u.floor_number} › Unit ${u.name}`,
      })));
    });
  }, []);

  function set(k: string) { return (e: React.ChangeEvent<HTMLInputElement>) => setForm((p) => ({ ...p, [k]: e.target.value })); }

  function updateFee(i: number, k: keyof Fee, v: string) {
    setFees((prev) => prev.map((f, idx) => idx === i ? { ...f, [k]: v } : f));
  }
  function addFee() { setFees((p) => [...p, { name: '', amount: '' }]); }
  function removeFee(i: number) { setFees((p) => p.filter((_, idx) => idx !== i)); }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const result = await api<{ contract_id: string }>('/contracts', {
        method: 'POST',
        body: JSON.stringify({
          unit_id: selectedUnit,
          start_date: form.start_date,
          end_date: form.end_date,
          rent_amount: parseFloat(form.rent_amount),
          deposit_amount: parseFloat(form.deposit_amount),
          water_move_in_reading: parseFloat(form.water_move_in_reading),
          electricity_move_in_reading: parseFloat(form.electricity_move_in_reading),
          tenant: {
            name: form.tenant_name,
            email: form.tenant_email,
            phone: form.tenant_phone || undefined,
            password: form.tenant_password,
          },
          recurring_fees: fees.filter((f) => f.name && f.amount).map((f) => ({ name: f.name, amount: parseFloat(f.amount) })),
        }),
      });
      navigate(`/contracts/${result.contract_id}`);
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }

  const unitSuggestion = allUnits.find((u) => u.id === selectedUnit);

  return (
    <div className="pb-12">
      <PageHeader title="New Contract" subtitle="Set up a new tenancy" />
      <div className="px-8 max-w-2xl">
        <form onSubmit={submit} className="space-y-8">
          {error && <div className="bg-red-50 text-red-700 rounded-md px-4 py-3 text-sm">{error}</div>}

          {/* Unit selection */}
          <section className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Unit</h2>
            <div>
              <label className="label">Select Vacant Unit</label>
              <select className="input" value={selectedUnit} onChange={(e) => {
                setSelectedUnit(e.target.value);
                const u = allUnits.find((x) => x.id === e.target.value);
                if (u) setForm((p) => ({ ...p, rent_amount: String(u.base_price) }));
              }} required>
                <option value="">— choose a unit —</option>
                {allUnits.map((u) => <option key={u.id} value={u.id}>{u.label}</option>)}
              </select>
              {unitSuggestion && (
                <p className="text-xs text-gray-400 mt-1">Suggested base price: ฿{parseFloat(String(unitSuggestion.base_price)).toLocaleString()}</p>
              )}
            </div>
          </section>

          {/* Contract terms */}
          <section className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Contract Terms</h2>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Start Date</label><input className="input" type="date" value={form.start_date} onChange={set('start_date')} required /></div>
              <div><label className="label">End Date</label><input className="input" type="date" value={form.end_date} onChange={set('end_date')} required /></div>
              <div><label className="label">Monthly Rent (THB)</label><input className="input" type="number" min="0" value={form.rent_amount} onChange={set('rent_amount')} required /></div>
              <div><label className="label">Deposit (THB)</label><input className="input" type="number" min="0" value={form.deposit_amount} onChange={set('deposit_amount')} required /></div>
            </div>
          </section>

          {/* Move-in readings */}
          <section className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Move-in Meter Readings</h2>
            <p className="text-xs text-gray-500">These are the baseline readings — they produce no charge on the first invoice.</p>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Water Reading</label><input className="input" type="number" min="0" step="0.001" value={form.water_move_in_reading} onChange={set('water_move_in_reading')} required /></div>
              <div><label className="label">Electricity Reading</label><input className="input" type="number" min="0" step="0.001" value={form.electricity_move_in_reading} onChange={set('electricity_move_in_reading')} required /></div>
            </div>
          </section>

          {/* Recurring fees */}
          <section className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <div className="flex justify-between items-center">
              <h2 className="font-semibold text-gray-900">Recurring Fees</h2>
              <button type="button" onClick={addFee} className="text-xs text-indigo-600 hover:underline">+ Add fee</button>
            </div>
            {fees.map((fee, i) => (
              <div key={i} className="flex gap-3 items-center">
                <input className="input flex-1" placeholder="Name (e.g. Parking)" value={fee.name} onChange={(e) => updateFee(i, 'name', e.target.value)} />
                <input className="input w-28" type="number" placeholder="Amount" value={fee.amount} onChange={(e) => updateFee(i, 'amount', e.target.value)} />
                {fees.length > 1 && <button type="button" onClick={() => removeFee(i)} className="text-red-400 hover:text-red-600 text-lg leading-none">×</button>}
              </div>
            ))}
          </section>

          {/* Tenant */}
          <section className="bg-white rounded-lg border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-gray-900">Tenant Account</h2>
            <p className="text-xs text-gray-500">A mobile app account will be created for the tenant using these credentials.</p>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Full Name</label><input className="input" value={form.tenant_name} onChange={set('tenant_name')} required /></div>
              <div><label className="label">Phone</label><input className="input" value={form.tenant_phone} onChange={set('tenant_phone')} /></div>
              <div><label className="label">Email</label><input className="input" type="email" value={form.tenant_email} onChange={set('tenant_email')} required /></div>
              <div><label className="label">Initial Password</label><input className="input" type="password" minLength={8} value={form.tenant_password} onChange={set('tenant_password')} required /></div>
            </div>
          </section>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => navigate(-1)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={loading} className="btn-primary">Create Contract</button>
          </div>
        </form>
      </div>
    </div>
  );
}
