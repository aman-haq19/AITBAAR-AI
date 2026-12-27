import React, { useState } from 'react';
import { ArrowRight, RotateCcw, ShieldAlert, ShieldCheck, Users, ZoomIn, ZoomOut } from 'lucide-react';
import type { QueueResponse, RelationshipEdge } from '../types';
import { EdgeTypeBadge } from './Badges';

interface Props {
  queue: QueueResponse;
  onSelectClaim: (claimId: string) => void;
}

export const LinkedGroupsView: React.FC<Props> = ({ queue, onSelectClaim }) => {
  const [selectedEdgeId, setSelectedEdgeId] = useState<string | null>(null);
  const [zoom, setZoom] = useState<number>(1);
  const strongEdges = queue.edges.filter((e) => e.edge_type === 'REUSED_PURCHASE');
  const ambigEdges = queue.edges.filter((e) => e.edge_type === 'SHARED_INVOICE_AMBIGUOUS');
  const weakEdges = queue.edges.filter((e) => e.edge_type === 'SHARED_CONTACT');
  const selectedEdge: RelationshipEdge | null =
    queue.edges.find((e) => e.edge_id === selectedEdgeId) ?? null;

  if (queue.stats.investigated_count === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border bg-surface p-10 text-center">
        <Users className="mx-auto mb-3 h-8 w-8 text-muted/60" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">No relationship graph computed yet</p>
        <p className="mt-1 text-xs text-muted">
          Run <span className="font-semibold text-ink">Investigate 30 claims</span> to compare canonical merchant transactions against household contact links.
        </p>
      </div>
    );
  }

  // Compute node positions for the interactive SVG comparison diagram
  const reuseAccounts = Array.from(new Set(queue.reuse_components.flatMap(c => c.account_ids)));
  const reuseCoords: Record<string, { x: number; y: number }> = {};
  reuseAccounts.forEach((acc, idx) => {
    const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / Math.max(reuseAccounts.length, 1);
    reuseCoords[acc] = { x: 165 + Math.cos(angle) * 90, y: 145 + Math.sin(angle) * 76 };
  });

  const familyAccounts = Array.from(
    new Set(weakEdges.flatMap((e) => [e.account_a, e.account_b]))
  ).sort();
  const familyCoords: Record<string, { x: number; y: number }> = {};
  familyAccounts.forEach((acc, idx) => {
    const angle = -Math.PI / 4 + (idx * 2 * Math.PI) / Math.max(familyAccounts.length, 1);
    familyCoords[acc] = { x: 515 + Math.cos(angle) * 90, y: 145 + Math.sin(angle) * 76 };
  });

  return (
    <div className="space-y-6">
      {/* Interactive SVG Network Comparison */}
      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-ink">Interactive Relationship Network</h2>
            <p className="text-xs text-muted">
              Click any connecting edge to inspect the exact receipt pair and evidence strength. Accessible tables follow below.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 text-[11px]">
            <span className="inline-flex items-center gap-1.5 font-semibold text-alert">
              <span className="inline-block h-0.5 w-4 bg-alert" /> Reused Purchase (Strong)
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-verified">
              <span className="inline-block h-0.5 w-4 border-t-2 border-dashed border-verified" /> Shared Contact (0 penalty)
            </span>
            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-canvas px-1.5 py-0.5">
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.15).toFixed(2))))}
                aria-label="Zoom out graph"
                className="rounded p-1 text-muted hover:text-ink"
              >
                <ZoomOut className="h-3.5 w-3.5" />
              </button>
              <span className="min-w-[38px] text-center font-mono text-[10px] text-ink">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(1.6, Number((z + 0.15).toFixed(2))))}
                aria-label="Zoom in graph"
                className="rounded p-1 text-muted hover:text-ink"
              >
                <ZoomIn className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                aria-label="Reset graph zoom"
                className="rounded p-1 text-muted hover:text-ink"
              >
                <RotateCcw className="h-3 w-3" />
              </button>
            </div>
          </div>
        </div>

        <div className="mb-3 flex items-center gap-2 rounded-lg border border-verified/30 bg-verified-soft px-3 py-2 text-xs font-medium text-verified">
          <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
          Shared household contact alone is not evidence of abuse. Only verified canonical purchase reuse flags review.
        </div>

        <div className="overflow-auto rounded-lg border border-border bg-canvas/50 p-2">
          <svg
            viewBox="0 0 680 265"
            className="mx-auto transition-transform duration-200"
            style={{ width: `${Math.round(zoom * 100)}%`, maxWidth: 'none', minWidth: '520px' }}
            role="img"
            aria-label="Comparison graph of reused purchases and shared household contacts"
          >
            <text x="165" y="28" textAnchor="middle" className="fill-alert text-[12px] font-bold">
              Purchase Reuse ({reuseAccounts.length} accounts)
            </text>
            <text x="515" y="28" textAnchor="middle" className="fill-verified text-[12px] font-bold">
              Shared Household Contact ({familyAccounts.length} accounts)
            </text>
            <line x1="340" y1="22" x2="340" y2="245" stroke="#E2E0D8" strokeDasharray="4 4" />

            {/* Strong reuse edges */}
            {strongEdges.map((edge) => {
              const p1 = reuseCoords[edge.account_a];
              const p2 = reuseCoords[edge.account_b];
              if (!p1 || !p2) return null;
              const mx = (p1.x + p2.x) / 2;
              const my = (p1.y + p2.y) / 2;
              const active = edge.edge_id === selectedEdgeId;
              return (
                <g
                  key={edge.edge_id}
                  onClick={() => setSelectedEdgeId(edge.edge_id)}
                  className="cursor-pointer"
                >
                  <line
                    x1={p1.x}
                    y1={p1.y}
                    x2={p2.x}
                    y2={p2.y}
                    stroke="#B91C1C"
                    strokeWidth={active ? 4.5 : 2.5}
                  />
                  <rect
                    x={mx - 28}
                    y={my - 10}
                    width="56"
                    height="18"
                    rx="4"
                    fill={active ? '#B91C1C' : '#FEF2F2'}
                    stroke="#B91C1C"
                    strokeWidth="1"
                  />
                  <text
                    x={mx}
                    y={my + 3}
                    textAnchor="middle"
                    className={`font-mono text-[9px] font-bold ${active ? 'fill-white' : 'fill-alert'}`}
                  >
                    {edge.shared_record_id}
                  </text>
                </g>
              );
            })}

            {/* Weak household contact edges */}
            {weakEdges.map((edge) => {
              const p1 = familyCoords[edge.account_a];
              const p2 = familyCoords[edge.account_b];
              if (!p1 || !p2) return null;
              const active = edge.edge_id === selectedEdgeId;
              return (
                <line
                  key={edge.edge_id}
                  x1={p1.x}
                  y1={p1.y}
                  x2={p2.x}
                  y2={p2.y}
                  stroke="#0F766E"
                  strokeWidth={active ? 3.5 : 1.5}
                  strokeDasharray="5 4"
                  opacity={active ? 1 : 0.6}
                  onClick={() => setSelectedEdgeId(edge.edge_id)}
                  className="cursor-pointer"
                />
              );
            })}

            {/* Reuse account nodes */}
            {reuseAccounts.map((acc) => {
              const p = reuseCoords[acc];
              return (
                <g key={acc}>
                  <circle cx={p.x} cy={p.y} r="22" fill="#FFFFFF" stroke="#B91C1C" strokeWidth="2.5" />
                  <text x={p.x} y={p.y + 3} textAnchor="middle" className="font-mono text-[9px] font-bold fill-ink">
                    {acc.replace('ACC-', '')}
                  </text>
                </g>
              );
            })}

            {/* Family account nodes */}
            {familyAccounts.map((acc) => {
              const p = familyCoords[acc];
              return (
                <g key={acc}>
                  <circle cx={p.x} cy={p.y} r="22" fill="#FFFFFF" stroke="#0F766E" strokeWidth="2.5" />
                  <text x={p.x} y={p.y + 3} textAnchor="middle" className="font-mono text-[9px] font-bold fill-ink">
                    {acc.replace('ACC-', '')}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>

        {selectedEdge && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-canvas/70 p-3 text-xs">
            <div>
              <EdgeTypeBadge type={selectedEdge.edge_type} />
              <p className="mt-1 font-mono font-semibold text-ink">
                {selectedEdge.claim_a} ({selectedEdge.account_a}) ↔ {selectedEdge.claim_b} ({selectedEdge.account_b}) ·{' '}
                {selectedEdge.shared_detail}
              </p>
              <p className="mt-0.5 text-muted">{selectedEdge.explanation}</p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => onSelectClaim(selectedEdge.claim_a)}
                className="rounded border border-verified/40 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-verified hover:bg-verified-soft"
              >
                Inspect {selectedEdge.claim_a}
              </button>
              <button
                type="button"
                onClick={() => onSelectClaim(selectedEdge.claim_b)}
                className="rounded border border-verified/40 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-verified hover:bg-verified-soft"
              >
                Inspect {selectedEdge.claim_b}
              </button>
            </div>
          </div>
        )}
      </section>

      {/* Reuse Components */}
      <section className="rounded-xl border border-border bg-surface p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <ShieldAlert className="h-5 w-5 text-alert" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">
            Purchase Reuse Components ({queue.reuse_components.length})
          </h2>
        </div>
        {queue.reuse_components.length === 0 ? (
          <p className="text-xs text-muted">No canonical purchase reuse groups detected.</p>
        ) : (
          <div className="space-y-4">
            {queue.reuse_components.map((comp) => (
              <div
                key={comp.component_id}
                className="rounded-lg border border-alert/25 bg-alert-soft/40 p-4"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="font-mono text-sm font-bold text-alert">{comp.component_id}</span>
                  <span className="rounded-full bg-alert/10 px-2.5 py-0.5 text-xs font-semibold text-alert">
                    {comp.account_ids.length} accounts · {comp.reused_transaction_ids.length} reused txns ·{' '}
                    {comp.claim_ids.length} claims
                  </span>
                </div>
                <p className="mt-2 text-xs text-ink">{comp.summary}</p>

                <div className="mt-3 flex flex-wrap gap-1.5">
                  {comp.claim_ids.map((cid) => (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => onSelectClaim(cid)}
                      className="inline-flex items-center gap-1 rounded border border-alert/30 bg-surface px-2.5 py-1 font-mono text-xs font-semibold text-ink hover:bg-alert-soft"
                    >
                      {cid}
                      <ArrowRight className="h-3 w-3 text-alert" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Strong edges table */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-border text-[11px] uppercase tracking-wider text-muted">
              <tr>
                <th className="py-2 pr-3">Edge</th>
                <th className="py-2 pr-3">Pair</th>
                <th className="py-2 pr-3">Evidence</th>
                <th className="py-2">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {strongEdges.map((edge) => (
                <tr key={edge.edge_id} className="hover:bg-canvas/50">
                  <td className="py-2.5 pr-3">
                    <EdgeTypeBadge type={edge.edge_type} />
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-ink">
                    {edge.claim_a} ({edge.account_a}) ↔ {edge.claim_b} ({edge.account_b})
                  </td>
                  <td className="py-2.5 pr-3 font-mono text-muted">{edge.shared_detail}</td>
                  <td className="py-2.5">
                    <button
                      type="button"
                      onClick={() => onSelectClaim(edge.claim_a)}
                      className="font-semibold text-verified hover:underline"
                    >
                      Open {edge.claim_a}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Ambiguous invoice collisions */}
      {ambigEdges.length > 0 && (
        <section className="rounded-xl border border-review/30 bg-surface p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-ink">
            Ambiguous Invoice Collisions ({ambigEdges.length})
          </h2>
          <div className="space-y-2.5">
            {ambigEdges.map((edge) => (
              <div key={edge.edge_id} className="rounded-lg border border-review/25 bg-review-soft/50 p-3.5 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <EdgeTypeBadge type={edge.edge_type} />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => onSelectClaim(edge.claim_a)}
                      className="font-mono font-semibold text-verified hover:underline"
                    >
                      {edge.claim_a}
                    </button>
                    <button
                      type="button"
                      onClick={() => onSelectClaim(edge.claim_b)}
                      className="font-mono font-semibold text-verified hover:underline"
                    >
                      {edge.claim_b}
                    </button>
                  </div>
                </div>
                <p className="mt-1.5 font-mono text-ink">{edge.shared_detail}</p>
                <p className="mt-1 text-muted">{edge.explanation}</p>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Weak shared household contact edges */}
      <section className="rounded-xl border border-verified/25 bg-surface p-5 shadow-sm">
        <div className="mb-2 flex items-center gap-2">
          <Users className="h-5 w-5 text-verified" aria-hidden="true" />
          <h2 className="text-base font-bold text-ink">
            Shared Household Contact Links ({weakEdges.length}) — Zero Adverse Weight
          </h2>
        </div>
        <p className="mb-4 text-xs text-muted">
          Under offer clause <span className="font-mono font-semibold text-ink">OFFER-WINTER-2026#C4</span>, sharing a phone number or address never flags a claim when each purchase is distinct and verified.
        </p>
        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {weakEdges.map((edge) => (
            <div key={edge.edge_id} className="rounded-lg border border-border bg-verified-soft/40 p-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono font-semibold text-ink">
                  {edge.claim_a} ↔ {edge.claim_b}
                </span>
                <button
                  type="button"
                  onClick={() => onSelectClaim(edge.claim_a)}
                  className="font-semibold text-verified hover:underline"
                >
                  Verify {edge.claim_a}
                </button>
              </div>
              <p className="mt-1 text-muted">{edge.shared_detail}</p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
