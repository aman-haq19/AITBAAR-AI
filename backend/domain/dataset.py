"""Deterministic synthetic dataset generator for AITBAAR AI.

Strictly follows the contract in bran.md:
- 30 synthetic reward claims with NO PII and NO runtime answer flags.
- Integer PKR amounts, explicit +05:00 time zone, fixed dates within demo policies.
- Supports alternate seeds, shuffled claim order, and ID remapping for invariant tests.
- Deferred merchant evidence for the branch collision is stored in a separate
  structure that is NOT exposed to the investigation tools until explicitly released.
"""

from __future__ import annotations

import random
from dataclasses import dataclass, field

from backend.domain.models import (
    Account,
    ClaimRecord,
    MerchantTransaction,
    OfferClause,
    OfferTerm,
    ReceiptSubmission,
)

DEFAULT_SEED = "buildsprint-2026-v1"
PKT_OFFSET = "+05:00"


@dataclass
class DeferredEvidenceItem:
    """Initially unavailable evidence record stored outside active ledger."""

    claim_id: str
    description: str
    transaction: MerchantTransaction
    receipt_branch_id: str


@dataclass
class DatasetBundle:
    seed: str
    accounts: dict[str, Account]
    offers: dict[str, OfferTerm]
    transactions: dict[str, MerchantTransaction]
    claims: dict[str, ClaimRecord]
    claim_order: list[str]
    deferred_evidence: dict[str, DeferredEvidenceItem] = field(default_factory=dict)


def _build_offers() -> dict[str, OfferTerm]:
    winter_offer = OfferTerm(
        offer_id="OFFER-WINTER-2026",
        version="2026.12-v1",
        title="Winter Cashback Rewards (December 2026)",
        valid_from="2026-12-01",
        valid_to="2026-12-25",
        min_spend_pkr=1500,
        max_reward_pkr=6000,
        eligible_merchants=[
            "MER-CREST-MART",
            "MER-NORTH-PHARM",
            "MER-INDUS-BOOK",
            "MER-KHYBER-HOME",
            "MER-VALLEY-TECH",
            "MER-PEAK-GROCER",
        ],
        clauses=[
            OfferClause(
                clause_id="OFFER-WINTER-2026#C1",
                title="Purchase Validity Window",
                text=(
                    "Only purchases completed between 2026-12-01 and 2026-12-25 "
                    "(PKT, inclusive) qualify for rewards."
                ),
            ),
            OfferClause(
                clause_id="OFFER-WINTER-2026#C2",
                title="Minimum Qualifying Spend",
                text="Each qualifying purchase receipt must total at least PKR 1,500.",
            ),
            OfferClause(
                clause_id="OFFER-WINTER-2026#C3",
                title="One Reward Per Unique Purchase",
                text=(
                    "Each canonical merchant transaction (merchant, branch, and "
                    "transaction ID) may be rewarded only once across all accounts."
                ),
            ),
            OfferClause(
                clause_id="OFFER-WINTER-2026#C4",
                title="Household Contact Policy",
                text=(
                    "Sharing a phone number or residential address with another account "
                    "does NOT disqualify a claim when each claim uses a distinct verified purchase."
                ),
            ),
            OfferClause(
                clause_id="OFFER-WINTER-2026#C5",
                title="High-Value Manual Review Gate",
                text=(
                    "Any claim requesting a reward of PKR 5,000 or more requires explicit "
                    "human reviewer confirmation before approval."
                ),
            ),
        ],
    )
    return {winter_offer.offer_id: winter_offer}


