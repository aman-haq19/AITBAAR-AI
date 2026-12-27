import React, { useState } from 'react';
import { Activity, Database } from 'lucide-react';
import type { AuditEvent } from '../types';

interface Props {
  events: AuditEvent[];
  modeLabel: string;
}

const ORIGIN_META: Record<string, { label: string; cls: string }> = {
  model_tool_call: { label: 'Model Tool Call', cls: 'bg-verified-soft text-verified border-verified/30' },
  deterministic_check: { label: 'Deterministic Check', cls: 'bg-stone-100 text-ink border-stone-300' },
  human_action: { label: 'Human Action', cls: 'bg-review-soft text-review border-review/30' },
  evidence_update: { label: 'Evidence Update', cls: 'bg-amber-50 text-amber-900 border-amber-300' },
};

export const AuditTimelineView: React.FC<Props> = ({ events, modeLabel }) => {
  const [originFilter, setOriginFilter] = useState<string>('ALL');

  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
        <Activity className="mx-auto mb-3 h-8 w-8 text-muted/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">No activity recorded yet</p>
        <p className="mt-1 text-xs text-muted">
          Click <span className="font-semibold text-ink">Investigate 30 claims</span> to inspect every model tool call, deterministic check, and human action.
        </p>
      </div>
    );
  }

  const modelCount = events.filter((e) => e.origin === 'model_tool_call').length;
  const detCount = events.filter((e) => !e.origin || e.origin === 'deterministic_check').length;
  const humanCount = events.filter((e) => e.origin === 'human_action').length;
  const evCount = events.filter((e) => e.origin === 'evidence_update').length;
  const visibleEvents =
    originFilter === 'ALL'
      ? events
      : events.filter((e) => (e.origin ?? 'deterministic_check') === originFilter);

  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h2 className="text-base font-bold text-ink">Activity &amp; Provenance Timeline</h2>
          <p className="text-xs text-muted">
            Model-requested tool calls, deterministic server checks, evidence updates, and human actions counted separately. No private reasoning is stored.
          </p>
        </div>
        <span className="rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-ink">
          {modeLabel}
        </span>
      </div>

      <div className="mb-4 flex flex-wrap gap-2 text-[11px] font-semibold">
        {[
          { key: 'ALL', label: `All (${events.length})`, cls: 'border-border bg-canvas text-ink' },
          { key: 'model_tool_call', label: `Model tool calls: ${modelCount}`, cls: 'border-verified/30 bg-verified-soft text-verified' },
          { key: 'deterministic_check', label: `Deterministic checks: ${detCount}`, cls: 'border-border bg-stone-100 text-ink' },
          { key: 'evidence_update', label: `Evidence updates: ${evCount}`, cls: 'border-amber-300 bg-amber-50 text-amber-900' },
          { key: 'human_action', label: `Human actions: ${humanCount}`, cls: 'border-review/30 bg-review-soft text-review' },
        ].map((chip) => (
          <button
            key={chip.key}
            type="button"
            onClick={() => setOriginFilter(chip.key)}
            className={`rounded-full border px-2.5 py-0.5 transition-opacity ${chip.cls} ${
              originFilter === chip.key ? 'ring-2 ring-verified/50' : 'opacity-80 hover:opacity-100'
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      <ol className="space-y-3">
        {visibleEvents.map((ev) => {
          const meta = ORIGIN_META[ev.origin ?? 'deterministic_check'] ?? ORIGIN_META.deterministic_check;
          return (
            <li key={ev.event_id} className="rounded-lg border border-border bg-canvas/40 p-3.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Database className="h-4 w-4 text-verified" aria-hidden="true" />
                  <span className="font-mono text-sm font-bold text-ink">{ev.tool_name}</span>
                  <span className={`rounded-full border px-2 py-0.5 text-[10px] font-semibold ${meta.cls}`}>
                    {meta.label}
                  </span>
                  <span className="rounded bg-stone-200/70 px-1.5 py-0.5 font-mono text-[10px] text-muted">
                    {ev.input_summary}
                  </span>
                </div>
                <span className="font-mono text-[11px] text-muted">{ev.timestamp}</span>
              </div>
              <p className="mt-1.5 text-ink">{ev.outcome}</p>
              <div className="mt-2 flex flex-wrap items-center gap-2 text-[11px] text-muted">
                <span>
                  Returned <strong className="text-ink">{ev.returned_record_ids.length}</strong> record ID(s)
                </span>
                {ev.matching_facts.map((fact) => (
                  <span key={fact} className="rounded border border-border bg-surface px-1.5 py-0.5 font-mono">
                    {fact}
                  </span>
                ))}
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};
