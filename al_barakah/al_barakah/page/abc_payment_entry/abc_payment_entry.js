frappe.pages["abc-payment-entry"].on_page_load = function (wrapper) {
	const page = frappe.ui.make_app_page({
		parent: wrapper,
		title: __("Payment Entry"),
		single_column: true,
	});
	const doctype = "Payment Entry";
	frappe.model.with_doctype(doctype, () => {
		if (!frappe.model.can_read(doctype)) {
			$(page.main).text(__("You do not have permission to view payments."));
			return;
		}
		page.add_inner_button(__("View Payment Entries"), () => frappe.set_route("List", doctype));
		if (!frappe.model.can_create(doctype)) {
			$(page.main).text(__("You have read-only access to this page."));
			return;
		}

		const panel =
			$(`<section class="p-4 mt-4 rounded" style="background:linear-gradient(120deg,#16466b,#137d83 65%,#1da579)">
			<h3 class="text-white mb-4"></h3>
			<div class="row"></div>
		</section>`).appendTo(page.main);
		panel.find("h3").text(__("Choose a payment type"));
		for (const [type, description] of [
			["Receive", __("Record money received from a party.")],
			["Pay", __("Record money paid to a party.")],
			["Internal Transfer", __("Move funds between company accounts.")],
		]) {
			const card = $(`<div class="col-md-4 mb-2">
				<button type="button" class="btn btn-default w-100 h-100 p-4 text-left" style="white-space:normal">
					<strong class="d-block mb-2"></strong>
					<span class="text-muted"></span>
				</button>
			</div>`).appendTo(panel.find(".row"));
			card.find("strong").text(__(type));
			card.find("span").text(description);
			card.find("button").on("click", () => selectType(type, card));
		}

		const form = $('<section class="frappe-card p-4 mt-4 mb-5"></section>').appendTo(page.main);
		const api = "al_barakah.api.payment_entry.";
		const money = (n) => (n / 100).toFixed(2);
		const cents = (n) => Math.round(flt(n) * 100);
		const today = frappe.datetime.get_today();
		let type,
			payments = [],
			options = [],
			references = [],
			currency = "",
			busy = false;
		const transfer = () => type === "Internal Transfer";
		const section = (label) => $("<h4 class='mt-4 mb-3'>").text(__(label)).appendTo(form);
		function button(parent, label, action, primary = false) {
			return $('<button type="button" class="btn mr-2 mb-2">')
				.text(__(label))
				.addClass(primary ? "btn-primary" : "btn-default")
				.appendTo(parent)
				.on("click", action);
		}
		function control(parent, fieldname, label, fieldtype, options, reqd = false) {
			return frappe.ui.form.make_control({
				parent,
				render_input: true,
				df: { fieldname, label: __(label), fieldtype, options, reqd },
			});
		}
		const grid = $('<div class="row">').appendTo(form);
		const slot = () => $('<div class="col-lg-3 col-sm-6">').appendTo(grid);
		const company = control(slot(), "company", "Company", "Link", "Company", true);
		const date = control(slot(), "posting_date", "Posting Date", "Date", null, true);
		const typeSlot = slot(),
			partySlot = slot(),
			targetSlot = slot();
		const partyType = control(
			typeSlot,
			"party_type",
			"Party Type",
			"Select",
			"Customer\nSupplier\nEmployee",
			true
		);
		const party = control(partySlot, "party", "Party", "Link", "Customer", true);
		const accountQuery = () => ({
			filters: {
				company: company.get_value(),
				is_group: 0,
				disabled: 0,
				account_type: ["in", ["Bank", "Cash"]],
			},
		});
		const target = control(targetSlot, "paid_to", "Paid To", "Link", "Account", true);
		target.get_query = accountQuery;
		const paymentTitle = section("Payment Accounts");
		$('<p class="text-muted">')
			.text(
				__(
					"Use the same currency for all accounts. Bank payments require a reference number and date."
				)
			)
			.appendTo(form);
		const paymentGrid = $("<div>").appendTo(form);
		const add = button(form, "+ Add Payment Account", addPayment);
		const refPanel = $('<section class="mt-4">').appendTo(form);
		$("<h4>").text(__("Reference Documents")).appendTo(refPanel);
		const tools = $("<div class='mt-3'>").appendTo(refPanel);
		button(tools, "Load Outstanding Invoices", () => load(true));
		button(tools, "Select & Load References", () => load(false));
		button(tools, "Auto Allocate", allocate);
		const table = $(
			'<div class="table-responsive"><table class="table table-bordered" style="min-width:920px"><thead><tr></tr></thead><tbody></tbody></table></div>'
		).appendTo(refPanel);
		for (const label of [
			"Type",
			"Reference Name",
			"Payment Term",
			"Due Date",
			"Total",
			"Outstanding",
			"Allocated",
			"Remaining",
			"",
		]) {
			$("<th>").text(__(label)).appendTo(table.find("tr"));
		}
		const body = table.find("tbody");
		$('<p class="text-muted">')
			.text(
				__(
					"Optional. Payments are applied in account order, oldest documents first. Unallocated funds stay on the party account."
				)
			)
			.appendTo(refPanel);
		const remarks = control(form, "remarks", "Remarks", "Small Text");
		const summary = $('<div class="row my-3">').appendTo(form);
		const actions = $("<div>").appendTo(form);
		button(actions, "Save All Drafts", () => review(false), true);
		if (frappe.model.can_submit(doctype)) button(actions, "Submit All Payments", () => review(true));
		button(actions, "Reset", () => reset());
		const status = $('<p class="text-success mt-3" role="status">').appendTo(form);

		function addPayment() {
			const root = $('<div class="row border-bottom mb-3 align-items-center">').appendTo(paymentGrid);
			const cell = (width) =>
				$('<div class="col-sm-6">')
					.addClass("col-lg-" + width)
					.appendTo(root);
			const account = control(
				cell(3),
				"account",
				type === "Receive" ? "Paid To" : "Paid From",
				"Link",
				"Account",
				true
			);
			account.get_query = accountQuery;
			const mode = control(cell(2), "mode_of_payment", "Mode of Payment", "Link", "Mode of Payment");
			mode.get_query = () => ({ filters: { enabled: 1 } });
			const amount = control(cell(2), "amount", "Amount", "Currency", null, true);
			amount.df.onchange = totals;
			const number = control(cell(2), "reference_no", "Reference No.", "Data");
			const refDate = control(cell(2), "reference_date", "Reference Date", "Date");
			const row = { account, mode, amount, number, refDate };
			payments.push(row);
			if (!transfer())
				button(cell(1), "×", () => {
					if (payments.length === 1)
						return frappe.msgprint(__("Keep at least one payment account."));
					payments.splice(payments.indexOf(row), 1);
					root.remove();
					totals();
				}).attr("aria-label", __("Remove payment account"));
			totals();
		}
		const totalPaid = () => payments.reduce((sum, p) => sum + cents(p.amount.get_value()), 0);
		function totals() {
			const paid = totalPaid();
			let allocated = 0,
				outstanding = 0;
			for (const r of references) {
				const limit = cents(r.limit);
				outstanding += limit;
				allocated += r.amount;
				r.remaining.text(money(limit - r.amount)).toggleClass("text-danger", r.amount > limit);
			}
			summary.empty();
			const metric = (label, amount) => {
				const box = $('<div class="col-sm-6 col-lg-3 py-3 bg-light">').appendTo(summary);
				$('<small class="text-muted d-block">').text(__(label)).appendTo(box);
				$("<strong>")
					.text(money(amount) + " " + currency)
					.toggleClass("text-danger", amount < 0)
					.appendTo(box);
			};
			metric("Total Payment", paid);
			if (!transfer()) {
				metric("Allocated", allocated);
				metric("Unallocated", paid - allocated);
				metric("Remaining Outstanding", outstanding - allocated);
			}
			return { paid, allocated };
		}
		function allocate() {
			let left = Math.max(0, totalPaid());
			for (const r of references) {
				r.amount = Math.min(left, cents(r.limit));
				r.input.val(money(r.amount));
				left -= r.amount;
			}
			totals();
		}
		function render() {
			body.empty();
			table.toggle(!!references.length);
			for (const r of references) {
				const tr = $("<tr>").appendTo(body);
				const cell = (text) =>
					$("<td>")
						.text(text || "—")
						.appendTo(tr);
				cell(__(r.reference_doctype));
				cell(r.reference_name);
				cell(r.payment_term);
				cell(r.due_date && frappe.datetime.str_to_user(r.due_date));
				cell(money(cents(r.total_amount)));
				cell(money(cents(r.limit)));
				r.input = $(
					'<input type="number" step="0.01" min="0" class="form-control" style="min-width:110px">'
				)
					.attr({
						max: money(cents(r.limit)),
						"aria-label": __("Allocated") + " " + r.reference_name,
					})
					.val(money(r.amount))
					.appendTo($("<td>").appendTo(tr))
					.on("input", () => {
						r.amount = cents(r.input.val());
						totals();
					});
				r.remaining = cell("0");
				button($("<td>").appendTo(tr), "×", () => {
					references = references.filter((item) => item !== r);
					render();
				}).attr("aria-label", __("Remove reference"));
			}
			totals();
		}
		function clearReferences() {
			options = [];
			references = [];
			currency = "";
			render();
		}
		function reset() {
			payments = [];
			paymentGrid.empty();
			target.set_value("");
			party.set_value("");
			remarks.set_value("");
			status.empty();
			clearReferences();
			addPayment();
		}
		function changePartyType() {
			party.set_value("");
			party.df.options = partyType.get_value();
			party.refresh();
			clearReferences();
		}
		function selectType(next, card) {
			if (next === type) return;
			type = next;
			panel
				.find("button")
				.removeClass("btn-primary")
				.addClass("btn-default")
				.attr("aria-pressed", "false");
			card.find("button")
				.removeClass("btn-default")
				.addClass("btn-primary")
				.attr("aria-pressed", "true");
			typeSlot.add(partySlot).add(refPanel).add(add).toggle(!transfer());
			targetSlot.toggle(transfer());
			paymentTitle.text(transfer() ? __("Transfer Details") : __("Payment Accounts"));
			partyType.set_value(type === "Receive" ? "Customer" : "Supplier");
			changePartyType();
			reset();
		}
		const context = () => ({
			payment_type: type,
			company: company.get_value(),
			posting_date: date.get_value(),
			party_type: partyType.get_value(),
			party: party.get_value(),
		});
		const key = (r) => JSON.stringify([r.reference_doctype, r.reference_name, r.payment_term || ""]);
		async function load(invoices) {
			const data = context();
			if (!data.company || !data.party || !data.posting_date)
				return frappe.msgprint(__("Choose a company, date and party first."));
			const { message } = await frappe.call({
				method: api + "load_references",
				args: { data },
				freeze: true,
			});
			if (JSON.stringify(data) !== JSON.stringify(context())) return;
			options = message.rows;
			currency = message.currency;
			const previous = new Map(references.map((r) => [key(r), r.amount]));
			function select(rows, auto) {
				references = rows.map((r) => ({ ...r, amount: previous.get(key(r)) || 0 }));
				render();
				if (auto) allocate();
			}
			if (invoices) {
				const rows = options.filter((r) =>
					["Sales Invoice", "Purchase Invoice"].includes(r.reference_doctype)
				);
				if (!rows.length) return frappe.msgprint(__("No outstanding invoices found."));
				select(rows, true);
				return;
			}
			if (!options.length) return frappe.msgprint(__("No outstanding documents found."));
			const dialog = new frappe.ui.Dialog({
				title: __("Select Reference Documents"),
				size: "large",
				fields: [{ fieldtype: "HTML", fieldname: "picker" }],
				primary_action_label: __("Load Selected"),
				primary_action() {
					select(
						options.filter((r, i) => checks[i].prop("checked")),
						!previous.size
					);
					dialog.hide();
				},
			});
			const picker = dialog.fields_dict.picker.$wrapper;
			const search = $('<input class="form-control mb-2" type="search">')
				.attr("placeholder", __("Search document type or number"))
				.appendTo(picker);
			const allLabel = $("<label>").text(__("Select All")).appendTo(picker);
			const all = $('<input type="checkbox" class="mr-2">').prependTo(allLabel);
			const list = $('<div style="max-height:45vh;overflow:auto">').appendTo(picker);
			const checks = options.map((r) => {
				const line = $('<label class="d-flex align-items-center py-2 border-bottom">').appendTo(list);
				const check = $('<input type="checkbox" class="mr-2">')
					.prop("checked", previous.has(key(r)))
					.appendTo(line);
				$("<span>")
					.text(
						[__(r.reference_doctype), r.reference_name, r.payment_term, r.due_date]
							.filter(Boolean)
							.join(" · ")
					)
					.appendTo(line);
				$('<strong class="ml-auto">')
					.text(money(cents(r.limit)) + " " + currency)
					.appendTo(line);
				return check;
			});
			search.on("input", () =>
				list.children().each(function () {
					const match = $(this).text().toLowerCase().includes(search.val().toLowerCase());
					$(this).toggleClass("d-flex", match).toggleClass("d-none", !match);
				})
			);
			all.on("change", () =>
				list.children(":not(.d-none)").find("input").prop("checked", all.prop("checked"))
			);
			dialog.show();
		}
		function review(submit) {
			if (busy) return;
			const data = { ...context(), submit, paid_to: target.get_value(), remarks: remarks.get_value() };
			if (!data.company || !data.posting_date || !(transfer() ? data.paid_to : data.party)) {
				return frappe.msgprint(__("Complete the required payment details."));
			}
			data.payments = payments.map((p) => ({
				account: p.account.get_value(),
				amount: p.amount.get_value(),
				mode_of_payment: p.mode.get_value(),
				reference_no: p.number.get_value(),
				reference_date: p.refDate.get_value(),
			}));
			if (data.payments.some((p) => !p.account || !(p.amount > 0))) {
				return frappe.msgprint(__("Choose an account and enter a positive amount on every row."));
			}
			const { paid, allocated } = totals();
			if (
				allocated > paid ||
				references.some(
					(r) => !r.input[0].checkValidity() || r.amount < 0 || r.amount > cents(r.limit)
				)
			) {
				return frappe.msgprint(
					__("Check allocated amounts against the payments and outstanding balances.")
				);
			}
			data.references = references
				.filter((r) => r.amount > 0)
				.map((r) => ({
					reference_doctype: r.reference_doctype,
					reference_name: r.reference_name,
					payment_term: r.payment_term,
					allocated_amount: money(r.amount),
				}));
			const question = submit
				? __("Submit {0} entries totaling {1}? This posts to the ledger.", [
						payments.length,
						money(paid),
				  ])
				: __("Save {0} drafts totaling {1}?", [payments.length, money(paid)]);
			const warning =
				!transfer() && paid > allocated
					? " " + __("{0} will be unallocated.", [money(paid - allocated)])
					: "";
			frappe.confirm(question + warning, async () => {
				if (busy) return;
				busy = true;
				try {
					const { message } = await frappe.call({
						method: api + "save_batch",
						args: { data },
						freeze: true,
					});
					reset();
					status.text(__(submit ? "Submitted" : "Drafts saved") + " · " + message.join(", "));
				} finally {
					busy = false;
				}
			});
		}
		partyType.df.onchange = changePartyType;
		party.df.onchange = date.df.onchange = clearReferences;
		company.df.onchange = reset;
		company.set_value(frappe.defaults.get_user_default("Company") || "");
		date.set_value(today);
		panel.find("button").first().trigger("click");
	});
};
