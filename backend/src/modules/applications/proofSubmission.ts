const LABELS: Record<string, string> = {
  ID_PROOF: 'identity', ADDRESS_PROOF: 'address', INCOME_PROOF: 'income',
  EMPLOYMENT_LETTER: 'employment', BANK_STATEMENT: 'bank statement', PHOTO: 'photo', OTHER: 'other',
};

/** Counts uploaded files, not pages or inferred proof types. Missing results stay unverified. */
export function proofSubmissionReceipt(
  documents: Array<{ id: string; type: string }>,
  results: Array<{ id: string; type: string; status: string }>,
) {
  const byType: Record<string, number> = {};
  let verifiedCount = 0;
  for (const document of documents) {
    byType[document.type] = (byType[document.type] ?? 0) + 1;
    if (results.some((result) => result.id === document.id && result.type === document.type && result.status === 'VERIFIED')) verifiedCount++;
  }
  const fileCount = documents.length;
  const typeCount = Object.keys(byType).length;
  const needsReviewCount = fileCount - verifiedCount;
  const breakdown = Object.entries(byType).map(([type, count]) => `${count} ${LABELS[type] ?? type.toLowerCase().replaceAll('_', ' ')} ${count === 1 ? 'file' : 'files'}`).join(', ');
  const description = `Submitted ${fileCount} proof ${fileCount === 1 ? 'file' : 'files'} across ${typeCount} ${typeCount === 1 ? 'category' : 'categories'}${breakdown ? `: ${breakdown}` : ''}. ${verifiedCount} ${verifiedCount === 1 ? 'file' : 'files'} passed proof checks; ${needsReviewCount} ${needsReviewCount === 1 ? 'file needs' : 'files need'} manual review.`;
  return { fileCount, typeCount, byType, verifiedCount, needsReviewCount, description };
}
