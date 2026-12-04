# 05 · AI screening

Screening runs when a tenant submits documents or an owner chooses **Re-run AI**.
The owner always makes the final decision.

## Document inspection comes first

The backend reads each uploaded PDF from private storage and sends its bytes,
document ID, declared type, MIME type, and applicant details to the AI service.
PyMuPDF extracts embedded text from up to six pages. Image pages with little or
no embedded text are transcribed with the configured NVIDIA vision model
(`NVIDIA_NIM_VISION_MODEL`). The extracted or transcribed text is then sent to
the language model (`NVIDIA_NIM_MODEL`) for extraction with a 650-token completion cap. Declared applicant values are compared in code and are left out of this model request. Encrypted, oversized, blank,
or still unreadable PDFs require manual review. Filenames and upload labels
never count as proof. Text review cannot establish signatures, visual layout,
or document authenticity.

The model assesses the requested proof type and extracts
identity, address, date of birth, and income fields. The service checks the
quoted evidence and extracted fields against the PDF text, then compares name, address,
and date of birth with the information supplied on the application. Missing or
conflicting details are sent to the owner for manual review.
Income proofs require a visible name, amount, currency, and income period;
address proofs require a visible name and address; identity proofs require a
name and identifier. Income mismatches over 5% are flagged independently of the
model's consistency judgement. Unknown currencies require manual review.

Each file receives `VERIFIED`, `INCONSISTENT`, `UNREADABLE`, or `PENDING`, with an
explanation and extracted fields. Re-screening replaces stale per-file results.
`VERIFIED` means content and applicant consistency, not established authenticity.
The displayed proof percentage is the fraction of required types that passed.

An unavailable vision API or AI service never grants verification credit.
Documents remain pending/unreadable and require manual review.

## Evidence-based eligibility

Owners set criteria in **Properties → Edit property** or when adding a property. Each screening uses the current settings and stores the individual contributions and rules with the report.

| Criterion | Available points |
| --- | ---: |
| Required category coverage and submitted files against the recorded count (lower fraction) | 10 |
| Fraction of all submitted files that passed content checks | 20 |
| Name matches across the three required proof types, ignoring case | 10 |
| Address and date of birth confirmed on their respective proofs | 5 each |
| Requested occupants fit the room | 5 |
| Owner requests salaried employment (declared status) | 10 |
| Verified monthly income meets the owner's configured rent multiple | 20 |
| Owner requests non-smoking, pet-free, or same/nearby city | 5 each |

The score is earned points divided by available points, rounded to the nearest percent. Disabled preferences are excluded. Nearby cities are designated by the owner using state/city pairs. Unverified documents, missing required evidence and excess occupancy flag the application for manual review independently of its score. Saved reports retain the criteria from their screening run.

The backend uses `CSC_API_KEY` for the Indian state and city directory. The browser requests locations through the authenticated Roomora API.

## Summary and handoff

The result includes a submission receipt with the actual file count, category
count, counts by document type, files that passed proof checks and files needing
manual review. It counts uploaded files rather than PDF pages or distinct proof
types. Missing per-file results remain unverified. The receipt is stored in
`docVerification.extractedFields.submissionReceipt` and shown to both the tenant
and owner. It is rebuilt on re-screening.

The backend builds the summary directly from the submission receipt and screening
checks. This saves a model call and keeps the reported counts and score tied to
the stored results. The application then moves to `OWNER_REVIEW` and notifies the
owner. Documents are locked after submission.

Older scores are shown as **Needs re-screening**. The owner can use **Re-run AI**
to refresh a non-finalised application. Finalised applications cannot be re-run.
