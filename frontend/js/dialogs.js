// Modal dialogs (R2). Every dialog is a <dialog> element from index.html driven by a small class.
//
// Communication between dialogs: `open(data)` receives data from whoever opens the dialog and returns
// a Promise that resolves with the dialog result when it closes (or null if it was cancelled), e.g.
//     const company = await vatDialog.open({ country: "HR", number: taxId, selectable: true });

import { api } from "./api.js";
import { t } from "./i18n.js";
import { applyRoleVisibility, badge, emptyRow, escapeHtml, formatDate, formatDateTime, formatMoney, formatNumber } from "./ui.js";

/** Base class: open/close, submit handling, error message and busy state. */
class Dialog {
    constructor(id) {
        this.element = document.getElementById(id);
        this.form = this.element.querySelector("form");
        this.errorBox = this.form.querySelector(".form-error");
        this.resolveResult = null;
        this.data = {};

        this.form.addEventListener("submit", (event) => this.handleSubmit(event));
        this.element.addEventListener("click", (event) => {
            if (event.target.closest('button[value="cancel"]')) {
                event.preventDefault();
                this.close(null);
            }
        });
        // Esc key: close as "cancelled" instead of leaving the Promise pending
        this.element.addEventListener("cancel", (event) => {
            event.preventDefault();
            this.close(null);
        });
    }

    open(data = {}) {
        this.data = data;
        this.form.reset();
        this.showError("");
        applyRoleVisibility(this.element);
        this.onOpen(data);
        this.element.showModal();
        const result = new Promise((resolve) => {
            this.resolveResult = resolve;
        });
        this.afterOpen(data);
        return result;
    }

    close(result) {
        if (this.element.open) this.element.close();
        const resolve = this.resolveResult;
        this.resolveResult = null;
        if (resolve) resolve(result);
    }

    async handleSubmit(event) {
        event.preventDefault();
        this.showError("");
        this.setBusy(true);
        try {
            const result = await this.onSubmit(new FormData(this.form), event.submitter);
            if (result !== undefined) this.close(result); // undefined = keep the dialog open
        } catch (error) {
            this.showError(error.message);
        } finally {
            this.setBusy(false);
        }
    }

    setBusy(busy) {
        for (const button of this.form.querySelectorAll("button:not([value=cancel])")) {
            button.disabled = busy;
        }
        this.element.classList.toggle("busy", busy);
    }

    showError(message) {
        if (!this.errorBox) return;
        this.errorBox.textContent = message;
        this.errorBox.classList.toggle("hidden", !message);
    }

    setTitle(text) {
        const title = this.form.querySelector(".dialog-title");
        if (title) title.textContent = text;
    }

    field(name) {
        return this.form.elements[name];
    }

    /** Puts the values of an object into the form fields with the same name. */
    fill(values) {
        for (const [name, value] of Object.entries(values)) {
            const input = this.field(name);
            if (!input || value === null || value === undefined) continue;
            if (input.type === "checkbox") input.checked = Boolean(value);
            else input.value = value;
        }
    }

    onOpen() {}

    afterOpen() {}

    async onSubmit() {
        return null;
    }
}

/** Removes empty strings so that PUT requests only send the fields the user filled. */
function onlyFilled(object) {
    return Object.fromEntries(Object.entries(object).filter(([, value]) => value !== "" && value !== null));
}

// ---------------------------------------------------------------------------------------------

/** Yes/No question. Resolves true or false. */
class ConfirmDialog extends Dialog {
    onOpen({ message }) {
        this.form.querySelector(".dialog-message").textContent = message;
    }

    async onSubmit(formData, submitter) {
        return submitter?.value === "ok";
    }

    async ask(message) {
        return (await this.open({ message })) === true;
    }
}

/** Create or edit a product, optionally uploading its image (BLOB). Resolves with the saved product. */
class ProductDialog extends Dialog {
    onOpen({ product }) {
        this.setTitle(product ? `${t("products.edit")} · ${product.sku}` : t("products.new"));
        if (product) this.fill(product);
    }

