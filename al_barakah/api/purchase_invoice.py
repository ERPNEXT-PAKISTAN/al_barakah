import math

import frappe
from frappe import _
from frappe.utils import getdate


@frappe.whitelist(methods=["POST"])
def create_purchase_invoice(supplier, company, posting_date, due_date, items, bill_no=None, bill_date=None, custom_type_filter=None, update_stock=0, set_warehouse=None, remarks=None):
	if not frappe.has_permission("Purchase Invoice", "create"):
		frappe.throw(_("You need permission to create Purchase Invoices."), frappe.PermissionError)
	if not supplier or not company or not posting_date or not due_date:
		frappe.throw(_("Supplier, company, posting date, and due date are required."))
	try:
		posting_date = getdate(posting_date)
		due_date = getdate(due_date)
	except (TypeError, ValueError):
		frappe.throw(_("Enter valid invoice dates."))
	if due_date < posting_date:
		frappe.throw(_("Due Date cannot be before Posting Date."))
	if isinstance(items, str):
		items = frappe.parse_json(items)
	if not isinstance(items, list) or not items or len(items) > 100:
		frappe.throw(_("Add between 1 and 100 invoice items."))
	frappe.get_doc("Supplier", supplier).check_permission("read")
	frappe.get_doc("Company", company).check_permission("read")
	doc = frappe.new_doc("Purchase Invoice")
	doc.supplier = supplier
	doc.company = company
	doc.posting_date = posting_date
	doc.due_date = due_date
	doc.remarks = remarks or ""
	doc.bill_no = bill_no
	doc.bill_date = getdate(bill_date) if bill_date else None
	if frappe.get_meta("Purchase Invoice").has_field("custom_type_filter"):
		doc.custom_type_filter = custom_type_filter
	doc.update_stock = 1 if int(update_stock or 0) else 0
	if doc.update_stock and set_warehouse:
		warehouse = frappe.get_doc("Warehouse", set_warehouse)
		warehouse.check_permission("read")
		if warehouse.company != company or warehouse.disabled or warehouse.is_group:
			frappe.throw(_("Choose an active leaf warehouse belonging to the selected company."))
		doc.set_warehouse = set_warehouse
	for entry in items:
		if not isinstance(entry, dict) or not entry.get("item_code"):
			frappe.throw(_("Every row must have an item."))
		try:
			qty = float(entry.get("qty"))
			rate = float(entry.get("rate"))
		except (TypeError, ValueError):
			frappe.throw(_("Enter a valid quantity and rate for {0}.").format(entry.get("item_code")))
		if not math.isfinite(qty) or qty <= 0 or not math.isfinite(rate) or rate < 0:
			frappe.throw(_("Quantity must be positive and rate cannot be negative for {0}.").format(entry.get("item_code")))
		item = frappe.get_doc("Item", entry["item_code"])
		item.check_permission("read")
		if item.disabled:
			frappe.throw(_("Choose an enabled item: {0}.").format(item.name))
		doc.append("items", {"item_code": item.name, "qty": qty, "rate": rate, "uom": item.purchase_uom or item.stock_uom})
	doc.set_missing_values()
	doc.calculate_taxes_and_totals()
	doc.insert()
	return doc.name
