import { useState } from 'react';
import { LocationFields, type Place } from './LocationFields';
import { Field } from './ui';

export type Rules = { salaried: boolean; incomeMultiple: number; nonSmoking: boolean; petFree: boolean; localPreference: boolean; nearby: Place[] };
export const emptyRules: Rules = { salaried: false, incomeMultiple: 0, nonSmoking: false, petFree: false, localPreference: false, nearby: [] };
export function ScreeningRules({ value, onChange }: { value: Rules; onChange: (rules: Rules) => void }) {
  const preferencePoints = (value.salaried ? 10 : 0) + (value.incomeMultiple > 0 ? 20 : 0) + (value.nonSmoking ? 5 : 0) + (value.petFree ? 5 : 0) + (value.localPreference ? 5 : 0);
  const totalPossible = 55 + preferencePoints;
  const [place, setPlace] = useState<Place>({ state: '', city: '' });
  return <fieldset className="space-y-3 rounded-lg border border-slate-200 p-4">
    <legend className="px-2 font-semibold">Application screening criteria</legend>
    <p className="text-sm text-ink-600">The score compares an application with your selected criteria. Each row below shows the maximum points available. The percentage is points earned divided by all enabled points.</p>
    <div className="rounded-lg bg-brand-50 p-3 text-sm text-ink-700">
      <strong>{totalPossible} possible points</strong> · {55} base points plus {preferencePoints} from enabled criteria.
      <p className="mt-1 text-xs">Files and occupancy: 35 points. Matching name, address and birth date on proofs: 20 points.</p>
    </div>
    <Field label="Minimum verified monthly income · 20 points">
      <input type="number" className="input" min="0" max="20" step="0.1" required={value.incomeMultiple > 0} value={value.incomeMultiple || ''} placeholder="No minimum"
        onChange={e => onChange({ ...value, incomeMultiple: e.target.value === '' ? 0 : Number(e.target.value) })} />
    </Field>
    {([['salaried','Salaried applicant · 10 points'],['nonSmoking','Non-smoker · 5 points'],['petFree','No pets · 5 points'],['localPreference','Same or nearby city · 5 points']] as const).map(([key,label]) =>
      <label key={key} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={value[key]} onChange={e => onChange({ ...value, [key]: e.target.checked })}/>{label}</label>)}
    {value.localPreference && <div className="space-y-2">
      <p className="text-xs text-ink-600">The property’s own city qualifies. Add any other cities you consider nearby.</p>
      <LocationFields value={place} onChange={setPlace} />
      <button type="button" className="btn-secondary btn-sm" disabled={!place.city || value.nearby.some(p => p.city === place.city && p.state === place.state)} onClick={() => {
        onChange({ ...value, nearby: [...value.nearby, place] }); setPlace({ state: '', city: '' });
      }}>Add nearby city</button>
      {value.nearby.map((p,i) => <button key={p.state+p.city} type="button" className="btn-ghost btn-sm" aria-label={'Remove '+p.city} onClick={() => onChange({ ...value, nearby: value.nearby.filter((_, index) => index !== i) })}>{p.city}, {p.state} ×</button>)}
    </div>}
  </fieldset>;
}
