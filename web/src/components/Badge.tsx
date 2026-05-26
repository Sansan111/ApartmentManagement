type Color = 'green' | 'yellow' | 'red' | 'blue' | 'gray' | 'purple';

const COLORS: Record<Color, string> = {
  green: 'bg-green-100 text-green-800',
  yellow: 'bg-yellow-100 text-yellow-800',
  red: 'bg-red-100 text-red-800',
  blue: 'bg-blue-100 text-blue-800',
  gray: 'bg-gray-100 text-gray-800',
  purple: 'bg-purple-100 text-purple-800',
};

export function Badge({ label, color }: { label: string; color: Color }) {
  return (
    <span className={`inline-flex items-center px-2 py-0.5 rounded text-xs font-medium ${COLORS[color]}`}>
      {label}
    </span>
  );
}

export function statusColor(status: string): Color {
  const map: Record<string, Color> = {
    active: 'green', occupied: 'green', paid: 'green', collected: 'green',
    resolved: 'green', open: 'blue', awaiting_pickup: 'blue', published: 'blue',
    pending_verification: 'yellow', in_progress: 'yellow', draft: 'gray',
    expired_month_to_month: 'yellow', terminated: 'gray', vacant: 'gray',
    void: 'red', rejected: 'red',
  };
  return map[status] ?? 'gray';
}
