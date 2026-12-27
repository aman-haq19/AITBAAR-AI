import React, { useState } from 'react';
import { ChevronDown, ChevronUp, PieChart } from 'lucide-react';
import type { QueueSummaryStats, Recommendation } from '../types';

interface Props {
  stats: QueueSummaryStats;
  onFilterRecommendation: (rec: Recommendation) => void;
  onOpenGroups: () => void;
  onOpenReview: () => void;
  labels: {
    title: string;
    outcomeTitle: string;
    workflowTitle: string;
    linksTitle: string;
    clear: string;
    review: string;
    needsEv: string;
    ineligible: string;
    awaiting: string;
    approved: string;
    overridden: string;
    reusedPairs: string;
    ambigInvoices: string;
    familyContacts: string;
    show: string;
    hide: string;
  };
}

export const AnalyticsPanel: React.FC<Props> = ({
  stats,
  onFilterRecommendation,
  onOpenGroups,
  onOpenReview,
  labels,
}) => {
  const [open, setOpen] = useState(true);
  if (stats.investigated_count === 0) return null;

  const total = Math.max(stats.investigated_count, 1);
  const segments: Array<{
    key: Recommendation;
    label: string;
    count: number;
    color: string;
  }> = [
    { key: 'CLEAR', label: labels.clear, count: stats.clear_count, color: '#0F766E' },
    { key: 'REVIEW', label: labels.review, count: stats.review_count, color: '#B45309' },
    { key: 'NEEDS_EVIDENCE', label: labels.needsEv, count: stats.needs_evidence_count, color: '#D97706' },
    { key: 'INELIGIBLE', label: labels.ineligible, count: stats.ineligible_count, color: '#B91C1C' },
  ];

  // SVG Donut math
  const radius = 38;
  const circumference = 2 * Math.PI * radius;
  let offsetAcc = 0;

  return (
    <section
      className="theme-card mb-5 rounded-2xl border p-4 shadow-sm"
      aria-label={labels.title}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-ink">
          <PieChart className="h-4 w-4 text-verified" aria-hidden="true" />
          {labels.title}
        </h2>
        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-[11px] font-semibold text-muted hover:text-ink"
          aria-expanded={open}
        >
          {open ? labels.hide : labels.show}
          {open ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
        </button>
      </div>

      {open && (
        <div className="mt-4 grid grid-cols-1 gap-4 lg:grid-cols-3">
          {/* A. Outcome Distribution Donut */}
          <div className="flex items-center gap-4">
            <div className="relative h-24 w-24 shrink-0">
              <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90" role="img" aria-label={labels.outcomeTitle}>
                <circle
                  cx="50"
                  cy="50"
                  r={radius}
                  fill="none"
                  stroke="var(--border-color)"
                  strokeWidth="12"
                />
                {segments.map((seg) => {
                  const frac = seg.count / total;
                  const dash = frac * circumference;
                  const currentOffset = offsetAcc;
                  offsetAcc += dash;
                  if (seg.count === 0) return null;
                  return (
                    <circle
                      key={seg.key}
                      cx="50"
                      cy="50"
                      r={radius}
                      fill="none"
                      stroke={seg.color}
                      strokeWidth="12"
                      strokeDasharray={`${dash} ${circumference}`}
                      strokeDashoffset={-currentOffset}
                      className="cursor-pointer transition-opacity hover:opacity-80"
                      onClick={() => onFilterRecommendation(seg.key)}
                    >
                      <title>
                        {seg.label}: {seg.count}
                      </title>
                    </circle>
                  );
                })}
              </svg>
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center leading-none">
                <span className="font-mono text-base font-bold tabular-nums text-ink">
                  {stats.investigated_count}
                </span>
                <span className="text-[10px] text-muted">claims</span>
              </div>
            </div>

            <div className="min-w-0 flex-1 space-y-1.5 text-xs">
              <p className="text-[11px] font-semibold text-muted">{labels.outcomeTitle}</p>
              {segments.map((seg) => (
                <button
                  key={seg.key}
                  type="button"
                  onClick={() => onFilterRecommendation(seg.key)}
                  className="flex w-full items-center justify-between gap-2 rounded px-1.5 py-0.5 text-start hover:bg-canvas"
                >
                  <span className="flex items-center gap-1.5 truncate text-ink">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: seg.color }}
                    />
                    {seg.label}
                  </span>
                  <span className="font-mono font-semibold tabular-nums text-ink">{seg.count}</span>
                </button>
              ))}
            </div>
          </div>

          {/* B. Review Workflow Summary */}
          <div className="space-y-2.5 border-t border-border pt-3 lg:border-s lg:border-t-0 lg:ps-4 lg:pt-0">
            <p className="text-[11px] font-semibold text-muted">{labels.workflowTitle}</p>
            {[
              { label: labels.awaiting, count: stats.awaiting_human_review_count, color: '#B45309', onClick: onOpenReview },
              { label: labels.approved, count: stats.approved_count, color: '#0F766E', onClick: onOpenReview },
              { label: labels.overridden, count: stats.overridden_count, color: '#2563EB', onClick: onOpenReview },
            ].map((bar) => (
              <button
                key={bar.label}
                type="button"
                onClick={bar.onClick}
                className="block w-full text-start"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="text-ink">{bar.label}</span>
                  <span className="font-mono font-semibold tabular-nums text-ink">{bar.count}</span>
                </div>
                <div className="mt-1 h-2 overflow-hidden rounded-full" style={{ backgroundColor: 'var(--bg-canvas)' }}>
                  <div
                    className="h-full rounded-full transition-all duration-300"
                    style={{
                      width: `${Math.min(100, (bar.count / Math.max(stats.total_claims, 1)) * 100)}%`,
                      backgroundColor: bar.color,
                    }}
                  />
                </div>
              </button>
            ))}
          </div>

          {/* C. Evidence Relationship Summary */}
          <div className="space-y-2 border-t border-border pt-3 lg:border-s lg:border-t-0 lg:ps-4 lg:pt-0">
            <p className="text-[11px] font-semibold text-muted">{labels.linksTitle}</p>
            <button
              type="button"
              onClick={onOpenGroups}
              className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-xs hover:bg-canvas"
            >
              <span className="text-ink">{labels.reusedPairs}</span>
              <span className="font-mono font-bold tabular-nums text-alert">{stats.strong_edge_count}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGroups}
              className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-xs hover:bg-canvas"
            >
              <span className="text-ink">{labels.ambigInvoices}</span>
              <span className="font-mono font-bold tabular-nums text-review">{stats.ambiguous_edge_count}</span>
            </button>
            <button
              type="button"
              onClick={onOpenGroups}
              className="flex w-full items-center justify-between rounded-lg border border-border px-3 py-2 text-xs hover:bg-canvas"
            >
              <span className="text-ink">{labels.familyContacts}</span>
              <span className="font-mono font-bold tabular-nums text-verified">{stats.weak_contact_edge_count}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
};
