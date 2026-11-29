import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Link, useParams } from 'react-router-dom';
import { api, apiErrorMessage, openPrivateFile } from '../../lib/api';
import { ApplyModal } from './TenantBrowse';
import { Icon } from '../../components/Icon';
import { Badge, ErrorBanner, Spinner, date } from '../../components/ui';
import ProofSubmissionSummary from '../../components/ProofSubmissionSummary';

const STEPS = ['Applied', 'Documents', 'AI screening', 'Owner review', 'Decision'];
function stepReached(i: number, status: string): 'done' | 'current' | 'todo' {
  const reached = [
    true,
    ['SUBMITTED', 'DOCS_PENDING', 'UNDER_AI_REVIEW', 'AI_COMPLETE', 'OWNER_REVIEW', 'APPROVED', 'REJECTED'].includes(status),
    ['UNDER_AI_REVIEW', 'AI_COMPLETE', 'OWNER_REVIEW', 'APPROVED', 'REJECTED'].includes(status),
    ['OWNER_REVIEW', 'APPROVED', 'REJECTED'].includes(status),
    ['APPROVED', 'REJECTED'].includes(status),
  ];
  if (reached[i] && (i === 4 || !reached[i + 1])) return 'current';
  return reached[i] ? 'done' : 'todo';
}

const DOC_TYPES = ['ID_PROOF', 'ADDRESS_PROOF', 'INCOME_PROOF', 'EMPLOYMENT_LETTER', 'BANK_STATEMENT', 'PHOTO', 'OTHER'];
const REQUIRED = ['ID_PROOF', 'ADDRESS_PROOF', 'INCOME_PROOF'];
const MAX_PROOF_COUNT = 10;
const REQUIRED_DETAILS = [
  { type: 'ID_PROOF', label: 'Identity proof', detail: 'Passport, driving licence or government ID', number: '01' },
  { type: 'ADDRESS_PROOF', label: 'Address proof', detail: 'Utility bill, bank statement or rental agreement', number: '02' },
  { type: 'INCOME_PROOF', label: 'Income proof', detail: 'Payslip, tax return or proof of employment', number: '03' },
];
type ApplicationDocument = { id: string; type: string; originalName: string; path: string; mimeType: string; verification: string; extractedData?: { reviewReason?: string } };

