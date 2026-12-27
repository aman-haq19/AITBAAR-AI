import React from 'react';
import { Activity, Database } from 'lucide-react';
import type { AuditEvent } from '../types';

interface Props {
  events: AuditEvent[];
  modeLabel: string;
}

export const AuditTimelineView: React.FC<Props> = ({ events, modeLabel }) => {
  if (events.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
        <Activity className="mx-auto mb-3 h-8 w-8 text-muted/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">No tool activity recorded yet</p>
        <p className="mt-1 text-xs text-muted">
          Click <span className="font-semibold text-ink">Investigate 30 claims</span> to inspect every read-only evidence lookup and outcome.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-xl border border-border bg-surface p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
        <div>
          <h2 className="text-base font-bold text-ink">Public Tool Activity Timeline</h2>
          <p className="text-xs text-muted">
            Factual record of read-only tool calls, returned IDs, and policy outcomes. No private model chain-of-thought is stored.
          </p>
        </div>
        <span className="rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-ink">
          {modeLabel}
        </span>
      </div>

      <ol className="space-y-3">
        {events.map((ev) => (
          <li key={ev.event_id} className="rounded-lg border border-border bg-canvas/40 p-3.5 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Database className="h-4 w-4 text-verified" aria-hidden="true" />
                <span className="font-mono text-sm font-bold text-ink">{ev.tool_name}</span>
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
        ))}
      </ol>
    </div>
  );
};
