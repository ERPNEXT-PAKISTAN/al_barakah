frappe.pages["sales-order-production"].on_page_load = function (wrapper) {
 const page = frappe.ui.make_app_page({parent: wrapper, title: __("Sales Order Production"), single_column: true});
 $(wrapper).append(`<style>
 .sop{padding:16px 4px 36px}.sop-panel{background:var(--card-bg,#fff);border:1px solid var(--border-color,#dce5eb);border-radius:12px;padding:18px;margin-bottom:16px}
 .sop-filters{display:grid;grid-template-columns:repeat(5,minmax(150px,1fr));gap:10px}.sop-filters .frappe-control{margin-bottom:0}
 .sop-actions{display:flex;gap:8px;align-items:end;flex-wrap:wrap;margin-top:12px}.sop-note{color:var(--text-muted,#687a86);font-size:13px;margin:12px 0 0}
 .sop-scroll{overflow:auto}.sop table{width:100%;min-width:1100px;border-collapse:collapse;font-size:13px}.sop th{background:var(--control-bg,#f3f8fa);text-align:left;white-space:nowrap;padding:9px}.sop td{padding:9px;border-bottom:1px solid var(--border-color,#e4ebef);vertical-align:top}
 .sop td.num,.sop th.num{text-align:right;font-variant-numeric:tabular-nums}.sop-order{background:var(--control-bg,#f3f8fa);font-weight:600}.sop-order td{padding-top:12px;padding-bottom:12px}
 .sop-entry{display:inline-block;margin:2px 8px 2px 0;white-space:nowrap}.sop-muted{color:var(--text-muted,#687a86)}.sop-pending{color:#a76b00}.sop-complete{color:#08734e}
 @media(max-width:900px){.sop-filters{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:520px){.sop-filters{grid-template-columns:1fr}}
 </style>`);
 const root = $(`<div class="sop"><section class="sop-panel"><div class="sop-filters" data-filters></div><div class="sop-actions"><button class="btn btn-primary btn-sm" data-apply>${__("Apply Filters")}</button><button class="btn btn-default btn-sm" data-clear>${__("Clear")}</button><span class="sop-muted" data-count></span></div><p class="sop-note">${__("Production quantity uses submitted Manufacture Stock Entries linked through Work Orders. Entries without a linked Work Order cannot be assigned to a Sales Order.")}</p></section><section class="sop-panel"><div class="sop-scroll"><table><thead><tr><th>${__("Sales Order / Item")}</th><th>${__("Customer / Item Name")}</th><th>${__("Order Date")}</th><th>${__("Delivery Date")}</th><th class="num">${__("Sales Order Qty")}</th><th class="num">${__("Production Qty")}</th><th class="num">${__("Remaining Qty")}</th><th>${__("UOM")}</th><th>${__("Manufacture Entries")}</th></tr></thead><tbody data-rows></tbody></table></div><div class="text-center mt-3"><button class="btn btn-default btn-sm" data-more style="display:none">${__("Load more")}</button></div></section></div>`).appendTo(page.main);
 const escape = value => frappe.utils.escape_html(String(value ?? ""));
 const controls = {};
 for (const [fieldname, label, fieldtype, options] of [["company","Company","Link","Company"],["customer","Customer","Link","Customer"],["sales_order","Sales Order","Link","Sales Order"],["from_date","From Date","Date",null],["to_date","To Date","Date",null]]) {
  const parent = $("<div></div>").appendTo(root.find("[data-filters]"));
  controls[fieldname] = frappe.ui.form.make_control({parent, df:{fieldname,label:__(label),fieldtype,options}, render_input:true});
 }
 const state = {start:0, busy:false, orders:0, productionAccess:true};
 const fmt = value => frappe.format(Number(value || 0), {fieldtype:"Float", precision:2});
 function render(orders, append) {
  const body = root.find("[data-rows]");
  if (!append) body.empty();
  if (!orders.length && !append) { body.append(`<tr><td colspan="9" class="text-center sop-muted">${__("No submitted Sales Orders match these filters.")}</td></tr>`); return; }
  for (const order of orders) {
   body.append(`<tr class="sop-order"><td><a href="/desk/sales-order/${encodeURIComponent(order.name)}">${escape(order.name)}</a></td><td>${escape(order.customer_name || order.customer)}</td><td>${escape(order.transaction_date)}</td><td>${escape(order.delivery_date)}</td><td colspan="5">${escape(order.status)}</td></tr>`);
   if (!order.items.length) body.append(`<tr><td colspan="9" class="sop-muted">${__("No items")}</td></tr>`);
   for (const item of order.items) {
    const entries = item.entries.map(entry => `<span class="sop-entry"><a href="/desk/stock-entry/${encodeURIComponent(entry.name)}">${escape(entry.name)}</a> (${fmt(entry.qty)})</span>`).join("");
    const remainingClass = Number(item.remaining_qty) > 0 ? "sop-pending" : "sop-complete";
    body.append(`<tr><td>${escape(item.item_code)}</td><td>${escape(item.item_name)}</td><td></td><td></td><td class="num">${fmt(item.qty)}</td><td class="num">${state.productionAccess ? fmt(item.production_qty) : "—"}</td><td class="num ${remainingClass}">${state.productionAccess ? fmt(item.remaining_qty) : "—"}</td><td>${escape(item.uom)}</td><td>${entries || `<span class="sop-muted">—</span>`}</td></tr>`);
   }
  }
 }
 async function load(reset) {
  if (state.busy) return;
  state.busy = true;
  if (reset) {state.start = 0; state.orders = 0;}
  const args = {start:state.start};
  for (const [name, control] of Object.entries(controls)) if (control.get_value()) args[name] = control.get_value();
  root.find("[data-count]").text(__("Loading…"));
  root.find("[data-apply], [data-clear], [data-more]").prop("disabled", true);
  try {
   const result = (await frappe.call({method:"al_barakah.api.sales_order_production.get_sales_order_production",args})).message;
   state.productionAccess = !!result.production_access;
   root.find(".sop-note").text(state.productionAccess ? __("Production quantity uses submitted Manufacture Stock Entries linked through Work Orders. Entries without a linked Work Order cannot be assigned to a Sales Order.") : __("Production quantities require read access to Work Orders and Stock Entries."));
   render(result.orders, !reset);
   state.start += result.orders.length;
   state.orders += result.orders.length;
   root.find("[data-count]").text(`${state.orders} ${__("Sales Orders shown")}`);
   root.find("[data-more]").toggle(!!result.has_more);
  } catch (error) {
   root.find("[data-count]").text(__("Unable to load Sales Orders."));
  } finally {
   state.busy = false;
   root.find("[data-apply], [data-clear], [data-more]").prop("disabled", false);
  }
 }
 root.find("[data-apply]").on("click", () => load(true));
 root.find("[data-clear]").on("click", () => {Object.values(controls).forEach(control => control.set_value("")); load(true);});
 root.find("[data-more]").on("click", () => load(false));
 frappe.pages["sales-order-production"].on_page_show = () => load(true);
 load(true);
};
