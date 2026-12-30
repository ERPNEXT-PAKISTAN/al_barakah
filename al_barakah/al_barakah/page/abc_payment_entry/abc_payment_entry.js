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

		const panel = $(`<section class="p-4 mt-4 rounded" style="background:linear-gradient(120deg,#16466b,#137d83 65%,#1da579)">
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
		const heading = $("<h4>").appendTo(form);
		const help = $('<p class="text-muted"></p>').appendTo(form);
		const grid = $('<div class="row"></div>').appendTo(form);
		const fields = {};
		let paymentType;
		const value = key => fields[key].control.get_value();
		function field(key, label, fieldtype, options, reqd = false) {
			const parent = $('<div class="col-md-4"></div>').appendTo(grid);
			const control = frappe.ui.form.make_control({
				parent, render_input: true,
				df: { fieldname: key, label: __(label), fieldtype, options, reqd },
			});
			fields[key] = { parent, control };
			return control;
		}

		const company = field("company", "Company", "Link", "Company", true);
		const date = field("posting_date", "Posting Date", "Date", null, true);
		field("mode_of_payment", "Mode of Payment", "Link", "Mode of Payment").get_query =
			() => ({ filters: { enabled: 1 } });
		const partyType = field("party_type", "Party Type", "Select", "Customer\nSupplier\nEmployee", true);
		const party = field("party", "Party", "Link", "Customer", true);
		for (const key of ["paid_from", "paid_to"]) {
			const account = field(key, key === "paid_from" ? "Paid From" : "Paid To", "Link", "Account", true);
			account.get_query = () => ({ filters: {
				company: value("company"), is_group: 0, disabled: 0,
				account_type: ["in", ["Bank", "Cash"]],
			} });
		}
		field("paid_amount", "Amount", "Currency", null, true);
		field("reference_no", "Cheque / Reference No.", "Data");
		field("reference_date", "Reference Date", "Date");
		field("remarks", "Remarks", "Small Text");
		const save = $('<button class="btn btn-primary"></button>').text(__("Save Draft")).appendTo(form);
		const status = $('<div class="mt-3 text-success" role="status"></div>').appendTo(form);

		function resetParty() {
			party.set_value("");
			party.df.options = value("party_type");
			party.refresh();
		}
		partyType.df.onchange = resetParty;
		company.df.onchange = () => {
			fields.paid_from.control.set_value("");
			fields.paid_to.control.set_value("");
			resetParty();
		};
		function selectType(type, card) {
			panel.find("button").removeClass("btn-primary").addClass("btn-default").attr("aria-pressed", "false");
			card.find("button").removeClass("btn-default").addClass("btn-primary").attr("aria-pressed", "true");
			if (paymentType === type) return;
			paymentType = type;
			status.empty();
			heading.text(__(type));
			const transfer = type === "Internal Transfer";
			help.text(transfer
				? __("Choose two different cash or bank accounts in the same currency.")
				: __("Select a party and a cash or bank account in the same currency. The party account is filled automatically. Payments are saved without invoice allocation."));
			fields.party_type.parent.toggle(!transfer);
			fields.party.parent.toggle(!transfer);
			fields.paid_from.parent.toggle(type !== "Receive");
			fields.paid_to.parent.toggle(type !== "Pay");
			partyType.set_value(type === "Receive" ? "Customer" : "Supplier");
			resetParty();
			for (const key of ["paid_from", "paid_to"]) fields[key].control.set_value("");
		}
		company.set_value(frappe.defaults.get_user_default("Company") || "");
		date.set_value(frappe.datetime.get_today());
		panel.find("button").first().trigger("click");

		save.on("click", async () => {
			status.empty();
			const doc = {
				doctype, payment_type: paymentType,
				naming_series: frappe.get_meta(doctype).fields.find(f => f.fieldname === "naming_series").options.split("\n")[0],
			};
			for (const [key, { parent, control }] of Object.entries(fields)) {
				if (parent.css("display") === "none") continue;
				if (control.df.reqd && !value(key)) {
					frappe.msgprint(__("Please enter {0}.", [control.df.label]));
					return;
				}
				if (value(key)) doc[key] = value(key);
			}
			if (!(doc.paid_amount > 0)) return frappe.msgprint(__("Enter a positive amount."));
			if (doc.paid_from === doc.paid_to) return frappe.msgprint(__("Choose two different accounts."));
			doc.received_amount = doc.paid_amount;
			if (doc.remarks) doc.custom_remarks = 1;
			save.prop("disabled", true);
			panel.add(form).attr("inert", "");
			try {
				const currencies = await Promise.all(
					[doc.paid_from, doc.paid_to].map(async account => {
						if (account) {
							const { message } = await frappe.db.get_value("Account", account, "account_currency");
							return message.account_currency;
						}
						const { message } = await frappe.call({
							method: "erpnext.accounts.doctype.payment_entry.payment_entry.get_party_details",
							args: { company: doc.company, party_type: doc.party_type, party: doc.party, date: doc.posting_date },
						});
						return message.party_account_currency;
					})
				);
				if (!currencies[0] || currencies[0] !== currencies[1]) {
					return frappe.msgprint(__("Both accounts must use the same currency."));
				}
				const result = await frappe.call({
					method: "frappe.client.insert", args: { doc }, freeze: true,
				});
				status.text(__("Draft {0} saved.", [result.message.name]));
				for (const key of ["party", "paid_amount", "reference_no", "reference_date", "remarks"]) {
					fields[key].control.set_value("");
				}
			} finally {
				panel.add(form).removeAttr("inert");
				save.prop("disabled", false);
			}
		});
	});
};
