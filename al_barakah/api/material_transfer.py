import math
from datetime import time

import frappe
from frappe import _
from frappe.utils import getdate


@frappe.whitelist(methods=["POST"])
def create_multi_transfer(posting_date, posting_time, source_warehouse, target_warehouse, items, remarks=None):
    """Submit one warehouse transfer containing multiple stock items."""
    if not frappe.has_permission("Stock Entry", "create") or not frappe.has_permission("Stock Entry", "submit"):
        frappe.throw(_("You need permission to create and submit Stock Entries."), frappe.PermissionError)
    if not source_warehouse or not target_warehouse or source_warehouse == target_warehouse:
        frappe.throw(_("Select two different warehouses."))
    try:
        transfer_date = getdate(posting_date)
        transfer_time = time.fromisoformat(str(posting_time))
    except (TypeError, ValueError):
        frappe.throw(_("Enter a valid transfer date and time."))
    if not posting_date or not posting_time:
        frappe.throw(_("Transfer date and time are required."))
    if isinstance(items, str):
        items = frappe.parse_json(items)
    if not isinstance(items, list) or not items or len(items) > 100:
        frappe.throw(_("Add between 1 and 100 items."))
    if remarks is not None and (not isinstance(remarks, str) or len(remarks) > 2000):
        frappe.throw(_("Remarks must be text of at most 2,000 characters."))
    warehouses = [frappe.get_doc("Warehouse", name) for name in (source_warehouse, target_warehouse)]
    for warehouse in warehouses:
        warehouse.check_permission("read")
        if warehouse.disabled or warehouse.is_group:
            frappe.throw(_("Choose active, non-group warehouses."))
    if warehouses[0].company != warehouses[1].company:
        frappe.throw(_("Both warehouses must belong to the same company."))
    rows = []
    seen = set()
    for entry in items:
        if not isinstance(entry, dict) or not entry.get("item_code"):
            frappe.throw(_("Every row needs an item."))
        code = entry["item_code"]
        if code in seen:
            frappe.throw(_("Each item may appear once. Combine duplicate quantities."))
        seen.add(code)
        try:
            quantity = float(entry.get("qty"))
        except (ValueError, TypeError):
            frappe.throw(_("Enter a valid quantity for {0}.").format(code))
        if not math.isfinite(quantity) or quantity <= 0:
            frappe.throw(_("Quantity must be greater than zero for {0}.").format(code))
        item = frappe.get_doc("Item", code)
        item.check_permission("read")
        if not item.is_stock_item or item.disabled:
            frappe.throw(_("Choose an enabled stock item: {0}.").format(code))
        if item.has_batch_no or item.has_serial_no:
            frappe.throw(_("{0} requires batch or serial tracking. Use the standard Stock Entry form for that item.").format(code))
        rows.append({"item_code": code, "qty": quantity, "uom": item.stock_uom,
            "stock_uom": item.stock_uom, "conversion_factor": 1,
            "s_warehouse": source_warehouse, "t_warehouse": target_warehouse})
    doc = frappe.new_doc("Stock Entry")
    doc.company = warehouses[0].company
    doc.purpose = "Material Transfer"
    doc.set_stock_entry_type()
    doc.posting_date = transfer_date
    doc.posting_time = transfer_time
    doc.set_posting_time = 1
    doc.from_warehouse = source_warehouse
    doc.to_warehouse = target_warehouse
    doc.remarks = remarks or ""
    for row in rows:
        doc.append("items", row)
    doc.insert()
    doc.submit()
    return doc.name

@frappe.whitelist(methods=["POST"])
def create_transfer(item_code, posting_date, source_warehouse, target_warehouse, qty, batch_no=None, serial_no=None, remarks=None):
    if not frappe.has_permission('Stock Entry', 'create') or not frappe.has_permission('Stock Entry', 'submit'):
        frappe.throw(_('You need permission to create and submit Stock Entries.'), frappe.PermissionError)
    if not item_code or not source_warehouse or not target_warehouse or source_warehouse == target_warehouse:
        frappe.throw(_('Select an item and two different warehouses.'))
    try:
        quantity = float(qty)
        transfer_date = getdate(posting_date)
    except (TypeError, ValueError):
        frappe.throw(_('Enter a valid transfer date and quantity.'))
    if not math.isfinite(quantity) or quantity <= 0:
        frappe.throw(_('Quantity must be greater than zero.'))
    item = frappe.get_doc('Item', item_code); item.check_permission('read')
    if not item.is_stock_item or item.disabled:
        frappe.throw(_('Choose an enabled stock item.'))
    warehouses = [frappe.get_doc('Warehouse', name) for name in (source_warehouse, target_warehouse)]
    if warehouses[0].company != warehouses[1].company:
        frappe.throw(_('Both warehouses must belong to the same company.'))
    for warehouse in warehouses:
        warehouse.check_permission('read')
        if warehouse.disabled or warehouse.is_group :
            frappe.throw(_('Both warehouses must be active leaf warehouses in the same company.'))
    if item.has_batch_no and not batch_no:
        frappe.throw(_('Batch number is required for this item.'))
    if item.has_serial_no and not serial_no:
        frappe.throw(_('Serial number is required for this item.'))
    doc=frappe.new_doc('Stock Entry'); doc.company=warehouses[0].company; doc.posting_date=transfer_date; doc.purpose='Material Transfer'; doc.set_stock_entry_type(); doc.from_warehouse=source_warehouse; doc.to_warehouse=target_warehouse; doc.remarks=remarks
    row={'item_code':item.name,'qty':quantity,'uom':item.stock_uom,'stock_uom':item.stock_uom,'conversion_factor':1,'s_warehouse':source_warehouse,'t_warehouse':target_warehouse}
    if item.has_batch_no or item.has_serial_no: row.update({'use_serial_batch_fields':1,'batch_no':batch_no,'serial_no':serial_no})
    doc.append('items',row); doc.insert(); doc.submit(); return doc.name
