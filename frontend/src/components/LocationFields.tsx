import { useQuery } from '@tanstack/react-query';
import { api } from '../lib/api';
import { Field } from './ui';

export interface Place { state: string; city: string }
type Row = { name: string; iso2?: string };
const lookup = async (path: string): Promise<Row[]> => (await api.get('/locations/states' + path)).data.data;

export function LocationFields({ value, onChange, required = false }: {
  value: Place; onChange: (place: Place) => void; required?: boolean;
}) {
  const states = useQuery({ queryKey: ['indian-states'], queryFn: () => lookup(''), staleTime: 86400000 });
  const code = states.data?.find(row => row.name === value.state)?.iso2;
  const cities = useQuery({ queryKey: ['indian-cities', code], enabled: !!code,
    queryFn: () => lookup('/' + code + '/cities'), staleTime: 86400000 });
  const options = (rows: Row[] = [], saved: string) => [...new Set([...rows.map(r => r.name), ...(saved ? [saved] : [])])].map(n => <option key={n}>{n}</option>);
  return <div className="grid gap-3 sm:grid-cols-2">
    <Field label="State or union territory"><select className="input" required={required} value={value.state}
      onChange={e => onChange({ state: e.target.value, city: '' })}>
      <option value="">{states.isLoading ? 'Loading states…' : 'Select state'}</option>{options(states.data, value.state)}
    </select></Field>
    <Field label="City"><select className="input" required={required} value={value.city}
      onChange={e => onChange({ ...value, city: e.target.value })}>
      <option value="">{cities.isLoading ? 'Loading cities…' : code ? 'Select city' : 'Select a state first'}</option>{options(cities.data, value.city)}
    </select></Field>
    {(states.isError || cities.isError) && <button type="button" className="btn-secondary" onClick={() => states.isError ? states.refetch() : cities.refetch()}>Location list unavailable · Retry</button>}
  </div>;
}
