import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Database,
  FilePlus2,
  FileText,
  History,
  Info,
  Link2,
  Receipt,
  Scale,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { CaseDetailResponse, FieldCheck } from '../types';
import {
  ConfidenceBadge,
  EdgeTypeBadge,
  LifecycleBadge,
  RecommendationBadge,
} from './Badges';

interface Props {
  detail: CaseDetailResponse | null;
  loading: boolean;
  error: string | null;
  submittingAction: boolean;
  onSelectClaim: (claimId: string) => void;
  onAddEvidence: (claimId: string) => Promise<void>;
  onSubmitReview: (
    claimId: string,
    action: 'APPROVE' | 'OVERRIDE' | 'REQUEST_EVIDENCE',
    expectedRevision: number,
    reason: string
  ) => Promise<void>;
  onClose?: () => void;
}

const FieldStatusIcon: React.FC<{ status: FieldCheck['status'] }> = ({ status }) => {
  if (status === 'MATCHED') return <CheckCircle2 className="h-4 w-4 text-verified shrink-0" aria-label="Matched" />;
  if (status === 'MISSING') return <AlertCircle className="h-4 w-4 text-review shrink-0" aria-label="Missing" />;
  if (status === 'CONFLICTING') return <AlertCircle className="h-4 w-4 text-alert shrink-0" aria-label="Conflicting" />;
  return <Info className="h-4 w-4 text-muted shrink-0" aria-label="Info" />;
};