    async onSubmit(formData) {
        const values = {
            sku: formData.get("sku").trim(),
            name: formData.get("name").trim(),
            category: formData.get("category").trim(),
            description: formData.get("description").trim(),
            base_price: Number(formData.get("base_price")),
            stock: Number(formData.get("stock")),
        };

        let product = this.data.product
            ? await api.put(`/products/${this.data.product.id}`, { json: values })
            : await api.post("/products", { json: values });

        const image = formData.get("image");
        if (image && image.size > 0) {
            const upload = new FormData();
            upload.append("file", image);
            product = await api.put(`/products/${product.id}/image`, { form: upload });
        }
        return product;
    }
}

/** Price of one product in other currencies (remote REST service, R20). */
class PricesDialog extends Dialog {
    onOpen({ product }) {
        this.setTitle(`${t("prices.title")} · ${product.name}`);
        this.form.querySelector(".dialog-result").innerHTML = "";
    }

    afterOpen() {
        this.form.requestSubmit(); // convert as soon as it opens
    }

    async onSubmit(formData) {
        const currencies = formData.get("currencies").replaceAll(" ", "");
        const result = await api.get(`/products/${this.data.product.id}/prices?currencies=${encodeURIComponent(currencies)}`);

        const rows = result.prices.map((price) => `
            <tr><td>${escapeHtml(price.currency)}</td>
                <td class="num">${formatNumber(price.rate, 4)}</td>
                <td class="num"><strong>${escapeHtml(formatMoney(price.price, price.currency))}</strong></td></tr>`).join("");

        this.form.querySelector(".dialog-result").innerHTML = `
            <p>${escapeHtml(t("prices.base"))}: <strong>${escapeHtml(formatMoney(result.base_price, result.base_currency))}</strong>
               · ${escapeHtml(t("prices.date"))}: ${escapeHtml(formatDate(result.rates_date))}</p>
            <table><thead><tr><th>${escapeHtml(t("prices.currency"))}</th><th class="num">${escapeHtml(t("prices.rate"))}</th>
            <th class="num">${escapeHtml(t("products.price"))}</th></tr></thead><tbody>${rows}</tbody></table>`;
        return undefined; // keep it open
    }
}

/** Stock history read from the binary file (R6). */
class MovementsDialog extends Dialog {
    async onOpen({ product }) {
        this.setTitle(`${t("movements.title")} · ${product.name}`);
        const result = this.form.querySelector(".dialog-result");
        result.innerHTML = `<p class="muted">${escapeHtml(t("common.loading"))}</p>`;
        try {
            const movements = await api.get(`/products/${product.id}/movements`);
            const rows = movements.reverse().map((movement) => `
                <tr><td>${escapeHtml(formatDateTime(movement.timestamp))}</td>
                    <td>${badge("movement", movement.movement_type)}</td>
                    <td class="num ${movement.change < 0 ? "negative" : "positive"}">${movement.change > 0 ? "+" : ""}${movement.change}</td>
                    <td class="num">${movement.stock_after}</td>
                    <td>${movement.order_id ? `#${movement.order_id}` : "—"}</td></tr>`).join("");
            result.innerHTML = `
                <table><thead><tr><th>${escapeHtml(t("movements.date"))}</th><th>${escapeHtml(t("movements.type"))}</th>
                <th class="num">${escapeHtml(t("movements.change"))}</th><th class="num">${escapeHtml(t("movements.stockAfter"))}</th>
                <th>${escapeHtml(t("movements.order"))}</th></tr></thead>
                <tbody>${rows || emptyRow(5)}</tbody></table>`;
        } catch (error) {
            result.innerHTML = "";
            this.showError(error.message);
        }
    }
}

/** VAT number check with VIES (SOAP, R18). With `selectable`, the user can send the company data back. */
class VatDialog extends Dialog {
    onOpen({ country = "HR", number = "", selectable = false }) {
        this.fill({ country_code: country, vat_number: number });
        this.lastResult = null;
        this.useButton = this.form.querySelector('[data-action="use-vat"]');
        this.useButton.classList.add("hidden");
        this.selectable = selectable;
        this.form.querySelector(".dialog-result").innerHTML = "";
        if (!this.useButton.dataset.ready) {
            this.useButton.dataset.ready = "1";
            this.useButton.addEventListener("click", () => this.close(this.lastResult));
        }
    }

