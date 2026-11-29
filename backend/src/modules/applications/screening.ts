import type { DocVerificationResponse, EligibilityResponse } from '../../lib/aiClient';
import { screeningRulesSchema } from '../properties/properties.schema';
import { REQUIRED_DOCUMENTS } from './applications.schema';
import { proofSubmissionReceipt } from './proofSubmission';

type ApplicationFacts = {
  occupants: number; smoker: boolean; hasPets: boolean; employmentStatus: string | null;
  currentCity: string | null; currentState: string | null; plannedProofCount: number | null;
  documents: { id: string; type: string }[];
};
type RoomFacts = {
  monthlyRent: number; capacity: number; roommatesLimit: number;
  property: { screeningRules: unknown; city: string; state: string | null; country: string };
};
const normalized = (value: string | null) => value?.normalize('NFKC').trim().toLowerCase() || '';

export function assessEligibility(app: ApplicationFacts, room: RoomFacts, review: DocVerificationResponse): EligibilityResponse {
  const parsed = screeningRulesSchema.safeParse(room.property.screeningRules);
  const rules = parsed.success ? parsed.data : undefined;
  const files = app.documents;
  const results = files.map(file => review.documentResults?.find(r => r.id === file.id && r.type === file.type));
  const verified = results.filter(r => r?.status === 'VERIFIED');
  const receipt = proofSubmissionReceipt(files, review.documentResults ?? []);
  const missing = REQUIRED_DOCUMENTS.filter(type => !verified.some(r => r?.type === type));
  const target = Math.max(REQUIRED_DOCUMENTS.length, app.plannedProofCount ?? 0);
  const rows: { label: string; earned: number; possible: number }[] = [];
  const add = (label: string, possible: number, fraction: number) => {
    rows.push({ label, possible, earned: Math.round(possible * Math.min(1, fraction) * 100) / 100 });
  };
  const covered = REQUIRED_DOCUMENTS.filter(type => files.some(file => file.type === type)).length;
  add(`Proofs submitted (${files.length}/${target} files, ${covered}/3 required categories)`, 10,
    Math.min(files.length / target, covered / REQUIRED_DOCUMENTS.length));
  add(`File checks (${receipt.verifiedCount}/${files.length} verified)`, 20, receipt.verifiedCount / Math.max(1, files.length));
  const names = REQUIRED_DOCUMENTS.filter(type => verified.some(r => r?.type === type && r.fieldChecks?.name === 'MATCH'));
  const address = verified.some(r => r?.type === 'ADDRESS_PROOF' && r.fieldChecks?.address === 'MATCH');
  const dob = verified.some(r => r?.type === 'ID_PROOF' && r.fieldChecks?.dateOfBirth === 'MATCH');
  add('Name matches on required proofs', 10, names.length / REQUIRED_DOCUMENTS.length);
  add('Address matches address proof', 5, Number(address));
  add('Birth date matches identity proof', 5, Number(dob));
  const fits = app.occupants <= Math.min(room.capacity, room.roommatesLimit);
  add('Occupants fit the room', 5, Number(fits));
  if (rules?.salaried) {
    add('Salaried employment (as declared)', 10, Number(/^(salaried|salaried full[- ]time|salaried part[- ]time)$/i.test(app.employmentStatus?.trim() ?? '')));
  }
  if (rules?.incomeMultiple && room.monthlyRent > 0) {
    const minimumPaise = Math.round(rules.incomeMultiple * room.monthlyRent * 100);
    const meets = verified.some(r => r?.type === 'INCOME_PROOF' && Number(r.extractedFields.monthlyIncome) > 0 &&
      Math.round(Number(r.extractedFields.monthlyIncome) * 100) >= minimumPaise);
    add(`Verified monthly income at least ${rules.incomeMultiple}× rent`, 20, Number(meets));
  }
  if (rules?.nonSmoking) add('Non-smoking preference (as declared)', 5, Number(!app.smoker));
  if (rules?.petFree) add('Pet-free preference (as declared)', 5, Number(!app.hasPets));
  if (rules?.localPreference) {
    const locations = [room.property, ...rules.nearby];
    const nearby = normalized(room.property.country) === 'india' && locations.some(place =>
      !!app.currentState && !!app.currentCity && normalized(place.state) === normalized(app.currentState) && normalized(place.city) === normalized(app.currentCity));
    add('Current city matches the property or an owner-listed nearby city (as declared)', 5, Number(nearby));
  }
  const earned = rows.reduce((sum, row) => sum + row.earned, 0);
  const possible = rows.reduce((sum, row) => sum + row.possible, 0);
  const score = Math.round(100 * earned / possible);
  const warnings = results.flatMap((r, i) => r?.status === 'VERIFIED' ? [] : [files[i].type + ': ' + (r?.reason || 'No verification result.')]);
  const needsReview = !!missing.length || !address || !dob || names.length < REQUIRED_DOCUMENTS.length || receipt.needsReviewCount > 0 || !fits;
  if (needsReview) warnings.push('Owner review needed for incomplete evidence or occupancy.');
  return {
    source: 'RULE_BASED_FALLBACK', score, scoreLabel: 'Property criteria match',
    recommendation: needsReview ? 'REVIEW' : score >= 78 ? 'STRONG' : score >= 60 ? 'MODERATE' : 'WEAK',
    reasons: [...rows.map(r => `${r.label} — ${r.earned}/${r.possible} points`), `Total: ${Number(earned.toFixed(2))}/${possible} points (${score}%).`],
    warnings, missingRequirements: missing, raw: { rows, earned, possible, rules: rules ?? {} },
  };
}
