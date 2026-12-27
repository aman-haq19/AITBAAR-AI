import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  GitCompare,
  ScanLine,
  Upload,
  X,
} from 'lucide-react';
import {
  compareReceiptWithClaims,
  scanReceiptImage,
  type ReceiptScanResult,
} from '../api';
import type { ReceiptCompareResponse } from '../types';

interface Props {
  open: boolean;
  onClose: () => void;
  onSelectClaim: (claimId: string) => void;
}

export const ReceiptScannerModal: React.FC<Props> = ({ open, onClose, onSelectClaim }) => {
  const [preview, setPreview] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>('image/png');
  const [scanning, setScanning] = useState(false);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<ReceiptScanResult | null>(null);
  const [comparison, setComparison] = useState<ReceiptCompareResponse | null>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    setError(null);
    setResult(null);
    setComparison(null);
    if (!file) return;
    if (!['image/png', 'image/jpeg', 'image/webp'].includes(file.type)) {
      setError('Unsupported file type. Use PNG, JPEG, or WebP synthetic receipts.');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      setError('Image exceeds the 2 MB limit.');
      return;
    }
    setMimeType(file.type);
    const reader = new FileReader();
    reader.onload = () => {
      setPreview(String(reader.result));
    };
    reader.readAsDataURL(file);
  };

  const handleScan = async () => {
    if (!preview) return;
    setScanning(true);
    setError(null);
    setResult(null);
    setComparison(null);
    try {
      const res = await scanReceiptImage(preview, mimeType);
      setResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Receipt scan failed.');
    } finally {
      setScanning(false);
    }
  };

  const handleCompare = async () => {
    if (!result) return;
    setComparing(true);
    setError(null);
    try {
      const res = await compareReceiptWithClaims({
        merchant_name: result.merchant_name,
        branch_id: result.branch_id,
        invoice_ref: result.invoice_ref,
        amount_pkr: result.amount_pkr,
        purchase_date: result.purchase_date,
      });
      setComparison(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Comparison failed.');
    } finally {
      setComparing(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-label="Synthetic Receipt Scanner"
    >
      <div className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-xl border border-border bg-surface p-5 shadow-xl">
        <div className="flex items-start justify-between gap-2 border-b border-border pb-3">
          <div className="flex items-center gap-2">
            <ScanLine className="h-5 w-5 text-verified" aria-hidden="true" />
            <div>
              <h2 className="text-sm font-bold text-ink">AI Synthetic Receipt Scanner</h2>
              <p className="text-[11px] text-muted">
                Powered by Vertex AI Gemini multimodal. Images are processed in memory only and never stored.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-border p-1 text-muted hover:bg-canvas hover:text-ink"
            aria-label="Close scanner"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-3">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-lg border border-dashed border-border bg-canvas/50 px-4 py-6 text-center hover:border-verified/60">
            <Upload className="mb-2 h-6 w-6 text-muted" aria-hidden="true" />
            <span className="text-xs font-semibold text-ink">Select synthetic receipt image</span>
            <span className="mt-0.5 text-[11px] text-muted">PNG, JPEG, or WebP · max 2 MB · no real PII</span>
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleFileChange}
              className="sr-only"
            />
          </label>

          {preview && (
            <div className="flex items-center justify-between gap-3 rounded-lg border border-border bg-canvas/40 p-2.5">
              <img
                src={preview}
                alt="Selected synthetic receipt preview"
                className="h-16 w-16 rounded border border-border bg-white object-cover"
              />
              <button
                type="button"
                disabled={scanning}
                onClick={() => void handleScan()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-verified px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
              >
                <ScanLine className="h-3.5 w-3.5" aria-hidden="true" />
                {scanning ? 'Extracting fields...' : 'Extract with Gemini'}
              </button>
            </div>
          )}

          {error && (
            <div className="flex items-start gap-2 rounded-lg border border-alert/30 bg-alert-soft px-3 py-2 text-xs text-alert">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {result && (
            <div className="rounded-lg border border-verified/30 bg-verified-soft/50 p-3 text-xs">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-verified">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  Extracted Fields ({result.confidence} confidence)
                </span>
                <span className="font-mono text-[10px] text-muted">{result.model_used}</span>
              </div>
              <dl className="grid grid-cols-2 gap-x-4 gap-y-1.5">
                <div>
                  <dt className="text-muted">Merchant</dt>
                  <dd className="font-medium text-ink">{result.merchant_name ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Branch ID</dt>
                  <dd className="font-mono text-ink">{result.branch_id ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Invoice Ref</dt>
                  <dd className="font-mono text-ink">{result.invoice_ref ?? '—'}</dd>
                </div>
                <div>
                  <dt className="text-muted">Amount (PKR)</dt>
                  <dd className="font-mono tabular-nums text-ink">
                    {result.amount_pkr ? `PKR ${result.amount_pkr.toLocaleString()}` : '—'}
                  </dd>
                </div>
                <div>
                  <dt className="text-muted">Purchase Date</dt>
                  <dd className="font-mono text-ink">{result.purchase_date ?? '—'}</dd>
                </div>
              </dl>
              {result.notes && <p className="mt-2 text-[11px] text-muted">{result.notes}</p>}
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-verified/20 pt-2.5">
                <p className="text-[10px] text-verified">{result.privacy_notice}</p>
                <button
                  type="button"
                  disabled={comparing}
                  onClick={() => void handleCompare()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-ink px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:opacity-60"
                >
                  <GitCompare className="h-3.5 w-3.5" aria-hidden="true" />
                  {comparing ? 'Comparing...' : 'Compare with existing claims'}
                </button>
              </div>
            </div>
          )}

          {comparison && (
            <div className="rounded-lg border border-border bg-canvas/50 p-3 text-xs">
              <p className="font-semibold text-ink">{comparison.summary}</p>
              <p className="mt-0.5 text-[11px] text-muted">{comparison.disclaimer}</p>
              {comparison.candidates.length > 0 && (
                <div className="mt-2.5 space-y-2">
                  {comparison.candidates.map((cand) => (
                    <div
                      key={cand.claim_id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border bg-surface p-2.5"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-mono font-bold text-ink">{cand.claim_id}</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${
                              cand.severity === 'EXACT_MATCH'
                                ? 'bg-alert-soft text-alert'
                                : 'bg-review-soft text-review'
                            }`}
                          >
                            {cand.severity.replace('_', ' ')}
                          </span>
                          <span className="font-mono text-[11px] text-muted">
                            {cand.transaction_id ?? 'No TXN'}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-verified">
                          {cand.match_reasons.join(' · ')}
                        </p>
                        {cand.differences.length > 0 && (
                          <p className="text-[11px] text-review">
                            Diffs: {cand.differences.join(' · ')}
                          </p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          onSelectClaim(cand.claim_id);
                          onClose();
                        }}
                        className="inline-flex items-center gap-1 rounded border border-verified/40 bg-verified-soft px-2.5 py-1 text-[11px] font-semibold text-verified hover:bg-teal-100"
                      >
                        Open {cand.claim_id}
                        <ArrowRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