    afterOpen({ number = "" }) {
        if (number) this.form.requestSubmit(); // check straight away when a number was passed in
    }

    async onSubmit(formData) {
        const country = formData.get("country_code").trim().toUpperCase();
        const number = formData.get("vat_number").replaceAll(" ", "").toUpperCase();
        const result = await api.get(`/vat/${encodeURIComponent(country)}/${encodeURIComponent(number)}`);
        this.lastResult = result;

        this.form.querySelector(".dialog-result").innerHTML = `
            <div class="result-box ${result.valid ? "ok" : "bad"}">
                <strong>${escapeHtml(result.country_code)}${escapeHtml(result.vat_number)}: ${escapeHtml(t(result.valid ? "vat.valid" : "vat.invalid"))}</strong>
                ${result.name ? `<p>${escapeHtml(result.name)}</p>` : ""}
                ${result.address ? `<p class="small">${escapeHtml(result.address)}</p>` : ""}
                <p class="small muted">${escapeHtml(t("vat.checkedOn"))} ${escapeHtml(formatDate(result.request_date))}</p>
            </div>`;
        this.useButton.classList.toggle("hidden", !(this.selectable && result.valid));
        return undefined;
    }
}

/** Create an order. Opens the VAT dialog to fill the customer name from VIES. Resolves with the order. */
class OrderDialog extends Dialog {
    constructor(id, vatDialog) {
        super(id);
        this.vatDialog = vatDialog;
        this.itemsBody = this.form.querySelector(".items-table tbody");

        this.form.querySelector('[data-action="add-item"]').addEventListener("click", () => this.addItemRow());
        this.form.querySelector('[data-action="check-vat"]').addEventListener("click", () => this.checkVat());
        this.itemsBody.addEventListener("input", () => this.updateTotals());
        this.itemsBody.addEventListener("click", (event) => {
            if (event.target.closest('[data-action="remove-item"]')) {
                event.target.closest("tr").remove();
                this.updateTotals();
            }
        });
    }

    onOpen({ products }) {
        this.products = products.filter((product) => product.stock > 0);
        this.itemsBody.innerHTML = "";
        this.form.querySelector(".vat-note").textContent = "";
        this.addItemRow();
    }

    addItemRow() {
        const options = this.products.map((product) =>
            `<option value="${product.id}">${escapeHtml(product.sku)} · ${escapeHtml(product.name)} (${escapeHtml(t("products.stock"))}: ${product.stock})</option>`).join("");
        const row = document.createElement("tr");
        row.innerHTML = `
            <td><select name="product_id">${options}</select></td>
            <td class="num"><input name="quantity" type="number" min="1" value="1" required class="qty"></td>
            <td class="num subtotal"></td>
            <td><button type="button" class="btn btn-small" data-action="remove-item" title="${escapeHtml(t("common.delete"))}">✕</button></td>`;
        this.itemsBody.append(row);
        this.updateTotals();
    }

    updateTotals() {
        let total = 0;
        for (const row of this.itemsBody.rows) {
            const product = this.products.find((item) => item.id === Number(row.querySelector("select").value));
            const quantity = Number(row.querySelector(".qty").value) || 0;
            const subtotal = product ? product.base_price * quantity : 0;
            row.querySelector(".subtotal").textContent = formatMoney(subtotal);
            total += subtotal;
        }
        this.form.querySelector(".order-total").innerHTML = `${escapeHtml(t("orders.total"))}: <strong>${escapeHtml(formatMoney(total))}</strong>`;
    }