export const CaseDetailPanel: React.FC<Props> = ({
  detail,
  loading,
  error,
  submittingAction,
  onSelectClaim,
  onAddEvidence,
  onSubmitReview,
  onClose,
}) => {
  const [reviewReason, setReviewReason] = useState('');
  const [pendingDraft, setPendingDraft] = useState<{
    claimId: string;
    revision: number;
    action: 'APPROVE' | 'OVERRIDE' | 'REQUEST_EVIDENCE';
  } | null>(null);
  const [localError, setLocalError] = useState<string | null>(null);

  const activeClaimId = detail?.claim.claim_id ?? null;
  const activeRevision = detail?.current_assessment?.revision ?? null;

  // Clear any draft review action/reason whenever selected claim or revision changes
  useEffect(() => {
    setPendingDraft(null);
    setReviewReason('');
    setLocalError(null);
  }, [activeClaimId, activeRevision]);

  // Allow Escape to cancel confirmation dialog
  useEffect(() => {
    if (!pendingDraft) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPendingDraft(null);
        setLocalError(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingDraft]);
  if (loading) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-border bg-surface p-8 text-sm text-muted">
        <div className="mb-3 h-6 w-6 animate-spin rounded-full border-2 border-verified border-t-transparent" />
        Loading case evidence records...
      </div>
    );
  }

  if (error) {
    return (
      <div className="rounded-xl border border-alert/30 bg-alert-soft p-6 text-sm text-alert">
        <p className="font-semibold">Unable to load case details</p>
        <p className="mt-1">{error}</p>
      </div>
    );
  }

  if (!detail) {
    return (
      <div className="flex h-full min-h-[360px] flex-col items-center justify-center rounded-xl border border-dashed border-border bg-surface/60 p-8 text-center">
        <Scale className="mb-3 h-8 w-8 text-muted/60" aria-hidden="true" />
        <p className="text-sm font-medium text-ink">Select a claim to inspect evidence</p>
        <p className="mt-1 max-w-xs text-xs text-muted">
          Compare the submitted receipt with the merchant ledger, exact offer clauses, and linked account edges.
        </p>
      </div>
    );
  }

  const { claim, account, matched_transaction: tx, current_assessment: a, related_edges: edges } = detail;

  return (
    <div className="flex flex-col gap-5 rounded-xl border border-border bg-surface p-5 shadow-sm">
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-border pb-4">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="font-mono text-lg font-bold tracking-tight text-ink">{claim.claim_id}</h2>
            <RecommendationBadge value={a?.recommendation ?? null} />
            <ConfidenceBadge value={a?.confidence ?? null} />
            <LifecycleBadge value={a?.lifecycle ?? 'OPEN'} />
          </div>
          <p className="mt-1.5 text-xs text-muted">
            {account.display_label} (<span className="font-mono">{account.account_id}</span>) · Requested reward{' '}
            <span className="font-semibold tabular-nums text-ink">
              PKR {claim.requested_reward_pkr.toLocaleString()}
            </span>
            {a ? ` · Rev ${a.revision}` : ''}
          </p>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border p-1.5 text-muted hover:bg-canvas hover:text-ink lg:hidden"
            aria-label="Close case details"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Assessment summary */}
      {a ? (
        <div
          className={`rounded-lg border p-4 ${
            a.recommendation === 'CLEAR'
              ? 'border-verified/25 bg-verified-soft/60'
              : a.recommendation === 'INELIGIBLE'
              ? 'border-alert/25 bg-alert-soft/60'
              : 'border-review/25 bg-review-soft/60'
          }`}
        >
          <p className="text-xs font-semibold uppercase tracking-wider text-muted">
            Grounded Recommendation Summary
          </p>
          <p className="mt-1.5 text-sm leading-relaxed text-ink">{a.summary}</p>
          {a.agent_explanation && (
            <div className="mt-2.5 rounded-md border border-verified/25 bg-surface/80 px-3 py-2 text-xs text-ink">
              <span className="font-semibold text-verified">Model Observation (Validated):</span>{' '}
              {a.agent_explanation}
            </div>
          )}
          {a.rejected_notes && a.rejected_notes.length > 0 && (
            <div className="mt-2.5 rounded-md border border-alert/25 bg-alert-soft px-3 py-2 text-[11px] text-alert">
              <span className="font-semibold">Blocked ungrounded model note:</span>{' '}
              {a.rejected_notes.join(' · ')}
            </div>
          )}
          <p className="mt-2 text-xs text-muted">
            <span className="font-semibold text-ink">Confidence reason:</span> {a.confidence_reason}
          </p>
          <p className="mt-1 text-xs text-muted">
            <span className="font-semibold text-ink">Next step:</span> {a.next_step}
          </p>
          {a.requires_human_review && (
            <div className="mt-3 flex items-center gap-2 rounded-md border border-review/30 bg-surface/80 px-3 py-2 text-xs font-medium text-review">
              <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
              Human review required — {a.review_reason}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-lg border border-dashed border-border bg-canvas px-4 py-3 text-xs text-muted">
          This claim has not been investigated yet. Click <span className="font-semibold text-ink">Investigate 30 claims</span> to run verification.
        </div>
      )}

      {/* Side-by-side Receipt vs Merchant Ledger */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
        <div className="rounded-lg border border-border bg-canvas/50 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Receipt className="h-4 w-4 text-muted" aria-hidden="true" />
            Submitted Receipt ({claim.receipt.receipt_id})
          </div>
          <dl className="space-y-1.5 text-xs">
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted">Merchant</dt>
              <dd className="text-right font-medium text-ink">{claim.receipt.raw_merchant_name}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted">Branch ID</dt>
              <dd className={`text-right font-mono ${claim.receipt.branch_id ? 'text-ink' : 'font-semibold text-review'}`}>
                {claim.receipt.branch_id ?? 'MISSING'}
              </dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted">Invoice (raw)</dt>
              <dd className="text-right font-mono text-ink">{claim.receipt.raw_invoice_text}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted">Amount</dt>
              <dd className="text-right font-mono tabular-nums text-ink">{claim.receipt.raw_amount_text}</dd>
            </div>
            <div className="flex justify-between gap-2">
              <dt className="shrink-0 text-muted">Purchase date</dt>
              <dd className="text-right font-mono tabular-nums text-ink">{claim.receipt.declared_purchase_date}</dd>
            </div>
            {claim.receipt.format_variant !== 'standard' && (
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Format note</dt>
                <dd className="text-right font-medium text-review">{claim.receipt.format_variant}</dd>
              </div>
            )}
          </dl>
        </div>

        <div className="rounded-lg border border-border bg-canvas/50 p-3.5">
          <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold text-ink">
            <Database className="h-4 w-4 text-verified" aria-hidden="true" />
            Merchant Ledger {tx ? `(${tx.transaction_id})` : '(No Verified Match)'}
          </div>
          {tx ? (
            <dl className="space-y-1.5 text-xs">
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Merchant</dt>
                <dd className="text-right font-medium text-ink">{tx.merchant_name}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Branch</dt>
                <dd className="text-right font-mono text-ink">
                  {tx.branch_id} · {tx.branch_name}
                </dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Invoice</dt>
                <dd className="text-right font-mono text-ink">{tx.invoice_ref}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Settled amt</dt>
                <dd className="text-right font-mono tabular-nums text-ink">PKR {tx.amount_pkr.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Settled date</dt>
                <dd className="text-right font-mono tabular-nums text-ink">{tx.purchase_date}</dd>
              </div>
              <div className="flex justify-between gap-2">
                <dt className="shrink-0 text-muted">Status</dt>
                <dd className="text-right font-semibold text-verified">{tx.status}</dd>
              </div>
            </dl>
          ) : (
            <p className="text-xs leading-relaxed text-muted">
              No canonical settled transaction matched in the active ledger. Missing branch or unreadable reference prevents reliable confirmation.
            </p>
          )}
        </div>
      </div>

      {/* Contact tokens (explicitly non-PII synthetic) */}
      <div className="rounded-lg border border-border bg-canvas/30 px-3.5 py-2.5 text-xs text-muted">
        <span className="font-semibold text-ink">Synthetic Contact Tokens:</span>{' '}
        Phone <span className="font-mono text-ink">{account.phone_token}</span> · Address{' '}
        <span className="font-mono text-ink">{account.address_token}</span>
        <span className="ml-2 text-verified">(Informational only — zero adverse weight alone)</span>
      </div>

      {/* Deferred evidence action (Phase 3 reinvestigation) */}
      {detail.available_deferred_evidence && (
        <div className="rounded-lg border border-review/35 bg-review-soft/70 p-3.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="min-w-0 flex-1">
              <p className="font-semibold text-review">New Merchant Ledger Update Available</p>
              <p className="mt-0.5 text-muted">
                Release the delayed branch-level confirmation to reinvestigate this claim and any linked invoice collision. Previous revisions are preserved.
              </p>
            </div>
            <button
              type="button"
              disabled={submittingAction}
              onClick={() => void onAddEvidence(claim.claim_id)}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg bg-review px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-amber-800 disabled:opacity-60"
            >
              <FilePlus2 className="h-3.5 w-3.5" aria-hidden="true" />
              {submittingAction ? 'Reinvestigating...' : 'Add merchant evidence'}
            </button>
          </div>
        </div>
      )}

      {/* Before & After Revision Comparison */}
      {detail.assessment_history.length >= 2 && (() => {
        const prev = detail.assessment_history[detail.assessment_history.length - 2];
        const curr = detail.assessment_history[detail.assessment_history.length - 1];
        return (
          <div className="rounded-lg border border-verified/30 bg-verified-soft/40 p-3.5">
            <h3 className="mb-2.5 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-verified">
              <History className="h-3.5 w-3.5" aria-hidden="true" />
              Before &amp; After Decision Comparison
            </h3>
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-md border border-border bg-surface p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-muted">Previous · Rev {prev.revision}</span>
                  <RecommendationBadge value={prev.recommendation} />
                </div>
                <p className="mt-1.5 text-[11px] text-muted">{prev.summary}</p>
                <p className="mt-1 font-mono text-[11px] text-muted">
                  TXN: {prev.matched_transaction_id ?? 'NONE'}
                </p>
              </div>
              <div className="rounded-md border border-verified/40 bg-surface p-3 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono font-bold text-verified">Revised · Rev {curr.revision}</span>
                  <RecommendationBadge value={curr.recommendation} />
                </div>
                <p className="mt-1.5 text-[11px] text-ink">{curr.summary}</p>
                <p className="mt-1 font-mono text-[11px] text-verified">
                  TXN: {curr.matched_transaction_id ?? 'NONE'}
                </p>
              </div>
            </div>
            {detail.evidence_updates.length > 0 && (
              <p className="mt-2 text-[11px] text-muted">
                <strong className="text-ink">Triggering evidence:</strong>{' '}
                {detail.evidence_updates[detail.evidence_updates.length - 1].description}
              </p>
            )}
          </div>
        );
      })()}

      {/* Human Review Center (simulated confirmation workflow) */}
      {a && (a.requires_human_review || detail.review_history.length > 0) && (
        <div className="rounded-lg border border-border bg-canvas/50 p-3.5">
          <div className="flex items-center justify-between gap-2">
            <h3 className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-ink">
              <ShieldCheck className="h-4 w-4 text-verified" aria-hidden="true" />
              Human Review Gate (Simulated)
            </h3>
            <span className="font-mono text-[11px] text-muted">Rev {a.revision}</span>
          </div>
          <p className="mt-1 text-[11px] text-muted">
            Explicit confirmation is required before finalizing any action. No real payouts or external messages are sent.
          </p>

          <div className="mt-3">
            <label htmlFor="review-reason-input" className="block text-[11px] font-medium text-ink">
              Reviewer note / Override reason (required for Override)
            </label>
            <input
              id="review-reason-input"
              type="text"
              value={reviewReason}
              onChange={(e) => {
                setReviewReason(e.target.value);
                setLocalError(null);
              }}
              placeholder="Enter concise rationale grounded in cited records..."
              className="mt-1 w-full rounded-lg border border-border bg-surface px-3 py-1.5 text-xs text-ink placeholder:text-muted focus:border-verified focus:outline-none"
            />
          </div>

          {localError && (
            <p className="mt-2 text-xs font-medium text-alert">{localError}</p>
          )}

          {pendingDraft &&
          pendingDraft.claimId === claim.claim_id &&
          pendingDraft.revision === a.revision ? (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-md border border-review/30 bg-review-soft px-3 py-2 text-xs">
              <span className="font-medium text-ink">
                Confirm simulated <strong>{pendingDraft.action}</strong> on {pendingDraft.claimId} (Rev {pendingDraft.revision})?
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={() => {
                    setPendingDraft(null);
                    setLocalError(null);
                  }}
                  className="rounded border border-border bg-surface px-2.5 py-1 text-xs font-medium text-muted hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={submittingAction}
                  onClick={async () => {
                    const target = pendingDraft;
                    if (target.claimId !== claim.claim_id || target.revision !== a.revision) {
                      setLocalError('Selected claim changed. Action cancelled safely.');
                      setPendingDraft(null);
                      return;
                    }
                    await onSubmitReview(target.claimId, target.action, target.revision, reviewReason);
                    setPendingDraft(null);
                    setReviewReason('');
                  }}
                  className="rounded bg-ink px-3 py-1 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  {submittingAction ? 'Saving...' : 'Confirm'}
                </button>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => {
                  setLocalError(null);
                  setPendingDraft({
                    claimId: claim.claim_id,
                    revision: a.revision,
                    action: 'APPROVE',
                  });
                }}
                className="rounded-lg bg-verified px-3 py-1.5 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                Approve (Sim)
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => {
                  if (!reviewReason.trim()) {
                    setLocalError('Please enter a written reason before overriding.');
                    return;
                  }
                  setLocalError(null);
                  setPendingDraft({
                    claimId: claim.claim_id,
                    revision: a.revision,
                    action: 'OVERRIDE',
                  });
                }}
                className="rounded-lg border border-ink bg-surface px-3 py-1.5 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-60"
              >
                Override with Reason
              </button>
              <button
                type="button"
                disabled={submittingAction}
                onClick={() => {
                  setLocalError(null);
                  setPendingDraft({
                    claimId: claim.claim_id,
                    revision: a.revision,
                    action: 'REQUEST_EVIDENCE',
                  });
                }}
                className="rounded-lg border border-review/40 bg-review-soft px-3 py-1.5 text-xs font-semibold text-review hover:bg-amber-100 disabled:opacity-60"
              >
                Request Evidence
              </button>
            </div>
          )}

          {detail.review_history.length > 0 && (
            <div className="mt-3 border-t border-border pt-2.5">
              <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted">
                Review History ({detail.review_history.length})
              </p>
              <ul className="space-y-1.5">
                {detail.review_history.map((rh) => (
                  <li key={rh.action_id} className="rounded border border-border bg-surface px-2.5 py-1.5 text-[11px]">
                    <span className="font-mono font-bold text-ink">{rh.action}</span>
                    <span className="mx-1.5 text-muted">·</span>
                    <span className="text-muted">Rev {rh.revision_reviewed}</span>
                    <span className="mx-1.5 text-muted">·</span>
                    <span className="text-muted">{rh.timestamp}</span>
                    <p className="mt-0.5 text-ink">{rh.reason}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {/* Field Checks */}
      {a && a.field_checks.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
            <FileText className="h-3.5 w-3.5" aria-hidden="true" />
            Field & Policy Checks
          </h3>
          <div className="divide-y divide-border overflow-hidden rounded-lg border border-border">
            {a.field_checks.map((fc, idx) => (
              <div key={`${fc.field_name}-${idx}`} className="flex items-start gap-2.5 bg-surface px-3.5 py-2.5 text-xs">
                <FieldStatusIcon status={fc.status} />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-semibold text-ink">{fc.field_name}</span>
                    {fc.record_ref && (
                      <span className="font-mono text-[11px] text-muted">{fc.record_ref}</span>
                    )}
                  </div>
                  <p className="mt-0.5 text-muted">{fc.note}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Related Edges */}
      {edges.length > 0 && (
        <div>
          <h3 className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted">
            <Link2 className="h-3.5 w-3.5" aria-hidden="true" />
            Linked Claims & Accounts ({edges.length})
          </h3>
          <div className="space-y-2">
            {edges.map((edge) => {
              const otherClaim = edge.claim_a === claim.claim_id ? edge.claim_b : edge.claim_a;
              const otherAccount = edge.claim_a === claim.claim_id ? edge.account_b : edge.account_a;
              return (
                <div
                  key={edge.edge_id}
                  className="rounded-lg border border-border bg-canvas/40 p-3 text-xs"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <EdgeTypeBadge type={edge.edge_type} />
                    <button
                      type="button"
                      onClick={() => onSelectClaim(otherClaim)}
                      className="inline-flex items-center gap-1 font-mono font-semibold text-verified hover:underline"
                    >
                      Inspect {otherClaim} ({otherAccount})
                      <ArrowRight className="h-3 w-3" aria-hidden="true" />
                    </button>
                  </div>
                  <p className="mt-1.5 font-mono text-[11px] text-ink">{edge.shared_detail}</p>
                  <p className="mt-1 text-muted">{edge.explanation}</p>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Citations */}
      {a && a.citations.length > 0 && (
        <div>
          <h3 className="mb-2 text-xs font-semibold uppercase tracking-wider text-muted">
            Verified Evidence Citations ({a.citations.length})
          </h3>
          <div className="space-y-1.5">
            {a.citations.map((c, idx) => (
              <div
                key={`${c.record_id}-${c.field}-${idx}`}
                className="flex items-start justify-between gap-3 rounded-lg border border-border bg-canvas/30 px-3 py-2 text-xs"
              >
                <div className="min-w-0">
                  <span className="font-mono font-semibold text-ink">{c.record_id}</span>
                  <span className="mx-1.5 text-muted">·</span>
                  <span className="text-muted">{c.source_type}</span>
                  <p className="mt-0.5 text-muted">{c.quoted_value}</p>
                </div>
                <span
                  className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase ${
                    c.supports === 'FOR'
                      ? 'bg-verified-soft text-verified'
                      : c.supports === 'AGAINST'
                      ? 'bg-alert-soft text-alert'
                      : 'bg-stone-100 text-muted'
                  }`}
                >
                  {c.supports}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
