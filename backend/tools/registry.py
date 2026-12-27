"""Read-only, session-scoped evidence tools for AITBAAR AI.

Both the local deterministic verifier and the Vertex AI Gemini tool-calling
agent MUST go through these functions so every source lookup is typed,
bounded, read-only, and logged in the public audit trail.

Deferred evidence is NEVER returned here until explicitly added to the
active session ledger through the evidence update endpoint.
"""

from __future__ import annotations

import re
import uuid
from typing import Any

from backend.domain.models import (
    Account,
    AuditEvent,
    ClaimRecord,
    MerchantTransaction,
    OfferTerm,
)
from backend.storage import SessionState, now_pkt_iso


def normalize_invoice_ref(raw: str | None) -> str:
    """Normalize invoice formatting (case, spaces, punctuation) for comparison."""
    if not raw:
        return ""
    cleaned = re.sub(r"[^A-Z0-9]", "", raw.upper())
    # Strip leading INV prefix if followed by merchant code or digits
    if cleaned.startswith("INV") and len(cleaned) > 5:
        cleaned = cleaned[3:]
    return cleaned


def is_unreadable_ref(raw: str | None) -> bool:
    if not raw:
        return True
    upper = raw.upper()
    return "UNREADABLE" in upper or "###" in upper or "???" in upper or len(normalize_invoice_ref(raw)) < 4


