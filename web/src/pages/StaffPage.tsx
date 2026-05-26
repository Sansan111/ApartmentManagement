import { FormEvent, useEffect, useState } from 'react';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';

interface StaffMember {
  id: string;
  name: string;
  email: string;
  role: string;
  is_active: boolean;
  created_at: string;
}

export function StaffPage() {
  const [staff, setStaff] = useState<StaffMember[]>([]);
  const [loading, setLoading] = useState(true);
  const [showInvite, setShowInvite] = useState(false);
  const [form, setForm] = useState({ name: '', email: '' });
  const [inviting, setInviting] = useState(false);
  const [inviteError, setInviteError] = useState('');
  const [inviteSent, setInviteSent] = useState('');

  async function load() {
    setLoading(true);
    api<StaffMember[]>('/staff').then(setStaff).finally(() => setLoading(false));
  }

  useEffect(() => { load(); }, []);

  async function invite(e: FormEvent) {
    e.preventDefault();
    setInviting(true);
    setInviteError('');
    try {
      await api('/staff/invite', { method: 'POST', body: JSON.stringify({ name: form.name, email: form.email }) });
      setInviteSent(form.email);
      setForm({ name: '', email: '' });
      setShowInvite(false);
      await load();
    } catch (err: unknown) {
      setInviteError((err as Error).message);
    } finally {
      setInviting(false);
    }
  }

  async function deactivate(id: string, name: string) {
    if (!confirm(`Deactivate ${name}? They will lose access immediately.`)) return;
    await api(`/staff/${id}`, { method: 'DELETE' });
    await load();
  }

  return (
    <div className="pb-12">
      <PageHeader
        title="Staff"
        action={<button onClick={() => setShowInvite(true)} className="btn-primary">Invite Staff</button>}
      />

      <div className="px-8">
        {inviteSent && (
          <div className="bg-green-50 text-green-700 rounded-md px-4 py-3 text-sm mb-4">
            Invitation sent to {inviteSent}.
          </div>
        )}

        {loading ? <p className="text-gray-400">Loading…</p> : (
          <div className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Name</th>
                  <th className="table-th">Email</th>
                  <th className="table-th">Role</th>
                  <th className="table-th">Status</th>
                  <th className="table-th">Joined</th>
                  <th className="table-th"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {staff.length === 0 && (
                  <tr><td colSpan={6} className="table-td text-center text-gray-400 py-8">No staff members yet.</td></tr>
                )}
                {staff.map((s) => (
                  <tr key={s.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">{s.name}</td>
                    <td className="table-td text-gray-500">{s.email}</td>
                    <td className="table-td capitalize">{s.role}</td>
                    <td className="table-td">
                      <span className={`inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium ${
                        s.is_active ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'
                      }`}>
                        {s.is_active ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td className="table-td">{new Date(s.created_at).toLocaleDateString('en-GB')}</td>
                    <td className="table-td text-right">
                      {s.is_active && s.role !== 'owner' && (
                        <button onClick={() => deactivate(s.id, s.name)} className="text-xs text-red-500 hover:underline">
                          Deactivate
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showInvite && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 px-4">
          <div className="bg-white rounded-xl shadow-xl w-full max-w-md p-6">
            <div className="flex justify-between items-center mb-5">
              <h2 className="text-lg font-semibold">Invite Staff Member</h2>
              <button onClick={() => setShowInvite(false)} className="text-gray-400 text-xl">×</button>
            </div>
            <form onSubmit={invite} className="space-y-4">
              {inviteError && <p className="text-red-500 text-sm">{inviteError}</p>}
              <div>
                <label className="label">Name</label>
                <input
                  className="input"
                  value={form.name}
                  onChange={(e) => setForm((p) => ({ ...p, name: e.target.value }))}
                  required
                />
              </div>
              <div>
                <label className="label">Email</label>
                <input
                  className="input"
                  type="email"
                  value={form.email}
                  onChange={(e) => setForm((p) => ({ ...p, email: e.target.value }))}
                  required
                />
              </div>
              <div className="flex justify-end gap-2">
                <button type="button" onClick={() => setShowInvite(false)} className="btn-secondary">Cancel</button>
                <button type="submit" disabled={inviting} className="btn-primary">
                  {inviting ? 'Sending…' : 'Send Invite'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
