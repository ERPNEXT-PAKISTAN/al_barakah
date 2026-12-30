"""Sales order quantities compared with submitted Manufacture stock entries."""

from collections import defaultdict

import frappe
from frappe.utils import flt


def _all_visible(doctype, filters, fields):
	"""Fetch every permitted record in batches, including orders with many entries."""
	result = []
	start = 0
	while True:
		batch = frappe.get_list(
			doctype,
			filters=filters,
			fields=fields,
			limit_start=start,
			limit_page_length=500,
		)
		result.extend(batch)
		if len(batch) < 500:
			return result
		start += len(batch)


@frappe.whitelist()
def get_sales_order_production(company=None, customer=None, sales_order=None, from_date=None, to_date=None, start=0):
	if not frappe.has_permission("Sales Order", "read"):
		frappe.throw(frappe._("You need permission to read Sales Orders."), frappe.PermissionError)

	start = max(0, frappe.utils.cint(start))
	filters = {"docstatus": 1}
	if company:
		filters["company"] = company
	if customer:
		filters["customer"] = customer
	if sales_order:
		filters["name"] = sales_order
	if from_date and to_date and from_date > to_date:
		frappe.throw(frappe._("From Date must be on or before To Date."))
	if from_date:
		filters["transaction_date"] = [">=", from_date]
	if to_date:
		filters.setdefault("transaction_date", ["<=", to_date])
		if from_date:
			filters["transaction_date"] = ["between", [from_date, to_date]]

	orders = frappe.get_list(
		"Sales Order",
		filters=filters,
		fields=["name", "customer", "customer_name", "transaction_date", "delivery_date", "status"],
		order_by="transaction_date desc, creation desc",
		limit_start=start,
		limit_page_length=21,
	)
	has_more = len(orders) > 20
	orders = orders[:20]
	production_access = frappe.has_permission("Work Order", "read") and frappe.has_permission("Stock Entry", "read")
	if not orders:
		return {"orders": [], "has_more": False, "production_access": production_access}

	order_names = [order.name for order in orders]
	items = frappe.get_all(
		"Sales Order Item",
		filters={"parent": ["in", order_names]},
		fields=["name", "parent", "idx", "item_code", "item_name", "qty", "uom", "stock_qty", "stock_uom"],
		order_by="parent, idx",
	)
	by_order = defaultdict(list)
	by_item = defaultdict(list)
	by_name = {}
	for item in items:
		item["production_qty"] = 0
		item["entries"] = []
		by_order[item.parent].append(item)
		by_item[(item.parent, item.item_code)].append(item)
		by_name[item.name] = item

	# Both permissions matter: the stock quantities must reflect only entries this user may read.
	if production_access:
		work_orders = _all_visible(
			"Work Order",
			{"sales_order": ["in", order_names], "docstatus": 1},
			["name", "sales_order", "sales_order_item", "production_item"],
		)
		if work_orders:
			work_by_name = {row.name: row for row in work_orders}
			stock_entries = _all_visible(
				"Stock Entry",
				{"work_order": ["in", list(work_by_name)], "purpose": "Manufacture", "docstatus": 1},
				["name", "work_order", "posting_date"],
			)
			entry_by_name = {row.name: row for row in stock_entries}
			if entry_by_name:
				# Stock Entry Detail is a child table; access is already constrained by the
				# permitted parent Stock Entries above.
				finished = frappe.get_all(
					"Stock Entry Detail",
					filters={"parent": ["in", list(entry_by_name)], "is_finished_item": 1},
					fields=["parent", "item_code", "transfer_qty", "stock_uom"],
				)
				for detail in finished:
					entry = entry_by_name[detail.parent]
					work = work_by_name[entry.work_order]
					item = by_name.get(work.sales_order_item)
					if item and (item.parent != work.sales_order or item.item_code != detail.item_code):
						item = None
					if not item:
						matches = by_item[(work.sales_order, detail.item_code)]
						item = matches[0] if len(matches) == 1 else None
					if not item or item.stock_uom != detail.stock_uom:
						continue
					stock_qty = flt(detail.transfer_qty)
					conversion = flt(item.stock_qty) / flt(item.qty) if flt(item.qty) else 0
					if not conversion:
						continue
					produced_qty = stock_qty / conversion
					item.production_qty += produced_qty
					item.entries.append({
						"name": entry.name,
						"posting_date": entry.posting_date,
						"work_order": work.name,
						"qty": produced_qty,
					})

	for order in orders:
		order["items"] = by_order[order.name]
		for item in order["items"]:
			item["remaining_qty"] = flt(item.qty) - flt(item.production_qty)
			item["entries"].sort(key=lambda row: (str(row["posting_date"]), row["name"]), reverse=True)

	return {"orders": orders, "has_more": has_more, "production_access": production_access}