    /** Dialog → dialog communication: send the tax ID to the VAT dialog and receive the company back. */
    async checkVat() {
        const taxId = this.field("customer_tax_id").value.trim();
        const company = await this.vatDialog.open({ country: "HR", number: taxId, selectable: true });
        if (!company) return;

        this.field("customer_tax_id").value = company.vat_number;
        if (company.name) this.field("customer_name").value = company.name;
        this.form.querySelector(".vat-note").textContent = `${t("orders.vatConfirmed")} (${formatDate(company.request_date)})`;
    }

    async onSubmit(formData) {
        // Join repeated products into one line
        const quantities = new Map();
        for (const row of this.itemsBody.rows) {
            const productId = Number(row.querySelector("select").value);
            const quantity = Number(row.querySelector(".qty").value);
            quantities.set(productId, (quantities.get(productId) ?? 0) + quantity);
        }
        if (quantities.size === 0) throw new Error(t("orders.noItems"));

        return api.post("/orders", {
            json: {
                customer_name: formData.get("customer_name").trim(),
                customer_tax_id: formData.get("customer_tax_id").trim(),
                items: [...quantities].map(([product_id, quantity]) => ({ product_id, quantity })),
            },
        });
    }
}

/** Edit customer data or status of an order. Resolves with the updated order. */
class OrderEditDialog extends Dialog {
    onOpen({ order }) {
        this.setTitle(`${t("orders.edit")} #${order.id}`);
        this.fill(order);
    }

    async onSubmit(formData) {
        const order = this.data.order;
        const changes = {};
        for (const name of ["customer_name", "customer_tax_id", "status"]) {
            const value = formData.get(name).trim();
            if (value !== order[name]) changes[name] = value;
        }
        if (Object.keys(changes).length === 0) return null;
        return api.put(`/orders/${order.id}`, { json: changes });
    }
}

/** Verify the RSA-PSS signature of an invoice (R26). Can receive the file and signature already filled. */
class VerifyDialog extends Dialog {
    onOpen({ blob = null, fileName = "", signature = "" }) {
        this.prefilledBlob = blob;
        this.prefilledName = fileName;
        const note = this.form.querySelector(".prefilled-file");
        note.textContent = blob ? `${t("security.prefilled")}: ${fileName}` : "";
        note.classList.toggle("hidden", !blob);
        this.field("signature").value = signature;
        this.form.querySelector(".dialog-result").innerHTML = "";
    }

    async onSubmit(formData) {
        const chosen = formData.get("file");
        const upload = new FormData();
        if (chosen && chosen.size > 0) upload.append("file", chosen);
        else if (this.prefilledBlob) upload.append("file", this.prefilledBlob, this.prefilledName);
        else throw new Error(t("security.noFile"));
        upload.append("signature", formData.get("signature").trim());

        const result = await api.post("/security/verify", { form: upload });
        this.form.querySelector(".dialog-result").innerHTML = `
            <div class="result-box ${result.valid ? "ok" : "bad"}"><strong>${escapeHtml(t(result.valid ? "security.validSignature" : "security.invalidSignature"))}</strong></div>`;
        return undefined;
    }
}

/** Secure inbox (R24): the browser encrypts with the server public key; only the server can decrypt. */
class InboxDialog extends Dialog {
    constructor(id) {
        super(id);
        this.form.querySelector('[data-action="decrypt"]').addEventListener("click", () => this.decrypt());
    }

    onOpen() {
        this.form.querySelector(".dialog-result").innerHTML = "";
    }

    async importPublicKey() {
        if (!window.crypto?.subtle) throw new Error(t("security.noWebCrypto"));
        const { public_key_pem } = await api.get("/security/public-key");
        const base64 = public_key_pem.replace(/-----[^-]+-----/g, "").replace(/\s+/g, "");
        const der = Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
        return crypto.subtle.importKey("spki", der, { name: "RSA-OAEP", hash: "SHA-256" }, false, ["encrypt"]);
    }