export default function TenantApplicationDetail() {
  const { id } = useParams();
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState(false);
  const [docType, setDocType] = useState('ID_PROOF');
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [uploadProgress, setUploadProgress] = useState('');

  const { data, isLoading, error } = useQuery({
    queryKey: ['tenant', 'application', id],
    queryFn: async () => (await api.get(`/tenant/applications/${id}`)).data.data,
    refetchOnWindowFocus: true,
    refetchInterval: (query) => query.state.data?.status === 'UNDER_AI_REVIEW' ? 5_000 : false,
  });

  const proofCount = useMutation({
    mutationFn: async (plannedProofCount: number) => (await api.patch(`/tenant/applications/${id}`, { plannedProofCount })).data,
    onSuccess: async () => {
      setSelectedFiles([]);
      if (fileRef.current) fileRef.current.value = '';
      await qc.invalidateQueries({ queryKey: ['tenant', 'application', id] });
    },
  });
  const upload = useMutation({
    mutationFn: async () => {
      if (!selectedFiles.length) throw new Error('Choose at least one PDF first');
      const uploaded = data?.documents?.length ?? 0;
      const limit = data?.plannedProofCount ?? Math.max(REQUIRED.length, (data?.documents ?? []).filter((doc: ApplicationDocument) => doc.mimeType === 'application/pdf').length);
      if (uploaded + selectedFiles.length > limit) throw new Error(`You can add ${Math.max(0, limit - uploaded)} more files. Increase your proof count or select fewer files.`);
      for (let index = 0; index < selectedFiles.length; index++) {
        const file = selectedFiles[index];
        setUploadProgress(`Uploading ${index + 1} of ${selectedFiles.length}…`);
        const fd = new FormData();
        fd.append('file', file);
        fd.append('type', docType);
        await api.post(`/tenant/applications/${id}/documents`, fd);
        // Keep failed and unattempted files selected if a batch only partly uploads.
        setSelectedFiles((current) => current.filter((item) => item !== file));
      }
    },
    onSuccess: () => {
      if (fileRef.current) fileRef.current.value = '';
      setSelectedFiles([]);
    },
    onSettled: async () => {
      setUploadProgress('');
      await qc.invalidateQueries({ queryKey: ['tenant', 'application', id] });
    },
  });
  const removeDoc = useMutation({
    mutationFn: async (docId: string) => (await api.delete(`/tenant/applications/${id}/documents/${docId}`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'application', id] }),
  });
  const submit = useMutation({
    mutationFn: async () => (await api.post(`/tenant/applications/${id}/submit`)).data,
    // Screening may continue on the server after the HTTP request times out.
    onSettled: () => qc.invalidateQueries({ queryKey: ['tenant', 'application', id] }),
  });
  const withdraw = useMutation({
    mutationFn: async () => (await api.post(`/tenant/applications/${id}/withdraw`)).data,
    onSuccess: () => qc.invalidateQueries({ queryKey: ['tenant', 'application', id] }),
  });

  if (isLoading) return <Spinner label="Loading application…" />;
  if (error) return <ErrorBanner message={apiErrorMessage(error)} />;
  if (!data) return null;

  const provided: string[] = data.documents.filter((d: ApplicationDocument) => d.mimeType === 'application/pdf').map((d: ApplicationDocument) => d.type);
  const missing = REQUIRED.filter((r) => !provided.includes(r));
  const canEdit = ['DOCS_PENDING', 'SUBMITTED'].includes(data.status);
  const elig = data.eligibility;
  const scored = ['Evidence-based criteria match', 'Property criteria match'].includes(elig?.scoreLabel);
  const docv = data.docVerification;
  const documents: ApplicationDocument[] = data.documents;
  const plannedCount = data.plannedProofCount ?? Math.max(REQUIRED.length, provided.length);
  const remainingCount = Math.max(0, plannedCount - provided.length);
  const documentChangesPending = upload.isPending || removeDoc.isPending || proofCount.isPending || submit.isPending;
  const statusLabel = data.status.replaceAll('_', ' ').toLowerCase();
  const currentStep = STEPS.findIndex((_, i) => stepReached(i, data.status) === 'current');
  const progress = Math.round(((currentStep + 1) / STEPS.length) * 100);

  return (
    <div className="mx-auto max-w-[1400px] pb-12">
      <nav aria-label="Breadcrumb" className="mb-5 flex items-center gap-2 text-sm text-ink-400">
        <Link to="/tenant/applications" className="transition-colors hover:text-brand-700">My applications</Link>
        <Icon name="chevronRight" size={14} />
        <span className="font-medium text-ink-700">Application details</span>
      </nav>

      <header className="relative overflow-hidden rounded-[28px] bg-[#203d2c] px-6 py-7 text-white shadow-[0_18px_45px_-28px_rgba(30,55,38,.75)] sm:px-9 sm:py-9">
        <div className="pointer-events-none absolute -right-16 -top-28 h-80 w-80 rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-2 -top-10 h-64 w-64 rounded-full border border-white/10" />
        <div className="relative grid gap-8 lg:grid-cols-[minmax(0,1fr)_260px] lg:items-end">
          <div>
            <div className="mb-5 flex flex-wrap items-center gap-3">
              <span className="text-[11px] font-bold uppercase tracking-[0.22em] text-[#c7ddbd]">Rental application</span>
              <span className="h-1 w-1 rounded-full bg-[#b7d89a]" />
              <span className="text-xs text-white/65">Applied {date(data.createdAt)}</span>
            </div>
            <h1 className="font-display text-3xl font-semibold leading-tight tracking-tight sm:text-4xl lg:text-[42px]">
              {data.room.property.name}
            </h1>
            <p className="mt-2 text-base text-white/70">{data.room.name} <span className="mx-2 text-white/30">/</span> Your application journey</p>
            <div className="mt-6 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1.5 text-sm font-medium backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-[#b8df8c]" />
              {statusLabel.charAt(0).toUpperCase() + statusLabel.slice(1)}
            </div>
          </div>
          <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-sm">
            <p className="text-[11px] font-bold uppercase tracking-[0.17em] text-[#c7ddbd]">{canEdit ? 'Your next step' : 'Application progress'}</p>
            <p className="mt-3 font-display text-2xl font-semibold leading-tight">{canEdit ? (missing.length || remainingCount ? 'Complete your documents' : 'Ready for screening') : STEPS[currentStep]}</p>
            <p className="mt-2 text-sm leading-relaxed text-white/70">
              {canEdit ? (missing.length ? `${REQUIRED.length - missing.length} of ${REQUIRED.length} required proofs uploaded` : `${provided.length} of ${plannedCount} proofs uploaded.`) : `Step ${currentStep + 1} of ${STEPS.length} in your application`}
            </p>
            <div className="mt-5 h-1.5 overflow-hidden rounded-full bg-white/20">
              <div className="h-full rounded-full bg-[#b8df8c] transition-all" style={{ width: `${canEdit ? Math.min(100, (provided.length / plannedCount) * 100) : progress}%` }} />
            </div>
          </div>
        </div>
      </header>

      {canEdit && <button className="btn-secondary mt-5" type="button" onClick={() => setEditing(true)}>Edit application details</button>}
      {editing && canEdit && <ApplyModal room={data.room} application={data} onClose={() => setEditing(false)} onApplied={() => { setEditing(false); void qc.invalidateQueries({ queryKey: ['tenant', 'application', id] }); }} />}
      {['OWNER_REVIEW', 'AI_COMPLETE'].includes(data.status) && <div className="mt-5">
        <button type="button" className="btn-danger-quiet" disabled={withdraw.isPending} onClick={() => { if (window.confirm('Withdraw this application? The owner will no longer be able to approve it.')) withdraw.mutate(); }}>Withdraw application</button>
        {withdraw.error && <ErrorBanner message={apiErrorMessage(withdraw.error)} />}
      </div>}
      <div className="mt-5 overflow-x-auto rounded-2xl border border-[#e1e8dc] bg-white px-5 py-5 shadow-[0_8px_30px_-22px_rgba(31,56,39,.35)] sm:px-7">
        <ol className="grid min-w-[590px] grid-cols-5 gap-2" aria-label="Application progress">
          {STEPS.map((step, i) => {
            const state = stepReached(i, data.status);
            return (
              <li key={step} aria-current={state === 'current' ? 'step' : undefined} className="relative flex items-center gap-2.5">
                <span className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm font-semibold ${state === 'done' ? 'bg-[#e8f5e9] text-[#3e7951]' : state === 'current' ? 'bg-[#4f8c3b] text-white shadow-[0_0_0_4px_#edf5e8]' : 'bg-[#f1f3ef] text-[#96a398]'}`}>
                  {state === 'done' ? <Icon name="check" size={16} /> : String(i + 1).padStart(2, '0')}
                </span>
                <span className={`text-xs font-semibold sm:text-sm ${state === 'current' ? 'text-[#244c32]' : state === 'done' ? 'text-[#51745a]' : 'text-ink-400'}`}>{step}</span>
                {i < STEPS.length - 1 && <span className="absolute -right-1 top-1/2 hidden h-px w-5 bg-[#dfe7dd] xl:block" />}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="mt-8 grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_360px]">
        <section aria-labelledby="documents-heading" className="min-w-0">
          <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
            <div>
              <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-[#6b8a69]">Step 02 / Documents</p>
              <h2 id="documents-heading" className="mt-1 font-display text-[27px] font-semibold tracking-tight text-[#203d2c]">Your documents</h2>
              <p className="mt-1 text-sm text-ink-500">Include identity, address and income proof. Add extra supporting PDFs when needed.</p>
            </div>
            <span className="rounded-full bg-[#eaf3e6] px-3 py-1.5 text-xs font-semibold text-[#376a3b]">{REQUIRED.length - missing.length} of {REQUIRED.length} complete</span>
          </div>

          <div className="overflow-hidden rounded-[22px] border border-[#e0e8dc] bg-white shadow-[0_12px_34px_-26px_rgba(31,56,39,.5)]">
            {REQUIRED_DETAILS.map(({ type, label, detail, number }) => {
              const uploaded = documents.filter((d) => d.type === type && d.mimeType === 'application/pdf');
              return (
                <div key={type} className="flex flex-wrap items-center gap-3 border-b border-[#edf1eb] px-5 py-5 sm:flex-nowrap sm:gap-4 sm:px-6">
                  <span className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${uploaded.length ? 'bg-[#e9f4e5] text-[#477d42]' : 'bg-[#f4f5f0] text-[#a0aa9a]'}`}>
                    {uploaded.length ? <Icon name="check" size={20} /> : <Icon name="file" size={20} />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="font-semibold text-[#263c2e]">{label}</h3>
                      <span className="text-xs text-[#a2ada0]">{number}</span>
                    </div>
                    <p className="mt-0.5 text-xs leading-relaxed text-ink-400">{uploaded.length ? uploaded.map((d) => d.originalName).join(', ') : detail}</p>
                  </div>
                  <span className={`ml-14 rounded-full px-3 py-1 text-xs font-semibold sm:ml-0 ${uploaded.length ? 'bg-[#e9f4e5] text-[#3e7948]' : 'bg-[#fff6e9] text-[#a8752e]'}`}>
                    {uploaded.length ? 'Uploaded' : 'Needed'}
                  </span>
                </div>
              );
            })}
            <div className="bg-[#f8faf6] px-5 py-3 text-xs text-ink-500 sm:px-6">
              {missing.length ? `${missing.length} required ${missing.length === 1 ? 'proof type' : 'proof types'} still needed.` : canEdit && remainingCount > 0 ? `Required proof types complete. Add ${remainingCount} more ${remainingCount === 1 ? 'file' : 'files'} to reach your selected total.` : canEdit ? 'Your selected proofs are ready for screening.' : 'All required proof types have been uploaded.'}
            </div>
          </div>

          {documents.length > 0 && (
            <div className="mt-6">
              <div className="mb-3 flex items-center justify-between">
                <h3 className="font-display text-lg font-semibold text-[#203d2c]">Uploaded files</h3>
                <span className="text-xs text-ink-400">{documents.length} {documents.length === 1 ? 'file' : 'files'}</span>
              </div>
              <ul className="divide-y divide-[#edf1eb] overflow-hidden rounded-2xl border border-[#e0e8dc] bg-white">
                {documents.map((d) => (
                  <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5 sm:flex-nowrap">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#f0f5ed] text-[#55804d]"><Icon name="file" size={17} /></span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-ink-800">{d.originalName}</p>
                      <p className="mt-0.5 text-xs text-ink-400">{d.type.replaceAll('_', ' ')}</p>
                      {d.extractedData?.reviewReason && <p className="mt-1 text-xs text-ink-500">{d.extractedData.reviewReason}</p>}
                    </div>
                    <div className="ml-12 flex items-center gap-2 sm:ml-0">
                      <Badge>{d.verification}</Badge>
                      <button type="button" className="btn-secondary btn-sm" onClick={() => void openPrivateFile(d.path)}>View</button>
                      {canEdit && <button type="button" className="btn-ghost btn-sm text-rose-600" onClick={() => removeDoc.mutate(d.id)} disabled={documentChangesPending}>Remove</button>}
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {removeDoc.error && <div className="mt-3"><ErrorBanner message={apiErrorMessage(removeDoc.error)} /></div>}
        </section>

        <aside className="lg:sticky lg:top-6">
          {canEdit && (
            <div className="overflow-hidden rounded-[22px] border border-[#dce7d8] bg-white shadow-[0_12px_34px_-26px_rgba(31,56,39,.5)]">
              <div className="border-b border-[#e9eee5] bg-[#f1f7ed] px-6 py-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-[#4b7f45] shadow-sm"><Icon name="plus" size={20} /></span>
                <h2 className="mt-4 font-display text-xl font-semibold text-[#203d2c]">Add your proofs</h2>
                <p className="mt-1 text-sm leading-relaxed text-ink-500">Choose your total, then upload one or more PDFs for each proof type.</p>
              </div>
              <div className="space-y-4 p-6">
                <div className="rounded-xl border border-[#dce7d8] bg-[#f7faf4] p-4">
                  <label htmlFor="application-proof-count" className="block text-sm font-semibold text-[#365d3c]">How many proofs will you submit?</label>
                  <select id="application-proof-count" className="input mt-2 w-full" value={plannedCount} disabled={documentChangesPending} onChange={(event) => proofCount.mutate(Number(event.target.value))} aria-describedby="proof-count-help">
                    {Array.from({ length: MAX_PROOF_COUNT - REQUIRED.length + 1 }, (_, index) => index + REQUIRED.length).map((count) => <option key={count} value={count} disabled={count < documents.length}>{count} proof files</option>)}
                    {plannedCount > MAX_PROOF_COUNT && <option value={plannedCount}>{plannedCount} existing proof files</option>}
                  </select>
                  <p id="proof-count-help" className="mt-2 text-xs leading-relaxed text-ink-500">Choose 3–10 files in total, including at least one identity, address and income proof. Multiple files may support the same proof type.</p>
                  <p className="mt-3 text-sm font-semibold text-[#365d3c]" role="status">{provided.length} of {plannedCount} uploaded · {remainingCount} remaining</p>
                  {proofCount.error && <div className="mt-2"><ErrorBanner message={apiErrorMessage(proofCount.error)} /></div>}
                </div>
                <label className="block text-xs font-semibold text-[#425747]" htmlFor="application-document-type">Document type</label>
                <select id="application-document-type" className="input -mt-2 w-full" value={docType} disabled={documentChangesPending} onChange={(e) => setDocType(e.target.value)}>
                  {DOC_TYPES.map((t) => <option key={t} value={t}>{t.replaceAll('_', ' ')}</option>)}
                </select>
                <label htmlFor="application-document-file" className="flex min-h-[116px] cursor-pointer flex-col items-center justify-center rounded-xl border border-dashed border-[#a8c3a0] bg-[#fafcf8] px-4 py-4 text-center transition-colors hover:bg-[#f0f7eb]">
                  <Icon name="file" size={23} className="mb-2 text-[#648c5d]" />
                  <span className="max-w-full truncate text-sm font-semibold text-[#365d3c]">{selectedFiles.length ? `${selectedFiles.length} PDF ${selectedFiles.length === 1 ? 'file selected' : 'files selected'}` : 'Choose PDF files to upload'}</span>
                  <span className="mt-1 text-xs text-ink-400">Select multiple PDFs of the proof type above</span>
                </label>
                <input id="application-document-file" ref={fileRef} type="file" multiple accept="application/pdf,.pdf" className="sr-only" disabled={documentChangesPending || remainingCount === 0} onChange={(e) => { setSelectedFiles(Array.from(e.target.files ?? [])); upload.reset(); }} />
                {selectedFiles.length > 0 && <ul className="max-h-32 space-y-1 overflow-y-auto text-xs text-ink-600" aria-label="Selected PDF files">{selectedFiles.map((file, index) => <li key={`${file.name}-${index}`} className="break-all">{index + 1}. {file.name}</li>)}</ul>}
                <button type="button" className="btn-primary w-full justify-center" onClick={() => upload.mutate()} disabled={documentChangesPending || !selectedFiles.length || remainingCount === 0}>
                  {upload.isPending ? uploadProgress || 'Uploading…' : selectedFiles.length ? `Upload ${selectedFiles.length} ${selectedFiles.length === 1 ? 'proof' : 'proofs'}` : 'Upload proofs'} <Icon name="arrowUpRight" size={16} />
                </button>
                {upload.error && <ErrorBanner message={apiErrorMessage(upload.error)} />}
              </div>
            </div>
          )}

          {canEdit && (
            <div className="mt-4 rounded-[22px] border border-[#e0e8dc] bg-white p-6">
              <p className="text-[11px] font-bold uppercase tracking-[0.18em] text-[#6b8a69]">When you’re ready</p>
              <h3 className="mt-2 font-display text-lg font-semibold text-[#203d2c]">Send for screening</h3>
              <p className="mt-1 text-sm leading-relaxed text-ink-500">Your application moves to review when your selected proof count is complete and all three required proof types are included.</p>
              <button type="button" className="btn-primary mt-5 w-full justify-center" onClick={() => submit.mutate()} disabled={documentChangesPending || missing.length > 0 || remainingCount > 0} title={missing.length > 0 || remainingCount > 0 ? 'Upload your selected proofs and include all required proof types first' : ''}>
                <Icon name="sparkles" size={16} /> {submit.isPending ? 'Submitting…' : 'Submit for AI screening'}
              </button>
              {submit.error && <div className="mt-3"><ErrorBanner message={apiErrorMessage(submit.error)} /></div>}
            </div>
          )}

          {canEdit && <button type="button" className="mt-5 w-full py-2 text-center text-sm font-medium text-ink-400 transition-colors hover:text-rose-600" onClick={() => withdraw.mutate()} disabled={withdraw.isPending || documentChangesPending}>{withdraw.isPending ? 'Withdrawing…' : 'Withdraw application'}</button>}
          {withdraw.error && <div className="mt-3"><ErrorBanner message={apiErrorMessage(withdraw.error)} /></div>}
        </aside>
      </div>

      {(elig || docv) && (
        <section className="mt-9" aria-labelledby="screening-heading">
          <h2 id="screening-heading" className="font-display text-2xl font-semibold text-[#203d2c]">AI screening</h2>
          <p className="mb-4 mt-1 text-sm text-ink-500">Advisory only: the owner reviews these and makes the final decision.</p>
          <div className="space-y-4 rounded-[22px] border border-[#e0e8dc] bg-white p-6">
            <ProofSubmissionSummary documents={documents} receipt={docv?.extractedFields?.submissionReceipt} />
            {data.summary?.summary && <div><h3 className="text-sm font-semibold text-[#203d2c]">Screening summary</h3><p className="mt-2 text-sm leading-relaxed text-ink-600">{data.summary.summary}</p></div>}
            {elig && (
              <div>
                <div className="flex items-center gap-2">
                  <span className="font-display text-2xl font-semibold text-violet-700">{scored ? `${elig.score}%` : 'Needs re-screening'}</span>
                  <span className="text-xs text-ink-500">{scored ? elig.scoreLabel : 'The owner needs to re-run document screening.'}</span>
                </div>
                {elig.scoreLabel === 'Property criteria match' && <details className="mt-3 text-sm">
                  <summary className="cursor-pointer font-semibold">Score breakdown</summary>
                  <ul className="mt-2 space-y-1">{elig.reasons.map((reason: string) => <li key={reason}>{reason}</li>)}</ul>
                </details>}
                {scored && elig.warnings?.length > 0 && (
                  <ul className="mt-2 space-y-1 text-sm text-amber-600">
                    {elig.warnings.map((w: string, i: number) => (
                      <li key={i} className="flex gap-1.5">
                        <span className="mt-1.5 h-1 w-1 shrink-0 rounded-full bg-current" />
                        {w}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
            {docv && scored && (
              <p className="flex flex-wrap items-center gap-2 text-sm text-ink-700">
                Documents: <Badge>{docv.overallStatus}</Badge>
                <span className="text-ink-500">{docv.source === 'RULE_BASED_FALLBACK' ? 'Content inspection unavailable; manual review required' : `proof checks passed ${docv.consistencyScore}%`}</span>
              </p>
            )}
          </div>
        </section>
      )}

      {data.status === 'APPROVED' && data.assignment && (
        <div className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
          <Icon name="check" size={16} className="mt-0.5" />
          Approved: you've been assigned to this room. See your dashboard for lease and rent details.
        </div>
      )}
      {data.status === 'REJECTED' && (
        <div className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700">
          <Icon name="x" size={16} className="mt-0.5" />
          This application was not approved.
          {data.decisionReason && ` Reason: ${data.decisionReason}`}
        </div>
      )}
    </div>
  );
}
