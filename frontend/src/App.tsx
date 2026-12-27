import { Progress } from './components/Progress';
import { BrandLogo } from './components/BrandLogo';
import { AnalyticsPanel } from './components/AnalyticsPanel';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ClipboardList,
  Download,
  Globe,
  Info,
  Moon,
  Network,
  PanelLeftClose,
  PanelLeftOpen,
  Play,
  RefreshCw,
  RotateCcw,
  ScanLine,
  Search,
  ShieldCheck,
  Sun,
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
  const [refreshing, setRefreshing] = useState(false);
  const [warning, setWarning] = useState(false);
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [theme, setTheme] = useState<'light' | 'dark'>(() => {
    const saved = window.localStorage.getItem('aitbaar_theme');
    if (saved === 'dark' || saved === 'light') return saved;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  });
  const request = useRef(0);
  const selected = useRef<string | null>(null);
  const labels = {
    en: ['Claim','Merchant / date','Reward','Result','Review recommended','Awaiting action','Approved','Overridden','Claims checked','Model calls','Server checks','Warnings','Refresh data','Back to queue','Investigation Overview','Review claims, verify evidence and identify linked activity.'],
    ur: ['دعویٰ','کاروبار / تاریخ','انعام','نتیجہ','جائزے کی سفارش','زیرِ جائزہ','منظور شدہ','تبدیل شدہ','جانچ مکمل','ماڈل کالز','سرور کی جانچ','تنبیہات','دوبارہ لوڈ کریں','فہرست پر واپس','تحقیقاتی جائزہ','دعووں کا جائزہ لیں، ثبوت کی تصدیق کریں اور منسلک سرگرمی شناخت کریں۔'],
    ps: ['غوښتنه','پلورونکی / نېټه','انعام','پایله','د ارزونې وړاندیز','د پرېکړې په تمه','منل شوي','بدل شوي','ارزول شوې غوښتنې','د ماډل غوښتنې','د سرور ارزونې','خبرتیاوې','بیا یې راواخلئ','لست ته ستنېدل','د څېړنې لنډیز','غوښتنې وڅېړئ، شواهد تایید کړئ او تړلي فعالیتونه ومومئ.']
  }[lang];

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    window.localStorage.setItem('aitbaar_theme', theme);
  }, [theme]);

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

  const readCase = useCallback(async (id: string) => {
    const token = ++request.current;
    setLoadingCase(true);
    setCaseError(null);
    try {
      const detail = await fetchCaseDetail(id);
      if (request.current === token) setCaseDetail(detail);
    } catch (err) {
      if (request.current === token) setCaseError(err instanceof Error ? err.message : 'Failed to load case details.');
    } finally {
      if (request.current === token) setLoadingCase(false);
    }
  }, []);

  const openClaim = useCallback(async (claimId: string) => {
    selected.current = claimId;
    setSelectedClaimId(claimId);
    setActiveTab(tab => tab === 'review' ? 'review' : 'queue');
    setCaseDetail(null);
    const pending = readCase(claimId);
    if (window.innerWidth < 1024) requestAnimationFrame(() => document.getElementById('detail')?.scrollIntoView({block:'start'}));
    await pending;
  }, [readCase]);

  const closeCase = () => {
    request.current++;
    selected.current = null;
    setSelectedClaimId(null);
    setLoadingCase(false);
    setCaseDetail(null);
    setCaseError(null);
  };

  const handleInvestigate = async () => {
    setInvestigating(true);
    setError(null);
    setBanner(null);
    setWarning(false);
    try {
      const res = await runBatchInvestigation();
      setRefreshing(true);
      setWarning(res.error_count > 0 || res.execution_status === 'degraded' || res.execution_status === 'live_no_tools');
      const model = res.model_tool_call_count ?? res.tool_events.filter(e=>e.origin==='model_tool_call').length;
      const checks = res.deterministic_check_count ?? res.tool_events.filter(e=>e.origin==='deterministic_check').length;
      setBanner([`${labels[8]} · ${res.investigated_count}`, `${labels[9]} · ${model}`, `${labels[10]} · ${checks}`,
        res.error_count ? `${labels[11]} · ${res.error_count}` : ''].filter(Boolean).join('   /   '));
      await loadQueueAndAudit();
      const id = selected.current ?? res.assessments[0]?.claim_id;
      if (id) {
        selected.current = id;
        setSelectedClaimId(id);
        await readCase(id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Investigation request failed.');
    } finally {
      setRefreshing(false);
      setInvestigating(false);
    }
  };

  const handleExportReport = async () => {
    setWarning(false);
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
    setWarning(false);
    try {
      const q = await resetDemoSession();
      setQueue(q);
      setAuditEvents([]);
      closeCase();
      setActiveTab('queue');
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
    setWarning(false);
    try {
      const res = await addDeferredMerchantEvidence(claimId);
      setBanner(`Evidence added for ${claimId}. Reinvestigated: ${res.change_summary}`);
      await loadQueueAndAudit();
      if (selected.current === claimId) await readCase(claimId);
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
    setWarning(false);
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
      if (selected.current === claimId) await readCase(claimId);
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
  if (!queue && loadingQueue) return <main className="splash"><div><div className="mb-4 flex justify-center"><BrandLogo variant="loader" size={56} tone={theme === 'dark' ? 'dark' : 'light'} /></div><div className="wordmark">AITBAAR AI</div><Progress lang={lang} stage="boot"/></div></main>;

  return (
    <div className="desk flex min-h-screen flex-col bg-canvas text-ink lg:flex-row">
      {/* Sidebar */}
      <aside className={`flex w-full shrink-0 flex-col border-b border-border bg-surface transition-all duration-200 lg:border-b-0 lg:border-r ${sidebarCollapsed ? 'lg:w-[74px]' : 'lg:w-64'}`}>
        <div className="flex items-center justify-between gap-2 border-b border-border px-4 py-4">
          <div className="flex items-center gap-2.5 overflow-hidden">
            <BrandLogo variant="icon" size={34} tone="dark" />
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <h1 className="truncate text-sm font-bold tracking-tight text-white">AITBAAR AI</h1>
                <p className="truncate text-[11px]">{t.brandSubtitle}</p>
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            className="hidden rounded-md p-1 text-teal-100 hover:bg-white/10 lg:inline-flex"
            aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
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

          <div className="actions flex flex-wrap items-center gap-2">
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
              onClick={() => setTheme((cur) => (cur === 'dark' ? 'light' : 'dark'))}
              className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-border bg-surface text-ink hover:bg-canvas"
              aria-label={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
              title={theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4 text-muted" />}
            </button>
            <button
              type="button"
              disabled={investigating || resetting || !queue} onClick={() => setScannerOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas"
            >
              <ScanLine className="h-3.5 w-3.5 text-verified" aria-hidden="true" />
              {t.scanReceipt}
            </button>
            <button
              type="button"
              onClick={() => void handleExportReport()}
              disabled={!queue || investigating || submittingAction || resetting}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
              {t.exportReport}
            </button>
            <button
              type="button"
              onClick={handleReset}
              disabled={resetting || investigating || loadingQueue || submittingAction || !queue}
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-surface px-3 py-2 text-xs font-semibold text-ink hover:bg-canvas disabled:opacity-50"
            >
              <RotateCcw className={`h-3.5 w-3.5 ${resetting ? 'animate-spin' : ''}`} aria-hidden="true" />
              {t.resetSession}
            </button>
            <button
              type="button"
              onClick={handleInvestigate}
              disabled={investigating || loadingQueue || resetting || submittingAction || !queue}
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
                {labels[12]}
              </button>
            </div>
          )}

          {investigating && <Progress lang={lang} stage={refreshing ? 'refresh' : 'run'}/>}
          {!investigating && banner && (
            <div role="status" className={'notice '+(warning ? 'warn' : '')}>
              <span className="flex items-center gap-2">
                {warning ? <AlertTriangle size={16}/> : <CheckCircle2 size={16}/>}
                {banner}
              </span>
              <button type="button" onClick={() => setBanner(null)} className="text-verified/70 hover:text-verified">
                Dismiss
              </button>
            </div>
          )}

          {/* Concise Investigation Overview header */}
          <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-base font-bold tracking-tight text-ink">{labels[14]}</h2>
              <p className="text-xs text-muted">{labels[15]}</p>
            </div>
          </div>

          {/* Clickable Computed Stats Row */}
          {stats && (
            <div className="mb-4 space-y-2">
              <div className="metrics">
                <StatCard
                  label={t.statInvestigated}
                  value={`${stats.investigated_count}/${stats.total_claims}`}
                  onClick={() => { setActiveTab('queue'); setFilter('ALL'); }}
                />
                <StatCard
                  label={t.statClear}
                  value={String(stats.clear_count)}
                  tone="verified"
                  active={activeTab === 'queue' && filter === 'CLEAR'}
                  onClick={() => { setActiveTab('queue'); setFilter('CLEAR'); }}
                />
                <StatCard
                  label={labels[4]}
                  value={String(stats.review_count)}
                  tone="review"
                  active={activeTab === 'queue' && filter === 'REVIEW'}
                  onClick={() => { setActiveTab('queue'); setFilter('REVIEW'); }}
                />
                <StatCard
                  label={t.statNeedsEv}
                  value={String(stats.needs_evidence_count)}
                  tone="review"
                  active={activeTab === 'queue' && filter === 'NEEDS_EVIDENCE'}
                  onClick={() => { setActiveTab('queue'); setFilter('NEEDS_EVIDENCE'); }}
                />
                <StatCard
                  label={t.statIneligible}
                  value={String(stats.ineligible_count)}
                  tone="alert"
                  active={activeTab === 'queue' && filter === 'INELIGIBLE'}
                  onClick={() => { setActiveTab('queue'); setFilter('INELIGIBLE'); }}
                />
                <StatCard
                  label={t.statReuseGroups}
                  value={String(stats.reuse_component_count)}
                  tone="alert"
                  active={activeTab === 'groups'}
                  onClick={() => setActiveTab('groups')}
                />
              </div>
              {stats.investigated_count > 0 && (
                <div className="workload">
                  <button onClick={()=>{setActiveTab('review');setSearch('');}}>{labels[5]} <b>{stats.awaiting_human_review_count}</b> ↗</button>
                  <span>{labels[6]} <b>{stats.approved_count}</b></span>
                  <span>{labels[7]} <b>{stats.overridden_count}</b></span>
                </div>
              )}
            </div>
          )}

          {/* Real-data collapsible Analytics Charts */}
          {stats && stats.investigated_count > 0 && (
            <AnalyticsPanel
              stats={stats}
              onFilterRecommendation={(rec) => {
                setActiveTab('queue');
                setFilter(rec);
              }}
              onOpenGroups={() => setActiveTab('groups')}
              onOpenReview={() => {
                setActiveTab('review');
                setSearch('');
              }}
              labels={{
                title: lang === 'ur' ? 'تجزیاتی خلاصہ (حقیقی ڈیٹا)' : lang === 'ps' ? 'تحلیلي لنډیز (اصلي ډیټا)' : 'Analytics Overview (Live Data)',
                outcomeTitle: lang === 'ur' ? 'دعووں کے نتائج' : lang === 'ps' ? 'د غوښتنو پایلې' : 'Claim Outcome Distribution',
                workflowTitle: lang === 'ur' ? 'جائزہ ورک فلو' : lang === 'ps' ? 'د بیاکتنې جریان' : 'Review Workflow Summary',
                linksTitle: lang === 'ur' ? 'ثبوت کے روابط' : lang === 'ps' ? 'د شواهدو اړیکې' : 'Evidence Relationships',
                clear: t.statClear,
                review: labels[4],
                needsEv: t.statNeedsEv,
                ineligible: t.statIneligible,
                awaiting: labels[5],
                approved: labels[6],
                overridden: labels[7],
                reusedPairs: lang === 'ur' ? 'دوبارہ استعمال شدہ خریداریاں' : lang === 'ps' ? 'بیا کارول شوي پیرودونه' : 'Reused purchases',
                ambigInvoices: lang === 'ur' ? 'مبہم انوائس ٹکراؤ' : lang === 'ps' ? 'مبهم انوائسونه' : 'Ambiguous invoices',
                familyContacts: lang === 'ur' ? 'خاندانی رابطے (صفر جرمانہ)' : lang === 'ps' ? 'کورنۍ اړیکې (صفر جریمه)' : 'Shared contacts (0 penalty)',
                show: lang === 'ur' ? 'دکھائیں' : lang === 'ps' ? 'ښودل' : 'Show',
                hide: lang === 'ur' ? 'چھپائیں' : lang === 'ps' ? 'پټول' : 'Hide',
              }}
            />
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
                      <Search className="absolute start-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted" aria-hidden="true" />
                      <input
                        type="text"
                        value={search}
                        onChange={(e) => setSearch(e.target.value)}
                        aria-label={t.searchPlaceholder} placeholder={t.searchPlaceholder}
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

                  <div className="claim-list max-h-[68vh] overflow-y-auto">
                    <table className="w-full text-left text-xs">
                      <thead className="sticky top-0 z-10 border-b border-border bg-canvas/95 text-[11px] uppercase tracking-wider text-muted backdrop-blur">
                        <tr>
                          <th className="px-3.5 py-2.5">{labels[0]}</th>
                          <th className="px-3.5 py-2.5">{labels[1]}</th>
                          <th className="px-3.5 py-2.5 text-right">{labels[2]}</th>
                          <th className="px-3.5 py-2.5">{labels[3]}</th>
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
                                tabIndex={0}
                                aria-selected={selected}
                                onKeyDown={e=>{ if(e.key==='Enter' || e.key===' '){ e.preventDefault(); void openClaim(c.claim_id); } }}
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
              <div id="detail" className="min-w-0 lg:col-span-5">
                {selectedClaimId && <button className="mb-3 text-xs font-semibold text-verified lg:hidden" onClick={()=>document.querySelector('.claim-list')?.scrollIntoView()}>{labels[13]}</button>}
                <CaseDetailPanel key={activeTab+'-'+selectedClaimId}
                  detail={caseDetail}
                  loading={loadingCase}
                  error={caseError}
                  submittingAction={submittingAction || investigating || resetting}
                  onSelectClaim={openClaim}
                  onAddEvidence={handleAddEvidence}
                  onSubmitReview={handleSubmitReview}
                  onClose={closeCase}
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
  active?: boolean;
  onClick?: () => void;
}> = ({ label, value, tone = 'default', active = false, onClick }) => {
  const color =
    tone === 'verified'
      ? 'text-verified'
      : tone === 'review'
      ? 'text-review'
      : tone === 'alert'
      ? 'text-alert'
      : 'text-ink';
  return (
    <button
      type="button"
      onClick={onClick}
      className={`metric ${tone} ${active ? 'ring-2 ring-inset ring-verified/50 bg-verified-soft/40 rounded-lg' : ''}`}
      aria-pressed={active}
    >
      <p className="text-xs font-medium text-muted">{label}</p>
      <p className={`mt-1 font-mono text-xl font-bold tabular-nums ${color}`}>{value}</p>
    </button>
  );
};
