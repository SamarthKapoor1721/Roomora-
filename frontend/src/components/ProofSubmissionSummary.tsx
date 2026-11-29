type Proof = { id: string; type: string; verification: string };
type Receipt = { fileCount: number; typeCount: number; byType: Record<string, number>; verifiedCount: number; needsReviewCount: number };

const labels: Record<string, string> = {
  ID_PROOF: 'Identity proof', ADDRESS_PROOF: 'Address proof', INCOME_PROOF: 'Income proof',
  EMPLOYMENT_LETTER: 'Employment letter', BANK_STATEMENT: 'Bank statement', PHOTO: 'Photo', OTHER: 'Other proof',
};

export default function ProofSubmissionSummary({ documents, receipt }: { documents: Proof[]; receipt?: Receipt }) {
  const byType = receipt?.byType ?? documents.reduce<Record<string, number>>((counts, doc) => {
    counts[doc.type] = (counts[doc.type] ?? 0) + 1;
    return counts;
  }, {});
  const fileCount = receipt?.fileCount ?? documents.length;
  const verifiedCount = receipt?.verifiedCount ?? documents.filter((d) => d.verification === 'VERIFIED').length;
  const needsReviewCount = receipt?.needsReviewCount ?? fileCount - verifiedCount;
  return <section aria-label="Submitted proof counts" className="rounded-2xl border border-[#dce7d8] bg-[#f5f8f1] p-5">
    <p className="text-[11px] font-bold uppercase tracking-[0.16em] text-[#58744e]">Proofs submitted for screening</p>
    <div className="mt-3 grid grid-cols-2 gap-4 sm:grid-cols-4">
      {[['Files submitted', fileCount], ['Proof categories', receipt?.typeCount ?? Object.keys(byType).length], ['Passed proof checks', verifiedCount], ['Need manual review', needsReviewCount]].map(([label, count]) => <div key={label}><p className="font-display text-2xl font-semibold tabular-nums text-[#203d2c]">{count}</p><p className="mt-1 text-xs text-ink-500">{label}</p></div>)}
    </div>
    <ul className="mt-4 flex flex-wrap gap-2" aria-label="Submitted proofs by category">
      {Object.entries(byType).map(([type, count]) => <li key={type} className="rounded-lg border border-[#dce7d8] bg-white px-3 py-1.5 text-xs text-[#425b3d]">{labels[type] ?? type.replaceAll('_', ' ')} <strong className="ml-1">{count}</strong></li>)}
    </ul>
    <p className="mt-3 text-xs leading-relaxed text-ink-500">Counts refer to uploaded files, not PDF pages. Submitting a proof does not mean it passed verification.</p>
  </section>;
}