class EvidenceToolbox:
    """Read-only evidence tools scoped to a single SessionState."""

    def __init__(
        self,
        session: SessionState,
        *,
        default_origin: str = "deterministic_check",
        run_id: str | None = None,
    ) -> None:
        self.session = session
        self.default_origin = default_origin
        self.run_id = run_id
        self.events: list[AuditEvent] = []
        self.fetched_claim_ids: set[str] = set()
        self.fetched_receipt_ids: set[str] = set()
        self.fetched_transaction_ids: set[str] = set()
        self.fetched_offer_ids: set[str] = set()
        self.fetched_clause_ids: set[str] = set()
        self.find_related_called: bool = False

    def _record(
        self,
        tool_name: str,
        input_summary: str,
        returned_ids: list[str],
        outcome: str,
        matching_facts: list[str] | None = None,
        policy_applied: str | None = None,
        origin: str | None = None,
    ) -> AuditEvent:
        event = AuditEvent(
            event_id=f"EVT-{uuid.uuid4().hex[:8].upper()}",
            timestamp=now_pkt_iso(),
            tool_name=tool_name,
            input_summary=input_summary,
            returned_record_ids=returned_ids,
            matching_facts=matching_facts or [],
            policy_applied=policy_applied,
            outcome=outcome,
            origin=(origin or self.default_origin),  # type: ignore[arg-type]
            run_id=self.run_id,
        )
        self.events.append(event)
        return event

    def get_claims(self, claim_ids: list[str] | None = None) -> list[dict[str, Any]]:
        """Fetch claims and basic account contact tokens (read-only)."""
        bundle = self.session.bundle
        if claim_ids:
            requested = [cid for cid in claim_ids if cid in bundle.claims]
        else:
            requested = list(bundle.claim_order)

        results: list[dict[str, Any]] = []
        for cid in requested:
            claim: ClaimRecord = bundle.claims[cid]
            account: Account = bundle.accounts[claim.account_id]
            self.fetched_claim_ids.add(claim.claim_id)
            self.fetched_receipt_ids.add(claim.receipt.receipt_id)
            results.append(
                {
                    "claim": claim.model_dump(),
                    "account": account.model_dump(),
                }
            )

        self._record(
            tool_name="get_claims",
            input_summary=f"claim_ids={'ALL' if not claim_ids else f'{len(requested)} selected'}",
            returned_ids=[r["claim"]["claim_id"] for r in results],
            outcome=f"Retrieved {len(results)} claim record(s) with receipt and account contact tokens.",
        )
        return results

    def lookup_transactions(
        self,
        transaction_ids: list[str] | None = None,
        merchant_ids: list[str] | None = None,
        invoice_refs: list[str] | None = None,
    ) -> list[dict[str, Any]]:
        """Search active merchant ledger transactions (deferred records excluded)."""
        txns = self.session.bundle.transactions
        norm_invoices = {normalize_invoice_ref(r) for r in (invoice_refs or []) if not is_unreadable_ref(r)}
        txn_id_set = set(transaction_ids or [])
        merchant_id_set = set(merchant_ids or [])

        matched: list[MerchantTransaction] = []
        for tx in txns.values():
            if not txn_id_set and not merchant_id_set and not norm_invoices:
                matched.append(tx)
                continue
            if tx.transaction_id in txn_id_set:
                matched.append(tx)
                continue
            if norm_invoices and normalize_invoice_ref(tx.invoice_ref) in norm_invoices:
                if not merchant_id_set or tx.merchant_id in merchant_id_set:
                    matched.append(tx)
                    continue
            if merchant_id_set and not txn_id_set and not norm_invoices and tx.merchant_id in merchant_id_set:
                matched.append(tx)

        for tx in matched:
            self.fetched_transaction_ids.add(tx.transaction_id)

        parts = []
        if txn_id_set:
            parts.append(f"txn_ids={len(txn_id_set)}")
        if merchant_id_set:
            parts.append(f"merchants={len(merchant_id_set)}")
        if norm_invoices:
            parts.append(f"invoices={len(norm_invoices)}")
        summary = ", ".join(parts) if parts else "ALL active ledger transactions"

        self._record(
            tool_name="lookup_transactions",
            input_summary=summary,
            returned_ids=[tx.transaction_id for tx in matched],
            outcome=f"Matched {len(matched)} settled/active merchant ledger transaction(s).",
        )
        return [tx.model_dump() for tx in matched]

    def get_offer_terms(self, offer_ids: list[str] | None = None) -> list[dict[str, Any]]:
        """Fetch versioned offer terms and exact policy clause text."""
        offers = self.session.bundle.offers
        ids = [oid for oid in (offer_ids or list(offers.keys())) if oid in offers]
        results: list[dict[str, Any]] = []
        for oid in ids:
            offer: OfferTerm = offers[oid]
            self.fetched_offer_ids.add(offer.offer_id)
            for clause in offer.clauses:
                self.fetched_clause_ids.add(clause.clause_id)
            results.append(offer.model_dump())

        self._record(
            tool_name="get_offer_terms",
            input_summary=f"offer_ids={ids}",
            returned_ids=ids,
            policy_applied=", ".join(ids),
            outcome=f"Loaded {len(results)} versioned offer policy record(s).",
        )
        return results

    def find_related_claims(self, claim_ids: list[str] | None = None) -> dict[str, Any]:
        """Find candidate cross-claim links by canonical transaction, invoice, or contact token."""
        self.find_related_called = True
        bundle = self.session.bundle
        targets = set(claim_ids or bundle.claims.keys())
        all_claims = list(bundle.claims.values())

        shared_txns: list[dict[str, Any]] = []
        shared_invoices: list[dict[str, Any]] = []
        shared_contacts: list[dict[str, Any]] = []

        for i in range(len(all_claims)):
            for j in range(i + 1, len(all_claims)):
                a, b = all_claims[i], all_claims[j]
                if a.claim_id not in targets and b.claim_id not in targets:
                    continue
                acc_a = bundle.accounts[a.account_id]
                acc_b = bundle.accounts[b.account_id]

                # Canonical transaction match
                if (
                    a.receipt.claimed_transaction_id
                    and a.receipt.claimed_transaction_id == b.receipt.claimed_transaction_id
                    and a.receipt.claimed_transaction_id in bundle.transactions
                ):
                    shared_txns.append(
                        {
                            "claim_a": a.claim_id,
                            "claim_b": b.claim_id,
                            "transaction_id": a.receipt.claimed_transaction_id,
                        }
                    )

                # Same merchant + normalized invoice (candidate collision)
                inv_a = normalize_invoice_ref(a.receipt.raw_invoice_text)
                inv_b = normalize_invoice_ref(b.receipt.raw_invoice_text)
                if (
                    not is_unreadable_ref(a.receipt.raw_invoice_text)
                    and not is_unreadable_ref(b.receipt.raw_invoice_text)
                    and a.receipt.merchant_id == b.receipt.merchant_id
                    and inv_a == inv_b
                ):
                    shared_invoices.append(
                        {
                            "claim_a": a.claim_id,
                            "claim_b": b.claim_id,
                            "merchant_id": a.receipt.merchant_id,
                            "normalized_invoice": inv_a,
                            "branch_a": a.receipt.branch_id,
                            "branch_b": b.receipt.branch_id,
                        }
                    )

                # Shared contact (informational only)
                if acc_a.account_id != acc_b.account_id and (
                    acc_a.phone_token == acc_b.phone_token
                    or acc_a.address_token == acc_b.address_token
                ):
                    reasons = []
                    if acc_a.phone_token == acc_b.phone_token:
                        reasons.append(f"phone={acc_a.phone_token}")
                    if acc_a.address_token == acc_b.address_token:
                        reasons.append(f"address={acc_a.address_token}")
                    shared_contacts.append(
                        {
                            "claim_a": a.claim_id,
                            "claim_b": b.claim_id,
                            "account_a": acc_a.account_id,
                            "account_b": acc_b.account_id,
                            "shared_attributes": reasons,
                        }
                    )

        related_ids = sorted(
            {
                item[k]
                for group in (shared_txns, shared_invoices, shared_contacts)
                for item in group
                for k in ("claim_a", "claim_b")
            }
        )
        self._record(
            tool_name="find_related_claims",
            input_summary=f"scope={len(targets)} claim(s)",
            returned_ids=related_ids,
            matching_facts=[
                f"shared_canonical_transactions={len(shared_txns)}",
                f"shared_merchant_invoices={len(shared_invoices)}",
                f"shared_household_contacts={len(shared_contacts)}",
            ],
            outcome=(
                f"Found {len(shared_txns)} canonical reuse pair(s), "
                f"{len(shared_invoices)} shared-invoice pair(s), and "
                f"{len(shared_contacts)} shared-contact pair(s)."
            ),
        )
        return {
            "shared_transactions": shared_txns,
            "shared_invoices": shared_invoices,
            "shared_contacts": shared_contacts,
        }
