import { useEffect, useState } from 'react';
import { useParams, Link } from 'react-router-dom';
import { api } from '../lib/api';
import { PageHeader } from '../components/PageHeader';
import { Badge, statusColor } from '../components/Badge';

interface Unit { id: string; name: string; base_price: number; status: string; }
interface Floor { id: string; floor_number: number; units: Unit[]; }
interface Building { id: string; name: string; floors: Floor[]; }

export function BuildingDetailPage() {
  const { id } = useParams<{ id: string }>();
  const [building, setBuilding] = useState<Building | null>(null);
  const [editing, setEditing] = useState<{ unitId: string; name: string; price: string } | null>(null);
  const [error, setError] = useState('');

  async function load() {
    const data = await api<Building>(`/buildings/${id}`);
    setBuilding(data);
  }

  useEffect(() => { load(); }, [id]);

  async function saveUnit() {
    if (!editing) return;
    try {
      await api(`/buildings/${id}/units/${editing.unitId}`, {
        method: 'PUT',
        body: JSON.stringify({ name: editing.name, base_price: parseFloat(editing.price) }),
      });
      setEditing(null);
      await load();
    } catch (e: unknown) { setError((e as Error).message); }
  }

  async function deleteUnit(unitId: string) {
    if (!confirm('Delete this unit?')) return;
    try {
      await api(`/buildings/${id}/units/${unitId}`, { method: 'DELETE' });
      await load();
    } catch (e: unknown) { alert((e as Error).message); }
  }

  if (!building) return <div className="p-8 text-gray-400">Loading…</div>;

  return (
    <div className="pb-12">
      <PageHeader title={building.name} subtitle="Floors and units" />
      {error && <p className="px-8 text-red-500 text-sm mb-2">{error}</p>}

      <div className="px-8 space-y-6">
        {building.floors.length === 0 && <p className="text-gray-400">No floors yet.</p>}
        {building.floors.map((floor) => (
          <div key={floor.id} className="bg-white rounded-lg border border-gray-200 overflow-hidden">
            <div className="px-4 py-3 bg-gray-50 border-b border-gray-200">
              <h3 className="text-sm font-semibold text-gray-700">Floor {floor.floor_number}</h3>
            </div>
            <table className="w-full">
              <thead>
                <tr>
                  <th className="table-th">Unit</th>
                  <th className="table-th">Base Price</th>
                  <th className="table-th">Status</th>
                  <th className="table-th w-32"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {(floor.units ?? []).map((unit) => (
                  <tr key={unit.id} className="hover:bg-gray-50">
                    <td className="table-td font-medium">
                      {editing?.unitId === unit.id ? (
                        <input className="input w-24" value={editing.name}
                          onChange={(e) => setEditing((p) => p && ({ ...p, name: e.target.value }))} />
                      ) : unit.name}
                    </td>
                    <td className="table-td">
                      {editing?.unitId === unit.id ? (
                        <input className="input w-24" type="number" value={editing.price}
                          onChange={(e) => setEditing((p) => p && ({ ...p, price: e.target.value }))} />
                      ) : `฿${parseFloat(String(unit.base_price)).toLocaleString()}`}
                    </td>
                    <td className="table-td">
                      <Badge label={unit.status} color={statusColor(unit.status)} />
                    </td>
                    <td className="table-td text-right space-x-2">
                      {editing?.unitId === unit.id ? (
                        <>
                          <button onClick={saveUnit} className="text-xs text-green-600 hover:underline">Save</button>
                          <button onClick={() => setEditing(null)} className="text-xs text-gray-400 hover:underline">Cancel</button>
                        </>
                      ) : (
                        <>
                          <button onClick={() => setEditing({ unitId: unit.id, name: unit.name, price: String(unit.base_price) })}
                            className="text-xs text-indigo-600 hover:underline">Edit</button>
                          {unit.status === 'vacant' && (
                            <button onClick={() => deleteUnit(unit.id)} className="text-xs text-red-500 hover:underline">Delete</button>
                          )}
                          {unit.status === 'occupied' && (
                            <Link to={`/contracts?unit_id=${unit.id}`} className="text-xs text-blue-600 hover:underline">Contract</Link>
                          )}
                        </>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ))}
      </div>
    </div>
  );
}
