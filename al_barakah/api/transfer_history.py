"""Permission-aware Material Transfer history for the Al-Barakah Desk page."""

import frappe
from frappe import _
from frappe.utils import getdate


@frappe.whitelist()
def get_transfers(status="all", from_date=None, to_date=None, company=None, from_warehouse=None, item_code=None, start=0):
    if not frappe.has_permission("Stock Entry", "read"):
        frappe.throw(_("You need Stock Entry read permission."), frappe.PermissionError)
    if status not in ("all", "draft", "submitted", "cancelled"):
        frappe.throw(_("Invalid status filter."))
    filters = [["Stock Entry", "purpose", "=", "Material Transfer"]]
    if from_date:
        filters.append(["Stock Entry", "posting_date", ">=", getdate(from_date)])
    if to_date:
        filters.append(["Stock Entry", "posting_date", "<=", getdate(to_date)])
    if company:
        filters.append(["Stock Entry", "company", "=", company])
    if from_warehouse:
        filters.append(["Stock Entry", "from_warehouse", "=", from_warehouse])
    if item_code:
        filters.append(["Stock Entry Detail", "item_code", "=", item_code])
    counts = {"all": 0, "draft": 0, "submitted": 0, "cancelled": 0}
    for row in frappe.get_list("Stock Entry", filters=filters, fields=["name", "docstatus"], distinct=True, limit_page_length=0):
        key = {0: "draft", 1: "submitted", 2: "cancelled"}.get(row.docstatus)
        if key:
            counts[key] += 1
            counts["all"] += 1
    list_filters = list(filters)
    if status != "all":
        list_filters.append(["Stock Entry", "docstatus", "=", {"draft": 0, "submitted": 1, "cancelled": 2}[status]])
    rows = frappe.get_list(
        "Stock Entry", filters=list_filters,
        fields=["name", "posting_date", "posting_time", "docstatus", "company", "from_warehouse", "to_warehouse", "owner"],
        distinct=True, order_by="posting_date desc, posting_time desc, creation desc",
        start=max(0, int(start)), page_length=50,
    )
    entries = []
    for row in rows:
        doc = frappe.get_doc("Stock Entry", row.name)
        doc.check_permission("read")
        entries.append({**row, "items": [
            {"item_code": item.item_code, "item_name": item.item_name, "qty": item.qty, "uom": item.uom}
            for item in doc.items
        ]})
    return {"counts": counts, "entries": entries, "has_more": len(rows) == 50}