def generate_dataset(
    seed: str = DEFAULT_SEED,
    *,
    shuffle: bool = False,
    id_prefix: str = "C",
    txn_prefix: str = "TXN",
    account_prefix: str = "ACC",
) -> DatasetBundle:
    """Generate the 30 synthetic reward claims and separate deferred evidence.

    No scenario names, expected verdicts, or special-case labels are attached
    to any runtime object.
    """
    rng = random.Random(seed)
    offers = _build_offers()
    accounts: dict[str, Account] = {}
    transactions: dict[str, MerchantTransaction] = {}
    claims: dict[str, ClaimRecord] = {}
    deferred: dict[str, DeferredEvidenceItem] = {}

    def cid(n: int) -> str:
        return f"{id_prefix}{n:03d}"

    def tid(n: int) -> str:
        return f"{txn_prefix}-{n:03d}"

    def aid(code: str) -> str:
        return f"{account_prefix}-{code}"

    # ------------------------------------------------------------------
    # Group 1 (C001-C006): Three accounts A, B, C reusing 3 transactions
    # A & B -> T1, B & C -> T2, C & A -> T3 (with receipt format variants)
    # ------------------------------------------------------------------
    for code, label in [("R01", "Zainab K. (Syn)"), ("R02", "Hamza T. (Syn)"), ("R03", "Bilal S. (Syn)")]:
        acc_id = aid(code)
        accounts[acc_id] = Account(
            account_id=acc_id,
            display_label=label,
            phone_token=f"PH-SYN-{code}",
            address_token=f"ADDR-SYN-{code}-ST",
            registered_at=f"2026-10-12T10:00:00{PKT_OFFSET}",
        )

    t1, t2, t3 = tid(1), tid(2), tid(3)
    transactions[t1] = MerchantTransaction(
        transaction_id=t1,
        merchant_id="MER-CREST-MART",
        merchant_name="Crest Mart",
        branch_id="BR-PES-01",
        branch_name="University Road Branch",
        invoice_ref="INV-CM-8101",
        amount_pkr=6400,
        purchase_date="2026-12-05",
        purchase_timestamp=f"2026-12-05T14:22:00{PKT_OFFSET}",
    )
    transactions[t2] = MerchantTransaction(
        transaction_id=t2,
        merchant_id="MER-VALLEY-TECH",
        merchant_name="Valley Tech Supply",
        branch_id="BR-PES-02",
        branch_name="Saddar Plaza Branch",
        invoice_ref="INV-VT-4209",
        amount_pkr=8200,
        purchase_date="2026-12-07",
        purchase_timestamp=f"2026-12-07T16:45:00{PKT_OFFSET}",
    )
    transactions[t3] = MerchantTransaction(
        transaction_id=t3,
        merchant_id="MER-KHYBER-HOME",
        merchant_name="Khyber Home Essentials",
        branch_id="BR-PES-03",
        branch_name="Hayatabad Phase 3",
        invoice_ref="INV-KH-5503",
        amount_pkr=5600,
        purchase_date="2026-12-09",
        purchase_timestamp=f"2026-12-09T11:15:00{PKT_OFFSET}",
    )

    reuse_specs = [
        # (num, account_code, txn, raw_invoice_text, raw_amount_text, raw_merchant, variant, reward, day)
        (1, "R01", t1, "INV-CM-8101", "PKR 6,400", "Crest Mart", "standard", 1200, "2026-12-06T09:10:00"),
        (2, "R02", t1, "inv cm 8101", "6400.00 Rs", "CREST MART (PES)", "reformatted_copy", 1200, "2026-12-06T12:30:00"),
        (3, "R02", t2, "INV-VT-4209", "PKR 8,200", "Valley Tech Supply", "standard", 1500, "2026-12-08T10:05:00"),
        (4, "R03", t2, "VT/4209", "PKR8200", "Valley Tech", "abbreviated_copy", 1500, "2026-12-08T15:40:00"),
        (5, "R03", t3, "INV-KH-5503", "PKR 5,600", "Khyber Home Essentials", "standard", 1100, "2026-12-10T09:50:00"),
        (6, "R01", t3, "INV-KH-5503", "PKR 5,600", "Khyber Home Essentials", "standard", 1100, "2026-12-10T18:12:00"),
    ]
    for num, code, txn_id, raw_inv, raw_amt, raw_mer, variant, reward, sub_ts in reuse_specs:
        tx = transactions[txn_id]
        claim_id = cid(num)
        claims[claim_id] = ClaimRecord(
            claim_id=claim_id,
            submitted_at=f"{sub_ts}{PKT_OFFSET}",
            account_id=aid(code),
            offer_id="OFFER-WINTER-2026",
            requested_reward_pkr=reward,
            receipt=ReceiptSubmission(
                receipt_id=f"RCP-{claim_id}",
                raw_invoice_text=raw_inv,
                raw_amount_text=raw_amt,
                raw_merchant_name=raw_mer,
                merchant_id=tx.merchant_id,
                branch_id=tx.branch_id,
                claimed_transaction_id=txn_id,
                declared_amount_pkr=tx.amount_pkr,
                declared_purchase_date=tx.purchase_date,
                format_variant=variant,
            ),
        )

    # ------------------------------------------------------------------
    # Group 2 (C007-C010): Honest family of 4 sharing phone & address
    # Each has a DISTINCT verified merchant transaction
    # ------------------------------------------------------------------
    shared_phone = "PH-SYN-FAM-777"
    shared_addr = "ADDR-SYN-HOUSE-14-HYB"
    family_specs = [
        (7, "F01", "Tariq M. (Syn)", tid(4), "MER-PEAK-GROCER", "Peak Grocer", "BR-HYB-01", "Hayatabad Phase 1", "INV-PG-1101", 3200, "2026-12-03", 600),
        (8, "F02", "Sadia M. (Syn)", tid(5), "MER-NORTH-PHARM", "North Care Pharmacy", "BR-HYB-02", "Hayatabad Phase 4", "INV-NP-2204", 2450, "2026-12-04", 450),
        (9, "F03", "Usman M. (Syn)", tid(6), "MER-INDUS-BOOK", "Indus Books & Stationery", "BR-PES-04", "Tehkal Branch", "INV-IB-3309", 4100, "2026-12-06", 800),
        (10, "F04", "Amina M. (Syn)", tid(7), "MER-CREST-MART", "Crest Mart", "BR-PES-01", "University Road Branch", "INV-CM-8240", 2900, "2026-12-08", 550),
    ]
    for num, code, label, txn_id, m_id, m_name, b_id, b_name, inv, amt, p_date, reward in family_specs:
        acc_id = aid(code)
        accounts[acc_id] = Account(
            account_id=acc_id,
            display_label=label,
            phone_token=shared_phone,
            address_token=shared_addr,
            registered_at=f"2026-09-20T12:00:00{PKT_OFFSET}",
        )
        transactions[txn_id] = MerchantTransaction(
            transaction_id=txn_id,
            merchant_id=m_id,
            merchant_name=m_name,
            branch_id=b_id,
            branch_name=b_name,
            invoice_ref=inv,
            amount_pkr=amt,
            purchase_date=p_date,
            purchase_timestamp=f"{p_date}T13:15:00{PKT_OFFSET}",
        )
        claim_id = cid(num)
        claims[claim_id] = ClaimRecord(
            claim_id=claim_id,
            submitted_at=f"{p_date}T19:00:00{PKT_OFFSET}",
            account_id=acc_id,
            offer_id="OFFER-WINTER-2026",
            requested_reward_pkr=reward,
            receipt=ReceiptSubmission(
                receipt_id=f"RCP-{claim_id}",
                raw_invoice_text=inv,
                raw_amount_text=f"PKR {amt:,}",
                raw_merchant_name=m_name,
                merchant_id=m_id,
                branch_id=b_id,
                claimed_transaction_id=txn_id,
                declared_amount_pkr=amt,
                declared_purchase_date=p_date,
                format_variant="standard",
            ),
        )

    # ------------------------------------------------------------------
    # Group 3 (C011-C012): Branch collision on same invoice number
    # C011 has branch BR-PES-01 + ledger transaction TXN-008.
    # C012 initially lacks branch & ledger confirmation (held in deferred_evidence).
    # ------------------------------------------------------------------
    collision_invoice = "INV-CM-442"
    acc_11, acc_12 = aid("D01"), aid("D02")
    accounts[acc_11] = Account(
        account_id=acc_11,
        display_label="Faisal R. (Syn)",
        phone_token="PH-SYN-D01",
        address_token="ADDR-SYN-D01-ST",
        registered_at=f"2026-10-01T09:00:00{PKT_OFFSET}",
    )
    accounts[acc_12] = Account(
        account_id=acc_12,
        display_label="Nadia H. (Syn)",
        phone_token="PH-SYN-D02",
        address_token="ADDR-SYN-D02-ST",
        registered_at=f"2026-10-02T11:30:00{PKT_OFFSET}",
    )
    transactions[tid(8)] = MerchantTransaction(
        transaction_id=tid(8),
        merchant_id="MER-CREST-MART",
        merchant_name="Crest Mart",
        branch_id="BR-PES-01",
        branch_name="University Road Branch",
        invoice_ref=collision_invoice,
        amount_pkr=3800,
        purchase_date="2026-12-10",
        purchase_timestamp=f"2026-12-10T12:10:00{PKT_OFFSET}",
    )
    claims[cid(11)] = ClaimRecord(
        claim_id=cid(11),
        submitted_at=f"2026-12-10T16:00:00{PKT_OFFSET}",
        account_id=acc_11,
        offer_id="OFFER-WINTER-2026",
        requested_reward_pkr=750,
        receipt=ReceiptSubmission(
            receipt_id=f"RCP-{cid(11)}",
            raw_invoice_text=collision_invoice,
            raw_amount_text="PKR 3,800",
            raw_merchant_name="Crest Mart",
            merchant_id="MER-CREST-MART",
            branch_id="BR-PES-01",
            claimed_transaction_id=tid(8),
            declared_amount_pkr=3800,
            declared_purchase_date="2026-12-10",
        ),
    )
    # C012 has NO branch_id and NO ledger transaction in the initial dataset
    claims[cid(12)] = ClaimRecord(
        claim_id=cid(12),
        submitted_at=f"2026-12-10T17:20:00{PKT_OFFSET}",
        account_id=acc_12,
        offer_id="OFFER-WINTER-2026",
        requested_reward_pkr=750,
        receipt=ReceiptSubmission(
            receipt_id=f"RCP-{cid(12)}",
            raw_invoice_text=collision_invoice,
            raw_amount_text="PKR 3,800",
            raw_merchant_name="Crest Mart",
            merchant_id="MER-CREST-MART",
            branch_id=None,
            claimed_transaction_id=None,
            declared_amount_pkr=3800,
            declared_purchase_date="2026-12-10",
            format_variant="branch_missing",
        ),
        note="Thermal receipt bottom corner faded; branch code not visible.",
    )
    # Deferred evidence — strictly NOT inserted into active ledger yet
    deferred_txn = MerchantTransaction(
        transaction_id=tid(9),
        merchant_id="MER-CREST-MART",
        merchant_name="Crest Mart",
        branch_id="BR-PES-05",
        branch_name="Ring Road Branch",
        invoice_ref=collision_invoice,
        amount_pkr=3800,
        purchase_date="2026-12-10",
        purchase_timestamp=f"2026-12-10T15:48:00{PKT_OFFSET}",
        source="merchant_ledger_update",
    )
    deferred[cid(12)] = DeferredEvidenceItem(
        claim_id=cid(12),
        description=(
            "Late merchant ledger sync confirms Ring Road Branch (BR-PES-05) issued "
            f"a separate settled transaction ({tid(9)}) with invoice {collision_invoice}."
        ),
        transaction=deferred_txn,
        receipt_branch_id="BR-PES-05",
    )

    # ------------------------------------------------------------------
    # C013: Unreadable receipt reference, no reliable lookup
    # ------------------------------------------------------------------
    acc_13 = aid("U01")
    accounts[acc_13] = Account(
        account_id=acc_13,
        display_label="Kamran Z. (Syn)",
        phone_token="PH-SYN-U01",
        address_token="ADDR-SYN-U01-ST",
        registered_at=f"2026-11-01T08:45:00{PKT_OFFSET}",
    )
    claims[cid(13)] = ClaimRecord(
        claim_id=cid(13),
        submitted_at=f"2026-12-11T10:15:00{PKT_OFFSET}",
        account_id=acc_13,
        offer_id="OFFER-WINTER-2026",
        requested_reward_pkr=900,
        receipt=ReceiptSubmission(
            receipt_id=f"RCP-{cid(13)}",
            raw_invoice_text="INV-###-UNREADABLE",
            raw_amount_text="PKR 4,500",
            raw_merchant_name="Peak Grocer",
            merchant_id="MER-PEAK-GROCER",
            branch_id=None,
            claimed_transaction_id=None,
            declared_amount_pkr=4500,
            declared_purchase_date="2026-12-11",
            format_variant="unreadable",
        ),
        note="Customer uploaded a blurred copy; invoice digits could not be read.",
    )

    # ------------------------------------------------------------------
    # C014: Valid purchase, requested reward EXACTLY PKR 5,000 (inclusive gate)
    # ------------------------------------------------------------------
    acc_14 = aid("H01")
    accounts[acc_14] = Account(
        account_id=acc_14,
        display_label="Mehwish Q. (Syn)",
        phone_token="PH-SYN-H01",
        address_token="ADDR-SYN-H01-ST",
        registered_at=f"2026-08-15T14:20:00{PKT_OFFSET}",
    )
    transactions[tid(10)] = MerchantTransaction(
        transaction_id=tid(10),
        merchant_id="MER-VALLEY-TECH",
        merchant_name="Valley Tech Supply",
        branch_id="BR-PES-02",
        branch_name="Saddar Plaza Branch",
        invoice_ref="INV-VT-9001",
        amount_pkr=32000,
        purchase_date="2026-12-12",
        purchase_timestamp=f"2026-12-12T15:00:00{PKT_OFFSET}",
    )
    claims[cid(14)] = ClaimRecord(
        claim_id=cid(14),
        submitted_at=f"2026-12-12T18:30:00{PKT_OFFSET}",
        account_id=acc_14,
        offer_id="OFFER-WINTER-2026",
        requested_reward_pkr=5000,
        receipt=ReceiptSubmission(
            receipt_id=f"RCP-{cid(14)}",
            raw_invoice_text="INV-VT-9001",
            raw_amount_text="PKR 32,000",
            raw_merchant_name="Valley Tech Supply",
            merchant_id="MER-VALLEY-TECH",
            branch_id="BR-PES-02",
            claimed_transaction_id=tid(10),
            declared_amount_pkr=32000,
            declared_purchase_date="2026-12-12",
        ),
    )

    # ------------------------------------------------------------------
    # C015: Purchase outside offer validity window (2026-11-28 < 2026-12-01)
    # ------------------------------------------------------------------
    acc_15 = aid("E01")
    accounts[acc_15] = Account(
        account_id=acc_15,
        display_label="Omer F. (Syn)",
        phone_token="PH-SYN-E01",
        address_token="ADDR-SYN-E01-ST",
        registered_at=f"2026-09-05T11:00:00{PKT_OFFSET}",
    )
    transactions[tid(11)] = MerchantTransaction(
        transaction_id=tid(11),
        merchant_id="MER-INDUS-BOOK",
        merchant_name="Indus Books & Stationery",
        branch_id="BR-PES-04",
        branch_name="Tehkal Branch",
        invoice_ref="INV-IB-7712",
        amount_pkr=4200,
        purchase_date="2026-11-28",
        purchase_timestamp=f"2026-11-28T13:10:00{PKT_OFFSET}",
    )
    claims[cid(15)] = ClaimRecord(
        claim_id=cid(15),
        submitted_at=f"2026-12-02T09:40:00{PKT_OFFSET}",
        account_id=acc_15,
        offer_id="OFFER-WINTER-2026",
        requested_reward_pkr=800,
        receipt=ReceiptSubmission(
            receipt_id=f"RCP-{cid(15)}",
            raw_invoice_text="INV-IB-7712",
            raw_amount_text="PKR 4,200",
            raw_merchant_name="Indus Books & Stationery",
            merchant_id="MER-INDUS-BOOK",
            branch_id="BR-PES-04",
            claimed_transaction_id=tid(11),
            declared_amount_pkr=4200,
            declared_purchase_date="2026-11-28",
        ),
    )

    # ------------------------------------------------------------------
    # C016-C030 (15 claims): Ordinary eligible independent purchases
    # ------------------------------------------------------------------
    merchants = [
        ("MER-PEAK-GROCER", "Peak Grocer", "BR-HYB-01", "Hayatabad Phase 1", "PG"),
        ("MER-NORTH-PHARM", "North Care Pharmacy", "BR-HYB-02", "Hayatabad Phase 4", "NP"),
        ("MER-INDUS-BOOK", "Indus Books & Stationery", "BR-PES-04", "Tehkal Branch", "IB"),
        ("MER-KHYBER-HOME", "Khyber Home Essentials", "BR-PES-03", "Hayatabad Phase 3", "KH"),
        ("MER-CREST-MART", "Crest Mart", "BR-PES-01", "University Road Branch", "CM"),
        ("MER-VALLEY-TECH", "Valley Tech Supply", "BR-PES-02", "Saddar Plaza Branch", "VT"),
    ]
    ordinary_names = [
        "Hassan A. (Syn)", "Sana B. (Syn)", "Imran C. (Syn)", "Hira D. (Syn)", "Junaid E. (Syn)",
        "Maryam G. (Syn)", "Salman I. (Syn)", "Rabia J. (Syn)", "Danish L. (Syn)", "Noor N. (Syn)",
        "Waqar P. (Syn)", "Kiran S. (Syn)", "Arslan T. (Syn)", "Zoya V. (Syn)", "Farhan W. (Syn)",
    ]
    for idx in range(15):
        claim_num = 16 + idx
        txn_num = 12 + idx
        m_id, m_name, b_id, b_name, m_code = merchants[idx % len(merchants)]
        amt = 1800 + (idx * 350) + rng.randint(0, 150)
        reward = 300 + (idx * 100)
        day = 2 + (idx % 18)
        p_date = f"2026-12-{day:02d}"
        inv = f"INV-{m_code}-{6000 + idx}"

        acc_id = aid(f"N{idx + 1:02d}")
        accounts[acc_id] = Account(
            account_id=acc_id,
            display_label=ordinary_names[idx],
            phone_token=f"PH-SYN-N{idx + 1:02d}",
            address_token=f"ADDR-SYN-N{idx + 1:02d}-LN",
            registered_at=f"2026-07-{(idx % 25) + 1:02d}T10:00:00{PKT_OFFSET}",
        )
        txn_id = tid(txn_num)
        transactions[txn_id] = MerchantTransaction(
            transaction_id=txn_id,
            merchant_id=m_id,
            merchant_name=m_name,
            branch_id=b_id,
            branch_name=b_name,
            invoice_ref=inv,
            amount_pkr=amt,
            purchase_date=p_date,
            purchase_timestamp=f"{p_date}T14:{10 + idx:02d}:00{PKT_OFFSET}",
        )
        claim_id = cid(claim_num)
        claims[claim_id] = ClaimRecord(
            claim_id=claim_id,
            submitted_at=f"{p_date}T19:{10 + idx:02d}:00{PKT_OFFSET}",
            account_id=acc_id,
            offer_id="OFFER-WINTER-2026",
            requested_reward_pkr=reward,
            receipt=ReceiptSubmission(
                receipt_id=f"RCP-{claim_id}",
                raw_invoice_text=inv,
                raw_amount_text=f"PKR {amt:,}",
                raw_merchant_name=m_name,
                merchant_id=m_id,
                branch_id=b_id,
                claimed_transaction_id=txn_id,
                declared_amount_pkr=amt,
                declared_purchase_date=p_date,
            ),
        )

    order = list(claims.keys())
    if shuffle:
        rng.shuffle(order)

    return DatasetBundle(
        seed=seed,
        accounts=accounts,
        offers=offers,
        transactions=transactions,
        claims=claims,
        claim_order=order,
        deferred_evidence=deferred,
    )
