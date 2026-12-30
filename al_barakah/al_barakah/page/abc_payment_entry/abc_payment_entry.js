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
			card.find("button").on("click", () => frappe.new_doc(doctype, { payment_type: type }));
		}
	});
};
