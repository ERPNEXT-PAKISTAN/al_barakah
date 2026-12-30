"""Create standard Payment Entries in a single Frappe request transaction."""

from decimal import Decimal

import frappe
from frappe import _
from erpnext.accounts.doctype.payment_entry.payment_entry import (
	get_outstanding_reference_documents,
	get_party_details,
)


def _context(data):
	frappe.has_permission("Payment Entry", "create", throw=True)
	ctx = frappe._dict({k: data.get(k) for k in ("company", "posting_date", "payment_type")})
	if not all(ctx.values()) or ctx.payment_type not in ("Pay", "Receive", "Internal Transfer"):
		frappe.throw(_("Select a payment type, company and posting date."))
	frappe.has_permission("Company", "read", ctx.company, throw=True)
	currency = frappe.get_cached_value("Company", ctx.company, "default_currency")
	if ctx.payment_type != "Internal Transfer":
		ctx.update(party_type=data.get("party_type"), party=data.get("party"))
		if ctx.party_type not in ("Customer", "Supplier", "Employee") or not ctx.party:
			frappe.throw(_("Select a party."))
		frappe.has_permission(ctx.party_type, "read", ctx.party, throw=True)
		details = get_party_details(ctx.company, ctx.party_type, ctx.party, ctx.posting_date)
		ctx["paid_from" if ctx.payment_type == "Receive" else "paid_to"] = details["party_account"]
		currency = details["party_account_currency"]
	return ctx, currency


def _references(ctx):
	if ctx.payment_type == "Internal Transfer":
		return []
	rows = get_outstanding_reference_documents(dict(
		**ctx, party_account=ctx.paid_from or ctx.paid_to,
		get_outstanding_invoices=True, get_orders_to_be_billed=True,
	)) or []
	result = []
	for row in rows:
		r = frappe._dict(row)
		limit = r.payment_term_outstanding if r.payment_term else r.outstanding_amount
		if not limit or limit <= 0:
			continue
		result.append(dict(
			reference_doctype=r.voucher_type, reference_name=r.voucher_no,
			payment_term=r.payment_term, due_date=r.due_date, total_amount=r.invoice_amount,
			outstanding_amount=r.outstanding_amount, payment_term_outstanding=r.payment_term_outstanding,
			account=r.account, exchange_rate=r.exchange_rate, bill_no=r.bill_no,
			limit=limit, posting_date=r.posting_date or r.due_date,
		))
	return sorted(result, key=lambda r: (str(r["posting_date"]), str(r["due_date"]), r["reference_name"]))


@frappe.whitelist()
def load_references(data: dict | str):
	data = frappe.parse_json(data)
	ctx, currency = _context(data)
	return {"currency": currency, "rows": _references(ctx)}


def _key(row):
	return (row["reference_doctype"], row["reference_name"], row.get("payment_term") or "")


def _amount(value):
	amount = Decimal(str(value or 0))
	if not amount.is_finite() or amount <= 0 or amount != amount.quantize(Decimal("0.01")):
		frappe.throw(_("Enter a positive amount with up to two decimal places."))
	return amount


def _account(name, company):
	if not name:
		frappe.throw(_("Select a cash or bank account."))
	frappe.has_permission("Account", "read", name, throw=True)
	acc = frappe.get_cached_doc("Account", name)
	if acc.company != company or acc.disabled or acc.is_group or acc.account_type not in ("Cash", "Bank"):
		frappe.throw(_("Choose an active cash or bank account for this company."))
	return acc.account_currency


@frappe.whitelist(methods=["POST"])
def save_batch(data: dict | str):
	data = frappe.parse_json(data)
	ctx, currency = _context(data)
	submit = data.get("submit") is True
	if submit:
		frappe.has_permission("Payment Entry", "submit", throw=True)
	rows = data.get("payments") or []
	refs = data.get("references") or []
	transfer = ctx.payment_type == "Internal Transfer"
	if not rows or (transfer and (len(rows) != 1 or refs)):
		frappe.throw(_("Add payment accounts. Internal transfers require exactly one row and no references."))
	if transfer:
		ctx.paid_to = data.get("paid_to")
		currency = _account(ctx.paid_to, ctx.company)
	amounts = [_amount(row.get("amount")) for row in rows]
	for row in rows:
		if _account(row.get("account"), ctx.company) != currency:
			frappe.throw(_("All accounts must use the same currency as the payment."))
		if not row.get("reference_no") or not row.get("reference_date"):
			if frappe.get_cached_value("Account", row["account"], "account_type") == "Bank":
				frappe.throw(_("Enter a reference number and date for each bank payment."))

	pending = []
	if refs:
		available = {_key(r): r for r in _references(ctx)}
		for ref in refs:
			source = available.pop(_key(ref), None)
			amount = _amount(ref.get("allocated_amount"))
			if not source or amount > Decimal(str(source.pop("limit"))):
				frappe.throw(_("Duplicate, unavailable or overallocated reference. Reload outstanding documents."))
			source.pop("posting_date")
			pending.append([source, amount])
		if sum(item[1] for item in pending) > sum(amounts):
			frappe.throw(_("Allocated amount exceeds total payments."))

	# Keep all inserts and submissions in this request's transaction. Exceptions roll back the batch.
	names = []
	index = 0
	for row, amount in zip(rows, amounts, strict=True):
		doc = frappe.new_doc("Payment Entry")
		doc.update(ctx)
		doc.set("references", [])
		doc.set("paid_to" if ctx.payment_type == "Receive" else "paid_from", row["account"])
		doc.paid_amount = doc.received_amount = float(amount)
		doc.mode_of_payment = row.get("mode_of_payment")
		doc.reference_no = row.get("reference_no")
		doc.reference_date = row.get("reference_date")
		if data.get("remarks"):
			doc.custom_remarks = 1
			doc.remarks = data["remarks"]
		remaining = amount
		while remaining and index < len(pending):
			source, balance = pending[index]
			part = min(balance, remaining)
			doc.append("references", dict(source, allocated_amount=float(part)))
			remaining -= part
			pending[index][1] -= part
			if not pending[index][1]:
				index += 1
		doc.insert()
		if submit:
			doc.submit()
		names.append(doc.name)
	return names
