import React from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  FileQuestion,
  ShieldAlert,
  Users,
  XCircle,
} from 'lucide-react';
import type {
  ConfidenceLabel,
  EdgeType,
  LifecycleStatus,
  Recommendation,
} from '../types';

export const RecommendationBadge: React.FC<{ value: Recommendation | null }> = ({ value }) => {
  if (!value) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-border bg-canvas px-2.5 py-0.5 text-xs font-medium text-muted">
        <Clock className="h-3.5 w-3.5" aria-hidden="true" />
        Pending
      </span>
    );
  }

  const styles: Record<Recommendation, { cls: string; label: string; icon: React.ReactNode }> = {
    CLEAR: {
      cls: 'border-verified/30 bg-verified-soft text-verified',
      label: 'Clear',
      icon: <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    REVIEW: {
      cls: 'border-review/30 bg-review-soft text-review',
      label: 'Review',
      icon: <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    NEEDS_EVIDENCE: {
      cls: 'border-review/40 bg-amber-50 text-amber-800',
      label: 'Needs Evidence',
      icon: <FileQuestion className="h-3.5 w-3.5" aria-hidden="true" />,
    },
    INELIGIBLE: {
      cls: 'border-alert/30 bg-alert-soft text-alert',
      label: 'Ineligible',
      icon: <XCircle className="h-3.5 w-3.5" aria-hidden="true" />,
    },
  };

  const s = styles[value];
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold ${s.cls}`}>
      {s.icon}
      {s.label}
    </span>
  );
};

export const ConfidenceBadge: React.FC<{ value: ConfidenceLabel | null }> = ({ value }) => {
  if (!value) return null;
  const cls: Record<ConfidenceLabel, string> = {
    HIGH: 'text-ink bg-stone-100 border-stone-300',
    MEDIUM: 'text-amber-800 bg-amber-50 border-amber-200',
    LOW: 'text-alert bg-alert-soft border-alert/30',
  };
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${cls[value]}`}>
      {value} confidence
    </span>
  );
};

export const LifecycleBadge: React.FC<{ value: LifecycleStatus }> = ({ value }) => {
  const labels: Record<LifecycleStatus, { text: string; cls: string }> = {
    OPEN: { text: 'Open', cls: 'text-muted bg-stone-100 border-stone-200' },
    AWAITING_REVIEW: { text: 'Awaiting Review', cls: 'text-review bg-review-soft border-review/30' },
    APPROVED: { text: 'Approved (Sim)', cls: 'text-verified bg-verified-soft border-verified/30' },
    OVERRIDDEN: { text: 'Overridden (Sim)', cls: 'text-slate-700 bg-slate-100 border-slate-300' },
  };
  const l = labels[value];
  return (
    <span className={`inline-flex items-center rounded border px-2 py-0.5 text-[11px] font-medium ${l.cls}`}>
      {l.text}
    </span>
  );
};

export const EdgeTypeBadge: React.FC<{ type: EdgeType }> = ({ type }) => {
  if (type === 'REUSED_PURCHASE') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-alert/30 bg-alert-soft px-2.5 py-0.5 text-xs font-semibold text-alert">
        <ShieldAlert className="h-3.5 w-3.5" aria-hidden="true" />
        Strong · Reused Purchase
      </span>
    );
  }
  if (type === 'SHARED_INVOICE_AMBIGUOUS') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-review/30 bg-review-soft px-2.5 py-0.5 text-xs font-semibold text-review">
        <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
        Ambiguous · Same Invoice
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-verified/30 bg-verified-soft px-2.5 py-0.5 text-xs font-medium text-verified">
      <Users className="h-3.5 w-3.5" aria-hidden="true" />
      Weak · Shared Contact (0 penalty)
    </span>
  );
};
