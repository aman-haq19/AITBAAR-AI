import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  Globe,
  Info,
  Network,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  Shield,
  ShieldCheck,
} from 'lucide-react';
import {
  addDeferredMerchantEvidence,
  exportInvestigationReport,
  fetchAuditLog,
  fetchCaseDetail,
  fetchQueue,
  resetDemoSession,
  runBatchInvestigation,
  submitHumanReview,
} from './api';
import { isRtl, TRANSLATIONS, type Lang } from './i18n';
import { ConfidenceBadge, RecommendationBadge } from './components/Badges';
import { AuditTimelineView } from './components/AuditTimelineView';
import { CaseDetailPanel } from './components/CaseDetailPanel';
import { LinkedGroupsView } from './components/LinkedGroupsView';
import { ReceiptScannerModal } from './components/ReceiptScannerModal';
import type {
  AuditEvent,
  CaseDetailResponse,
  QueueResponse,
  Recommendation,
} from './types';

type TabKey = 'queue' | 'review' | 'groups' | 'audit';
type FilterKey = 'ALL' | Recommendation | 'SHARED_CONTACT' | 'HUMAN_REVIEW';

export default function App() {
  const [queue, setQueue] = useState<QueueResponse | null>(null);
  const [auditEvents, setAuditEvents] = useState<AuditEvent[]>([]);
  const [activeTab, setActiveTab] = useState<TabKey>('queue');
  const [lang, setLang] = useState<Lang>(() => {
    const saved = window.localStorage.getItem('aitbaar_lang');
    return saved === 'ur' || saved === 'ps' ? saved : 'en';
  });
  const [scannerOpen, setScannerOpen] = useState(false);
  const [filter, setFilter] = useState<FilterKey>('ALL');
  const [search, setSearch] = useState('');
  const [selectedClaimId, setSelectedClaimId] = useState<string | null>(null);
  const [caseDetail, setCaseDetail] = useState<CaseDetailResponse | null>(null);

  const t = TRANSLATIONS[lang];

  useEffect(() => {
    document.documentElement.dir = isRtl(lang) ? 'rtl' : 'ltr';
    document.documentElement.lang = lang;
    window.localStorage.setItem('aitbaar_lang', lang);
  }, [lang]);

  const [loadingQueue, setLoadingQueue] = useState(true);
  const [investigating, setInvestigating] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [loadingCase, setLoadingCase] = useState(false);
  const [submittingAction, setSubmittingAction] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [caseError, setCaseError] = useState<string | null>(null);
  const [banner, setBanner] = useState<string | null>(null);

  const loadQueueAndAudit = useCallback(async () => {
    setLoadingQueue(true);
    setError(null);
    try {
      const [q, a] = await Promise.all([fetchQueue(), fetchAuditLog()]);
      setQueue(q);
      setAuditEvents(a.events);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load investigation queue.');
    } finally {
      setLoadingQueue(false);
    }
  }, []);

  useEffect(() => {
    void loadQueueAndAudit();
  }, [loadQueueAndAudit]);

  const openClaim = useCallback(async (claimId: string) => {
    setSelectedClaimId(claimId);
    setActiveTab('queue');
    setLoadingCase(true);
    setCaseError(null);
    try {
      const detail = await fetchCaseDetail(claimId);
      setCaseDetail(detail);
    } catch (err) {
      setCaseError(err instanceof Error ? err.message : 'Failed to load case details.');
    } finally {
      setLoadingCase(false);
    }
  }, []);

  const handleInvestigate = async () => {
    setInvestigating(true);
    setError(null);
    setBanner(null);
    try {
      const res = await runBatchInvestigation();
      setBanner(
        `Investigated ${res.investigated_count} claims with ${res.tool_events.length} read-only tool calls (${res.error_count} errors).`
      );
      await loadQueueAndAudit();
      if (selectedClaimId) {
        const detail = await fetchCaseDetail(selectedClaimId);
        setCaseDetail(detail);
      } else {
        await openClaim('C001');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation request failed.');
    } finally {
      setInvestigating(false);
    }
  };

  const handleExportReport = async () => {
    try {
      const report = await exportInvestigationReport();
      const blob = new Blob([JSON.stringify(report, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `aitbaar-ai-report-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setBanner('Downloaded investigation report (JSON).');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export report.');
    }
  };

  const handleReset = async () => {
    setResetting(true);
    setError(null);
    setBanner(null);
    try {
      const q = await resetDemoSession();
      setQueue(q);
      setAuditEvents([]);
      setCaseDetail(null);
      setSelectedClaimId(null);
      setFilter('ALL');
      setSearch('');
      setBanner('Demo session reset cleanly. Only your isolated session was affected.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to reset session.');
    } finally {
      setResetting(false);
    }
  };

  const handleAddEvidence = async (claimId: string) => {
    setSubmittingAction(true);
    setError(null);
    setBanner(null);
    try {
      const res = await addDeferredMerchantEvidence(claimId);
      setBanner(`Evidence added for ${claimId}. Reinvestigated: ${res.change_summary}`);
      await loadQueueAndAudit();
      const detail = await fetchCaseDetail(claimId);
      setCaseDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add merchant evidence.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const handleSubmitReview = async (
    claimId: string,
    action: 'APPROVE' | 'OVERRIDE' | 'REQUEST_EVIDENCE',
    expectedRevision: number,
    reason: string
  ) => {
    setSubmittingAction(true);
    setError(null);
    setBanner(null);
    try {
      const idempotencyKey = `${claimId}-${action}-r${expectedRevision}-${Date.now()}`;
      const res = await submitHumanReview(claimId, {
        action,
        expected_revision: expectedRevision,
        reason,
        idempotency_key: idempotencyKey,
      });
      setBanner(
        res.duplicate_ignored
          ? `Duplicate action ignored for ${claimId}.`
          : `Recorded simulated ${action} on ${claimId} (Rev ${expectedRevision}).`
      );
      await loadQueueAndAudit();
      const detail = await fetchCaseDetail(claimId);
      setCaseDetail(detail);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to record review action.');
    } finally {
      setSubmittingAction(false);
    }
  };

  const filteredClaims = useMemo(() => {
    if (!queue) return [];
    const term = search.trim().toLowerCase();
    return queue.claims.filter((c) => {
      if (activeTab === 'review') {
        if (!c.requires_human_review && c.lifecycle !== 'APPROVED' && c.lifecycle !== 'OVERRIDDEN') {
          return false;
        }
      } else {
        if (filter === 'SHARED_CONTACT' && c.weak_edge_count === 0) return false;
        if (filter === 'HUMAN_REVIEW' && !c.requires_human_review) return false;
        if (
          filter !== 'ALL' &&
          filter !== 'SHARED_CONTACT' &&
          filter !== 'HUMAN_REVIEW' &&
          c.recommendation !== filter
        ) {
          return false;
        }
      }
      if (!term) return true;
      return (
        c.claim_id.toLowerCase().includes(term) ||
        c.account_id.toLowerCase().includes(term) ||
        c.account_label.toLowerCase().includes(term) ||
        c.merchant_name.toLowerCase().includes(term) ||
        (c.matched_transaction_id ?? '').toLowerCase().includes(term)
      );
    });
  }, [queue, activeTab, filter, search]);

  const stats = queue?.stats;

  return (
    <div className="flex min-h-screen flex-col bg-canvas text-ink lg:flex-row">
      {/* Sidebar */}
      <aside className="flex w-full shrink-0 flex-col border-b border-border bg-surface lg:w-64 lg:border-b-0 lg:border-r">
        <div className="flex items-center gap-2.5 border-b border-border px-5 py-4">
          <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-verified text-white shadow-sm">
            <Shield className="h-5 w-5" aria-hidden="true" />
          </div>
          <div>
            <h1 className="text-sm font-bold tracking-tight text-ink">AITBAAR AI</h1>
            <p className="text-[11px] text-muted">{t.brandSubtitle}</p>
          </div>
        </div>

        <nav className="flex flex-wrap gap-1 p-3 lg:flex-col" aria-label="Main navigation">
          <button
            type="button"
            onClick={() => setActiveTab('queue')}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'queue'
                ? 'bg-verified-soft text-verified'
                : 'text-muted hover:bg-canvas hover:text-ink'
            }`}
          >
            <ClipboardList className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.navQueue}</span>
            {stats && (
              <span className="ms-auto rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] text-ink border border-border">
                {stats.total_claims}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('review')}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'review'
                ? 'bg-verified-soft text-verified'
                : 'text-muted hover:bg-canvas hover:text-ink'
            }`}
          >
            <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.navReview}</span>
            {stats && stats.awaiting_human_review_count > 0 && (
              <span className="ms-auto rounded-full bg-review-soft px-2 py-0.5 font-mono text-[10px] font-bold text-review border border-review/30">
                {stats.awaiting_human_review_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('groups')}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'groups'
                ? 'bg-verified-soft text-verified'
                : 'text-muted hover:bg-canvas hover:text-ink'
            }`}
          >
            <Network className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.navGroups}</span>
            {stats && stats.reuse_component_count > 0 && (
              <span className="ms-auto rounded-full bg-alert-soft px-2 py-0.5 font-mono text-[10px] font-bold text-alert border border-alert/20">
                {stats.reuse_component_count}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('audit')}
            className={`flex items-center gap-2.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${
              activeTab === 'audit'
                ? 'bg-verified-soft text-verified'
                : 'text-muted hover:bg-canvas hover:text-ink'
            }`}
          >
            <Activity className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{t.navAudit}</span>
            <span className="ms-auto rounded-full bg-surface px-2 py-0.5 font-mono text-[10px] text-ink border border-border">
              {auditEvents.length}
            </span>
          </button>
        </nav>

        <div className="mt-auto hidden border-t border-border p-4 text-[11px] text-muted lg:block">
          <p className="font-semibold text-ink">{t.sidebarNoticeTitle}</p>
          <p className="mt-0.5 leading-relaxed">{t.sidebarNoticeBody}</p>
          {queue && (
            <p className="mt-2 font-mono text-[10px] text-muted/80">
              Session: {queue.session_id}
            </p>
          )}
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex min-w-0 flex-1 flex-col">
        {/* Top bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-border bg-surface px-5 py-3.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-canvas px-3 py-1 text-xs font-medium text-ink">
              <Info className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              {t.syntheticDemo}
            </span>
            {queue && (
              <span
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold ${
                  queue.mode === 'gemini'
                    ? 'border-verified/30 bg-verified-soft text-verified'
                    : 'border-review/30 bg-review-soft text-review'
                }`}
              >
                {queue.mode_label}
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex items-center gap-1 rounded-lg border border-border bg-canvas px-2 py-1" role="group" aria-label="Language selector">
              <Globe className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              {(['en', 'ur', 'ps'] as Lang[]).map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setLang(code)}
                  className={`rounded px-1.5 py-0.5 text-[11px] font-semibold transition-colors ${
                    lang === code ? 'bg-ink text-white' : 'text-muted hover:text-ink'
                  }`}
                >
                  {code === 'en' ? 'EN' : code === 'ur' ? 'اردو' : 'پښتو'}
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
            >
              <ScanLine className="h-3.5 w-3.5 text-verified" aria-hidden="true" />
              {t.scanReceipt}
            </button>
            <button
              type="button"
              onClick={() => void handleExportReport()}
              disabled={!queue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.exportReport}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting || investigating || loadingQueue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
              {t.resetSession}
            </button>
            <button
              type="button"
              onClick={handleInvestigate}
              disabled={investigating || loadingQueue}
              className="inline-flex items-center gap-1.5 rounded-lg bg-verified px-4 py-2 text-xs font-semibold text-white shadow-sm hover:bg-teal-800 disabled:opacity-60"
            >
              {investigating ? (
                <RefreshCw className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
              ) : (
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              {investigating ? t.investigating : t.investigateBtn}
            </button>
          </div>
        </header>

        <div className="mx-auto w-full max-w-[1440px] flex-1 p-5">
          {/* Banners */}
          {error && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-alert/30 bg-alert-soft px-4 py-3 text-xs text-alert">
              <span className="flex items-center gap-2 font-medium">
                <AlertTriangle className="h-4 w-4 shrink-0" aria-hidden="true" />
                {error}
              </span>
              <button
                type="button"
                onClick={loadQueueAndAudit}
                className="font-semibold underline"
              >
                Retry
              </button>
            </div>
          )}

          {banner && (
            <div className="mb-4 flex items-center justify-between gap-3 rounded-lg border border-verified/30 bg-verified-soft px-4 py-2.5 text-xs font-medium text-verified">
              <span className="flex items-center gap-2">
                <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden="true" />
                {banner}
              </span>
              <button type="button" onClick={() => setBanner(null)} className="text-verified/70 hover:text-verified">
                Dismiss
              </button>
            </div>
          )}

          {/* Computed Stats Row (Recommendation Counts vs Awaiting Workload clearly separated) */}
          {stats && (
            <div className="mb-5 space-y-2">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
                <StatCard label={t.statInvestigated} value={`${stats.investigated_count}/${stats.total_claims}`} />
                <StatCard label={t.statClear} value={String(stats.clear_count)} tone="verified" />
                <StatCard label={`${t.statReview} Rec.`} value={String(stats.review_count)} tone="review" />
                <StatCard label={t.statNeedsEv} value={String(stats.needs_evidence_count)} tone="review" />
                <StatCard label={t.statIneligible} value={String(stats.ineligible_count)} tone="alert" />
                <StatCard label={t.statReuseGroups} value={String(stats.reuse_component_count)} tone="alert" />
              </div>
              {stats.investigated_count > 0 && (
                <p className="text-[11px] text-muted">
                  <strong className="text-ink">Awaiting human action: {stats.awaiting_human_review_count}</strong>{' '}
                  ({stats.review_count} REVIEW + {stats.needs_evidence_count} NEEDS_EVIDENCE +{' '}
                  {stats.ineligible_count} INELIGIBLE recommended before reviewer actions;{' '}
                  {stats.approved_count} Approved, {stats.overridden_count} Overridden).
                </p>
              )}
            </div>
          )}

          {/* Tab Body */}
          {loadingQueue && !queue ? (
            <div className="flex min-h-[360px] flex-col items-center justify-center rounded-xl border border-border bg-surface text-sm text-muted">
              <RefreshCw className="mb-2 h-5 w-5 animate-spin text-verified" aria-hidden="true" />
              Loading synthetic investigation queue...
            </div>
          ) : activeTab === 'groups' && queue ? (
            <LinkedGroupsView queue={queue} onSelectClaim={openClaim} />
          ) : activeTab === 'audit' ? (
            <AuditTimelineView
              events={auditEvents}
              modeLabel={queue?.mode_label ?? 'Local verification'}
            />
          ) : (
            <div className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* Left: Queue Table */}
              <div className="lg:col-span-7">
                <div className="rounded-xl border border-border bg-surface shadow-sm">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border p-3.5">
                    <div className="relative flex-1 min-w-[180px]">
                      <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        placeholder={t.searchPlaceholder}
                        className="w-full rounded-lg border border-border bg-canvas/60 py-1.5 ps-8 pe-3 text-xs text-ink placeholder:text-muted focus:border-verified focus:outline-none"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          ['ALL', t.filterAll],
                          ['REVIEW', t.filterReview],
                          ['CLEAR', t.filterClear],
                          ['NEEDS_EVIDENCE', t.filterNeedsEv],
                          ['INELIGIBLE', t.filterIneligible],
                          ['SHARED_CONTACT', t.filterFamily],
                        ] as [FilterKey, string][]
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setFilter(key)}
                          className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                            filter === key
                              ? 'bg-ink text-white'
                              : 'bg-canvas text-muted hover:text-ink'
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="max-h-[68vh] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-border bg-canvas/95 text-[11px] uppercase tracking-wider text-muted backdrop-blur">
                        <tr>
                          <th className="px-3.5 py-2.5">Claim</th>
                          <th className="px-3.5 py-2.5">Merchant / Date</th>
                          <th className="px-3.5 py-2.5 text-right">Reward</th>
                          <th className="px-3.5 py-2.5">Result</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border">
                        {filteredClaims.length === 0 ? (
                          <tr>
                            <td colSpan={4} className="px-4 py-10 text-center text-muted">
                              No claims match the current filter.
                            </td>
                          </tr>
                        ) : (
                          filteredClaims.map((c) => {
                            const selected = c.claim_id === selectedClaimId;
                            return (
                              <tr
                                key={c.claim_id}
                                onClick={() => openClaim(c.claim_id)}
                                className={`cursor-pointer transition-colors ${
                                  selected ? 'bg-verified-soft/70' : 'hover:bg-canvas/70'
                                }`}
                              >
                                <td className="px-3.5 py-2.5">
                                  <div className="flex items-center gap-1.5">
                                    <span className="font-mono font-bold text-ink">{c.claim_id}</span>
                                    {c.strong_edge_count > 0 && (
                                      <span className="rounded bg-alert-soft px-1.5 py-0.5 text-[10px] font-semibold text-alert">
                                        Reuse
                                      </span>
                                    )}
                                    {c.weak_edge_count > 0 && c.strong_edge_count === 0 && (
                                      <span className="rounded bg-verified-soft px-1.5 py-0.5 text-[10px] font-medium text-verified">
                                        Family
                                      </span>
                                    )}
                                  </div>
                                  <div className="mt-0.5 text-[11px] text-muted">{c.account_label}</div>
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="font-medium text-ink">{c.merchant_name}</div>
                                  <div className="mt-0.5 font-mono text-[11px] text-muted">
                                    {c.declared_purchase_date}
                                    {c.matched_transaction_id ? ` · ${c.matched_transaction_id}` : ''}
                                  </div>
                                </td>
                                <td className="px-3.5 py-2.5 text-right font-mono tabular-nums text-ink">
                                  PKR {c.requested_reward_pkr.toLocaleString()}
                                </td>
                                <td className="px-3.5 py-2.5">
                                  <div className="flex flex-col items-start gap-1">
                                    <RecommendationBadge value={c.recommendation} />
                                    {c.confidence && <ConfidenceBadge value={c.confidence} />}
                                  </div>
                                </td>
                              </tr>
                            );
                          })
                        )}
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>

              {/* Right: Case Detail Panel */}
              <div className="lg:col-span-5">
                <CaseDetailPanel
                  detail={caseDetail}
                  loading={loadingCase}
                  error={caseError}
                  submittingAction={submittingAction}
                  onSelectClaim={openClaim}
                  onAddEvidence={handleAddEvidence}
                  onSubmitReview={handleSubmitReview}
                  onClose={() => {
                    setSelectedClaimId(null);
                    setCaseDetail(null);
                  }}
                />
              </div>
            </div>
          )}
        </div>
      </main>
      <ReceiptScannerModal
        open={scannerOpen}
        onClose={() => setScannerOpen(false)}
        onSelectClaim={(cid) => void openClaim(cid)}
      />
    </div>
  );
}

const StatCard: React.FC<{
  label: string;
  value: string;
  tone?: 'default' | 'verified' | 'review' | 'alert';
}> = ({ label, value, tone = 'default' }) => {
  const color =
    tone === 'verified'
      ? 'text-verified'
      : tone === 'review'
      ? 'text-review'
      : tone === 'alert'
      ? 'text-alert'
      : 'text-ink';
  return (
    <div className="rounded-xl border border-border bg-surface px-4 py-3 shadow-sm">
      <p className="text-[11px] font-medium uppercase tracking-wider text-muted">{label}</p>
      <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${color}`}>{value}</p>
    </div>
  );
};
