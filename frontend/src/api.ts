import type {
  AuditLogResponse,
  BatchInvestigationResponse,
  CaseDetailResponse,
  EvidenceUpdateResponse,
  QueueResponse,
  ReceiptCompareResponse,
  ReviewActionResponse,
} from './types';

const SESSION_KEY = 'aitbaar_demo_session_id';

export function getOrInitSessionId(): string {
  let sid = window.localStorage.getItem(SESSION_KEY);
  if (!sid) {
    const rand = Math.random().toString(36).slice(2, 10);
    sid = `web-${rand}`;
    window.localStorage.setItem(SESSION_KEY, sid);
  }
  return sid;
}

async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const sid = getOrInitSessionId();
  const res = await fetch(path, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      'X-Session-Id': sid,
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    let message = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        message = String(errBody.detail);
      }
    } catch {
      // ignore non-json error bodies
    }
    throw new Error(message);
  }
  return (await res.json()) as T;
}

export function fetchQueue(): Promise<QueueResponse> {
  return apiFetch<QueueResponse>('/api/queue');
}

export function runBatchInvestigation(claimIds?: string[]): Promise<BatchInvestigationResponse> {
  return apiFetch<BatchInvestigationResponse>('/api/investigate', {
    method: 'POST',
    body: JSON.stringify(claimIds ? { claim_ids: claimIds } : {}),
  });
}

export function fetchCaseDetail(claimId: string): Promise<CaseDetailResponse> {
  return apiFetch<CaseDetailResponse>(`/api/cases/${encodeURIComponent(claimId)}`);
}

export function fetchAuditLog(): Promise<AuditLogResponse> {
  return apiFetch<AuditLogResponse>('/api/audit');
}

export function resetDemoSession(): Promise<QueueResponse> {
  return apiFetch<QueueResponse>('/api/session/reset', {
    method: 'POST',
  });
}

export function addDeferredMerchantEvidence(claimId: string): Promise<EvidenceUpdateResponse> {
  return apiFetch<EvidenceUpdateResponse>(`/api/cases/${encodeURIComponent(claimId)}/evidence`, {
    method: 'POST',
    body: JSON.stringify({ use_deferred_record: true }),
  });
}

export function submitHumanReview(
  claimId: string,
  payload: {
    action: 'APPROVE' | 'OVERRIDE' | 'REQUEST_EVIDENCE';
    expected_revision: number;
    reason: string;
    idempotency_key: string;
  }
): Promise<ReviewActionResponse> {
  return apiFetch<ReviewActionResponse>(`/api/cases/${encodeURIComponent(claimId)}/review`, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

export function exportInvestigationReport(): Promise<Record<string, unknown>> {
  return apiFetch<Record<string, unknown>>('/api/export/report');
}

export interface ReceiptScanResult {
  mode: string;
  model_used: string;
  merchant_name: string | null;
  branch_id: string | null;
  invoice_ref: string | null;
  amount_pkr: number | null;
  purchase_date: string | null;
  confidence: 'HIGH' | 'MEDIUM' | 'LOW';
  notes: string;
  privacy_notice: string;
}

export function scanReceiptImage(
  imageBase64: string,
  mimeType: string
): Promise<ReceiptScanResult> {
  return apiFetch<ReceiptScanResult>('/api/receipts/scan', {
    method: 'POST',
    body: JSON.stringify({ image_base64: imageBase64, mime_type: mimeType }),
  });
}

export function compareReceiptWithClaims(payload: {
  merchant_name?: string | null;
  branch_id?: string | null;
  invoice_ref?: string | null;
  amount_pkr?: number | null;
  purchase_date?: string | null;
}): Promise<ReceiptCompareResponse> {
  return apiFetch<ReceiptCompareResponse>('/api/receipts/compare', {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}
