frappe.pages["abc-expense-claim"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({ parent: wrapper, title: __("Expense Claim Entry"), single_column: true });
	page.add_inner_button(__("View Expense Claims"), () => frappe.set_route("List", "Expense Claim"));
	$(wrapper).append(`<style>
		.abc-expense-claim{width:100%;max-width:1500px;margin:auto;padding:20px 4px 44px}
		.abc-expense-claim .hero{border-radius:18px;padding:30px;color:white;background:linear-gradient(120deg,#16466b,#137d83 65%,#1da579);box-shadow:0 12px 30px #144d6a25}
		.abc-expense-claim .hero h2{color:white;font-size:27px;font-weight:700;margin:5px 0}
		.abc-expense-claim .hero p{color:#e8f7f5;max-width:680px;margin:0}
		.abc-expense-claim .eyebrow{font-size:12px;font-weight:700;letter-spacing:.13em;text-transform:uppercase;opacity:.85}
		.abc-expense-claim .hero-top{display:flex;justify-content:space-between;align-items:flex-start;gap:20px;flex-wrap:wrap}
		.abc-expense-claim .hero .btn{color:white;background:#ffffff25;border:1px solid #ffffff80;border-radius:9px}
		.abc-expense-claim .panel{border:1px solid var(--border-color,#dce5eb);background:var(--card-bg,#fff);border-radius:16px;padding:22px;box-shadow:0 5px 20px #1d42550b;margin-top:20px}
		.abc-expense-claim .section-head{display:flex;align-items:center;gap:12px;margin-bottom:18px}
		.abc-expense-claim .section-head h3{font-size:17px;font-weight:700;margin:0 0 4px}
		.abc-expense-claim .muted{color:var(--text-muted,#687a86);font-size:13px}
		.abc-expense-claim .step{display:grid;place-items:center;width:32px;height:32px;border-radius:9px;background:#e4f6f1;color:#08775f;font-weight:700;flex:none}
		.abc-expense-claim .fields{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:2px 12px}
		.abc-expense-claim .field-full{grid-column:1/-1}
		.abc-expense-claim [data-remarks]{padding:14px 0}
		.abc-expense-claim [data-remarks] textarea{min-height:38px;height:38px;resize:vertical}
		.abc-expense-claim .field-wide{grid-column:span 2}
		.abc-expense-claim [data-save]{margin-left:auto;background:#087e68;border-color:#087e68;border-radius:9px;padding:9px 18px;font-weight:600}
		.abc-expense-claim [data-add]{border-radius:9px;margin-top:14px}
		.abc-expense-claim [data-rows]{overflow-x:auto}
		.abc-expense-claim .expense-head,.abc-expense-claim .expense-row{display:grid;grid-template-columns:minmax(220px,2fr) minmax(150px,1fr) minmax(150px,1fr) minmax(220px,2fr) auto;align-items:end;column-gap:16px;min-width:850px}
		.abc-expense-claim .expense-head{color:var(--text-muted,#687a86);font-size:12px;font-weight:600;padding:0 0 6px}
		.abc-expense-claim .expense-row{border-top:1px solid var(--border-color,#e4ebef);padding:6px 0;margin:0}
		.abc-expense-claim .expense-row .control-label,.abc-expense-claim .expense-row .help-box{display:none}
		.abc-expense-claim .expense-row .frappe-control,.abc-expense-claim .expense-row .form-group{margin:0;padding:0}
		.abc-expense-claim .expense-row>div{min-width:0}
		.abc-expense-claim .expense-row .control-input,.abc-expense-claim .expense-row .control-input input{min-width:0;width:100%}
		.abc-expense-claim .expense-row .frappe-control,.abc-expense-claim .expense-row .form-group{margin-bottom:2px}
		.abc-expense-claim .expense-row [data-description] .frappe-control,.abc-expense-claim .expense-row [data-description] .form-group{margin:0;padding:0}
		.abc-expense-claim .expense-row [data-description] .control-input input{height:28px;min-height:28px;padding:2px 8px}
		.abc-expense-claim .expense-row [data-remove]{margin-top:2px}
		@media(max-width:900px){.abc-expense-claim .fields{grid-template-columns:repeat(2,minmax(0,1fr))}.abc-expense-claim .field-wide{grid-column:span 1}}
		@media(max-width:900px){.abc-expense-claim .expense-head{display:none}.abc-expense-claim .expense-row{grid-template-columns:repeat(2,minmax(0,1fr));min-width:0;row-gap:8px}.abc-expense-claim .expense-row .control-label{display:block}.abc-expense-claim [data-rows]{overflow-x:visible}}
		@media(max-width:600px){.abc-expense-claim .fields,.abc-expense-claim .expense-row{grid-template-columns:1fr}.abc-expense-claim .hero{padding:22px}}
	</style>`);
	const root = $(`<div class="abc-expense-claim">
		<div class="hero"><div class="hero-top"><div><div class="eyebrow">${__("Al-Barakah · Expenses")}</div><h2>${__("Create Expense Claim")}</h2><p>${__("Enter claim details and expenses, then choose how the claim will be paid.")}</p></div><button class="btn" data-open-list>${__("View Expense Claims")}</button></div></div>
		<section class="panel"><div class="section-head"><span class="step">1</span><div><h3>${__("Claim details")}</h3><div class="muted">${__("Choose the employee, company, and posting date.")}</div></div></div><div data-header class="fields"></div></section>
		<section class="panel"><div class="section-head"><span class="step">2</span><div><h3>${__("Expenses")}</h3><div class="muted">${__("Add an expense type and amount to each row.")}</div></div></div><div data-rows><div class="expense-head"><span>${__("Expense Claim Type")}</span><span>${__("Expense Date")}</span><span>${__("Amount")}</span><span>${__("Description")}</span><span></span></div></div><button class="btn btn-default" data-add>${__("+ Add Expense")}</button></section>
		<section class="panel"><div class="section-head"><span class="step">3</span><div><h3>${__("Payment")}</h3><div class="muted">${__("Select Is Paid and a mode of payment if this claim has already been paid.")}</div></div><button class="btn btn-primary" data-save>${__("Save Draft")}</button></div><div data-payment class="fields"></div><div data-result class="mt-3" aria-live="polite"></div></section>
		<section class="panel"><div class="section-head"><span class="step">4</span><div><h3>${__("Remarks")}</h3><div class="muted">${__("Add an optional note to the expense claim.")}</div></div></div><div class="fields" data-remarks></div></section>
	</div>`).appendTo(page.main);
	root.find("[data-open-list]").on("click", () => frappe.set_route("List", "Expense Claim"));
	const field = (parent, name, label, type, options, required) => {
		const slot = $(`<div class="${name === "remark" ? "field-full" : ["employee", "company"].includes(name) ? "field-wide" : ""}"></div>`).appendTo(parent);
		return frappe.ui.form.make_control({ parent: slot, df: { fieldname: name, label: __(label), fieldtype: type, options, reqd: required ? 1 : 0 }, render_input: true });
	};
	const header = root.find("[data-header]");
	const payment = root.find("[data-payment]");
	const c = {
		employee: field(header, "employee", "Employee", "Link", "Employee", true),
		company: field(header, "company", "Company", "Link", "Company", true),
		posting_date: field(header, "posting_date", "Posting Date", "Date", null, true),
		cost_center: field(header, "cost_center", "Cost Center", "Link", "Cost Center"),
		remark: field(root.find("[data-remarks]"), "remark", "Remarks", "Small Text"),
		is_paid: field(payment, "is_paid", "Is Paid", "Check"),
		mode_of_payment: field(payment, "mode_of_payment", "Mode of Payment", "Link", "Mode of Payment"),
		bank_or_cash_account: field(payment, "bank_or_cash_account", "Bank or Cash Account", "Link", "Account"),
		clearance_date: field(payment, "clearance_date", "Clearance Date", "Date"),
		payable_account: field(payment, "payable_account", "Payable Account", "Link", "Account"),
	};
	c.posting_date.set_value(frappe.datetime.get_today());
	c.is_paid.set_value(1);
	const default_company = frappe.defaults.get_user_default("Company");
	if (default_company) c.company.set_value(default_company);
	const rows = [];
	function add_row() {
		const element = $('<div class="expense-row fields"></div>').appendTo(root.find("[data-rows]"));
		const row = { element,
			expense_type: field(element, "expense_type", "Expense Claim Type", "Link", "Expense Claim Type", true),
			expense_date: field(element, "expense_date", "Expense Date", "Date"),
			amount: field(element, "amount", "Amount", "Currency", null, true),
			description: field(element, "description", "Description", "Data"),
		};
		row.description.$wrapper.parent().attr("data-description", "");
		row.expense_date.set_value(frappe.datetime.get_today());
		$(`<button class="btn btn-default btn-xs" data-remove>${__("Remove")}</button>`).appendTo(element).on("click", () => {
			if (rows.length === 1) return;
			rows.splice(rows.indexOf(row), 1);
			element.remove();
		});
		rows.push(row);
	}
	root.find("[data-add]").on("click", add_row);
	add_row();
	const toggle_payment = () => {
		const paid = !!c.is_paid.get_value();
		c.mode_of_payment.$wrapper.parent().toggle(paid);
		c.bank_or_cash_account.$wrapper.parent().toggle(paid);
		c.clearance_date.$wrapper.parent().toggle(paid);
		c.payable_account.$wrapper.parent().toggle(!paid);
	};
	c.is_paid.$input.on("change", toggle_payment);
	toggle_payment();
	root.find("[data-save]").on("click", async function () {
		const button = $(this);
		const required = ["employee", "company", "posting_date"];
		if (required.some((name) => !c[name].get_value()) || (c.is_paid.get_value() && !c.mode_of_payment.get_value()) || (!c.is_paid.get_value() && !c.payable_account.get_value()) || rows.some((row) => !row.expense_type.get_value() || !(Number(row.amount.get_value()) > 0))) {
			frappe.msgprint(__("Fill all required fields, including Mode of Payment for a paid claim, and add an expense type and positive amount to each row."));
			return;
		}
		const doc = { doctype: "Expense Claim", naming_series: "HR-EXP-.YYYY.-", expenses: rows.map((row) => {
			const expense = { doctype: "Expense Claim Detail" };
			for (const name of ["expense_type", "expense_date", "amount", "description"]) {
				if (row[name].get_value()) expense[name] = row[name].get_value();
			}
			if (c.cost_center.get_value()) expense.cost_center = c.cost_center.get_value();
			return expense;
		}) };
		for (const name of Object.keys(c)) {
			if (c[name].get_value()) doc[name] = c[name].get_value();
		}
		button.prop("disabled", true);
		try {
			const company = await frappe.db.get_value("Company", doc.company, "default_currency");
			doc.currency = company.message.default_currency;
			doc.exchange_rate = 1;
			const result = await frappe.call({ method: "frappe.client.insert", args: { doc } });
			frappe.set_route("Form", "Expense Claim", result.message.name);
		} finally {
			button.prop("disabled", false);
		}
	});
};