    async onSubmit(formData) {
        const key = await this.importPublicKey();
        const plain = new TextEncoder().encode(formData.get("message"));
        if (plain.length > 190) throw new Error(t("security.tooLong"));
        const encrypted = new Uint8Array(await crypto.subtle.encrypt({ name: "RSA-OAEP" }, key, plain));
        this.field("ciphertext").value = btoa(String.fromCharCode(...encrypted));
        this.form.querySelector(".dialog-result").innerHTML = "";
        return undefined;
    }

    async decrypt() {
        this.showError("");
        const ciphertext = this.field("ciphertext").value;
        if (!ciphertext) {
            this.showError(t("security.encryptFirst"));
            return;
        }
        try {
            const result = await api.post("/security/decrypt", { json: { ciphertext } });
            this.form.querySelector(".dialog-result").innerHTML = `
                <div class="result-box ok">${escapeHtml(t("security.decrypted"))}: <strong>${escapeHtml(result.plain_text)}</strong></div>`;
        } catch (error) {
            this.showError(error.message);
        }
    }
}

/** Create or edit an entry of a file-based collection (suppliers JSON / carriers XML). */
class CodeItemDialog extends Dialog {
    constructor(id, { path, newKey, editKey, numberFields = [] }) {
        super(id);
        this.path = path;
        this.newKey = newKey;
        this.editKey = editKey;
        this.numberFields = numberFields;
    }

    onOpen({ item }) {
        this.setTitle(item ? `${t(this.editKey)} · ${item.code}` : t(this.newKey));
        if (item) this.fill(item);
        this.field("code").disabled = Boolean(item); // the code identifies the record
    }

    async onSubmit(formData) {
        const values = {};
        for (const [name, value] of formData) {
            values[name] = this.numberFields.includes(name) ? Number(value) : String(value).trim();
        }
        if (this.data.item) {
            delete values.code;
            return api.put(`${this.path}/${encodeURIComponent(this.data.item.code)}`, { json: values });
        }
        return api.post(this.path, { json: values });
    }
}

/** Create or edit a user. On edit the password is optional (empty = keep the current one). */
class UserDialog extends Dialog {
    onOpen({ user }) {
        this.setTitle(user ? `${t("users.edit")} · ${user.username}` : t("users.new"));
        this.field("password").required = !user;
        this.form.querySelector(".password-note").classList.toggle("hidden", !user);
        if (user) this.fill(user);
        else this.field("is_active").checked = true;
        this.field("is_active").closest("label").classList.toggle("hidden", !user);
    }

    async onSubmit(formData) {
        const values = onlyFilled({
            username: formData.get("username").trim(),
            password: formData.get("password"),
            role: formData.get("role"),
        });
        if (!this.data.user) return api.post("/users", { json: values });

        values.is_active = this.field("is_active").checked;
        return api.put(`/users/${this.data.user.id}`, { json: values });
    }
}

// ---------------------------------------------------------------------------------------------

export const confirmDialog = new ConfirmDialog("confirm-dialog");
export const productDialog = new ProductDialog("product-dialog");
export const pricesDialog = new PricesDialog("prices-dialog");
export const movementsDialog = new MovementsDialog("movements-dialog");
export const vatDialog = new VatDialog("vat-dialog");
export const orderDialog = new OrderDialog("order-dialog", vatDialog);
export const orderEditDialog = new OrderEditDialog("order-edit-dialog");
export const verifyDialog = new VerifyDialog("verify-dialog");
export const inboxDialog = new InboxDialog("inbox-dialog");
export const supplierDialog = new CodeItemDialog("supplier-dialog", {
    path: "/suppliers", newKey: "suppliers.new", editKey: "suppliers.edit",
});
export const carrierDialog = new CodeItemDialog("carrier-dialog", {
    path: "/carriers", newKey: "carriers.new", editKey: "carriers.edit",
    numberFields: ["price_per_shipment", "delivery_days"],
});
export const userDialog = new UserDialog("user-dialog");
