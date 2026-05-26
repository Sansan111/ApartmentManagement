import { FormEvent, useEffect, useState } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface Preview {
  deposit_amount: number;
  outstanding_invoices: { id: string; total_amount: number; billing_month: string | null }[];
  outstanding_balance: number;
}
interface Deduction { description: string; amount: string; maintenance_job_id?: string; }

export function SettlementPage() {
  const { contractId } = useParams<{ contractId: string }>();
  const navigate = useNavigate();
  const [preview, setPreview] = useState<Preview | null>(null);
  const [deductions, setDeductions] = useState<Deduction[]>([]);
  const [waterReading, setWaterReading] = useState('');
  const [elecReading, setElecReading] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api<Preview>(`/settlements/${contractId}/preview`).then(setPreview).finally(() => setLoading(false));
  }, [contractId]);

  function addDeduction() { setDeductions((p) => [...p, { description: '', amount: '' }]); }
  function updateDed(i: number, k: keyof Deduction, v: string) {
    setDeductions((p) => p.map((d, idx) => idx === i ? { ...d, [k]: v } : d));
  }
  function removeDed(i: number) { setDeductions((p) => p.filter((_, idx) => idx !== i)); }

  const totalDeductions = deductions.reduce((s, d) => s + (parseFloat(d.amount) || 0), 0);
  const returnAmount = preview ? preview.deposit_amount - totalDeductions - preview.outstanding_balance : 0;

  async function submit(e: FormEvent) {
    e.preventDefault();
    if (!confirm('Confirm this settlement? This action is irreversible and will terminate the contract.')) return;
    setError('');
    setSubmitting(true);
    try {
      await api('/settlements', {
        method: 'POST',
        body: JSON.stringify({
          contract_id: contractId,
          deductions: deductions.filter((d) => d.description && d.amount).map((d) => ({
            description: d.description,
            amount: parseFloat(d.amount),
          })),
          move_out_water_reading: waterReading ? parseFloat(waterReading) : undefined,
          move_out_electricity_reading: elecReading ? parseFloat(elecReading) : undefined,
        }),
      });
      navigate('/contracts');
    } catch (err: unknown) {
      setError((err as Error).message);
    } finally { setSubmitting(false); }
  }

  if (loading) return <div className="p-8 text-gray-400">Loading preview…</div>;
  if (!preview) return <div className="p-8 text-red-500">Failed to load.</div>;

  return (
    <div className="pb-12">
      <PageHeader title="Move-out Settlement" subtitle="This action is irreversible" />

      <div className="px-8 max-w-2xl">
        <form onSubmit={submit} className="space-y-6">
          {error && <div className="bg-red-50 text-red-700 rounded-md px-4 py-3 text-sm">{error}</div>}

          {/* Summary */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-4">Settlement Summary</h3>
            <dl className="space-y-2 text-sm">
              <div className="flex justify-between">
                <dt className="text-gray-600">Deposit</dt>
                <dd className="font-medium">฿{parseFloat(String(preview.deposit_amount)).toLocaleString()}</dd>
              </div>
              {preview.outstanding_invoices.map((inv) => (
                <div key={inv.id} className="flex justify-between text-red-700">
                  <dt>Unpaid invoice ({inv.billing_month ? new Date(inv.billing_month).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' }) : 'Move-in'})</dt>
                  <dd>−฿{parseFloat(String(inv.total_amount)).toLocaleString()}</dd>
                </div>
              ))}
              {deductions.map((d, i) => d.description && d.amount ? (
                <div key={i} className="flex justify-between text-red-700">
                  <dt>{d.description}</dt>
                  <dd>−฿{parseFloat(d.amount).toLocaleString()}</dd>
                </div>
              ) : null)}
              <div className={`flex justify-between font-bold text-base pt-2 border-t border-gray-200 ${returnAmount >= 0 ? 'text-green-700' : 'text-red-700'}`}>
                <dt>{returnAmount >= 0 ? 'Return to Tenant' : 'Tenant Owes'}</dt>
                <dd>฿{Math.abs(returnAmount).toLocaleString()}</dd>
              </div>
            </dl>
          </div>

          {/* Deductions */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <div className="flex justify-between mb-3">
              <h3 className="font-semibold text-gray-900">Deductions</h3>
              <button type="button" onClick={addDeduction} className="text-xs text-indigo-600 hover:underline">+ Add deduction</button>
            </div>
            {deductions.length === 0 && <p className="text-sm text-gray-400">No deductions added.</p>}
            {deductions.map((d, i) => (
              <div key={i} className="flex gap-3 mb-3 items-center">
                <input className="input flex-1" placeholder="Description (e.g. Broken window)" value={d.description} onChange={(e) => updateDed(i, 'description', e.target.value)} />
                <input className="input w-28" type="number" placeholder="Amount" value={d.amount} onChange={(e) => updateDed(i, 'amount', e.target.value)} />
                <button type="button" onClick={() => removeDed(i)} className="text-red-400 text-lg leading-none">×</button>
              </div>
            ))}
          </div>

          {/* Move-out readings */}
          <div className="bg-white rounded-lg border border-gray-200 p-5">
            <h3 className="font-semibold text-gray-900 mb-3">Move-out Meter Readings (optional)</h3>
            <p className="text-xs text-gray-500 mb-3">For any partial-month utility charges on the final invoice.</p>
            <div className="grid grid-cols-2 gap-4">
              <div><label className="label">Water Reading</label><input className="input" type="number" min="0" step="0.001" value={waterReading} onChange={(e) => setWaterReading(e.target.value)} /></div>
              <div><label className="label">Electricity Reading</label><input className="input" type="number" min="0" step="0.001" value={elecReading} onChange={(e) => setElecReading(e.target.value)} /></div>
            </div>
          </div>

          <div className="flex justify-end gap-3">
            <button type="button" onClick={() => navigate(-1)} className="btn-secondary">Cancel</button>
            <button type="submit" disabled={submitting} className="btn-danger">
              {submitting ? 'Processing…' : 'Confirm Move-out'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
