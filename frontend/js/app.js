// Entry point: login, navigation between views and the content of every view.

import { api, hasToken, setToken, setUnauthorizedHandler, withQuery } from "./api.js";
import { applyTranslations, getLanguage, onLanguageChange, setLanguage, t } from "./i18n.js";
import {
    applyRoleVisibility, badge, downloadBlob, emptyRow, escapeHtml, formatMoney, formatNumber,
    hasRole, session, toast, toastError,
} from "./ui.js";
import {
    carrierDialog, confirmDialog, inboxDialog, movementsDialog, orderDialog, orderEditDialog,
    pricesDialog, productDialog, supplierDialog, userDialog, vatDialog, verifyDialog,
} from "./dialogs.js";

const $ = (selector) => document.querySelector(selector);

/** Data currently shown, so actions on a row can find the full object by its id. */
const state = {
    view: "products",
    products: [],
    orders: [],
    suppliers: [],
    carriers: [],
    users: [],
    lastBatch: null,
};

// ============================================================ SESSION

async function login(event) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector(".form-error");
    error.classList.add("hidden");

    try {
        const body = new URLSearchParams({
            username: form.username.value.trim(),
            password: form.password.value,
        });
        const { access_token } = await api.post("/auth/login", { form: body });
        setToken(access_token);
        form.reset();
        await startSession();
    } catch (err) {
        error.textContent = err.status === 401 ? t("login.failed") : err.message;
        error.classList.remove("hidden");
    }
}

async function startSession() {
    session.user = await api.get("/auth/me");
    session.currency = null;
    if (hasRole("admin")) {
        session.currency = (await api.get("/settings")).currency;
    }

    $("#user-badge").textContent = `${session.user.username} · ${t(`roles.${session.user.role}`)}`;
    $("#user-badge").classList.remove("hidden");
    $("#logout-button").classList.remove("hidden");
    $("#login-view").classList.add("hidden");
    $("#app-view").classList.remove("hidden");
    applyRoleVisibility();
    showView("products");
}

function logout(message) {
    setToken(null);
    session.user = null;
    $("#app-view").classList.add("hidden");
    $("#login-view").classList.remove("hidden");
    $("#user-badge").classList.add("hidden");
    $("#logout-button").classList.add("hidden");
    for (const dialog of document.querySelectorAll("dialog[open]")) dialog.close();
    if (message) toast(message, { error: true });
}

// ============================================================ NAVIGATION

const loaders = {
    products: loadProducts,
    orders: loadOrders,
    suppliers: loadSuppliers,
    carriers: loadCarriers,
    vat: renderBatchResult,
    users: loadUsers,
    settings: loadSettings,
    security: loadPublicKey,
};

function showView(name) {
    state.view = name;
    for (const section of document.querySelectorAll(".view")) {
        section.classList.toggle("active", section.id === `view-${name}`);
    }
    for (const button of document.querySelectorAll("#sidebar button")) {
        button.classList.toggle("active", button.dataset.view === name);
    }
    loaders[name]().catch(toastError);
}

/** Re-draws the current view (after a change, or with the new language). */
function refresh() {
    if (session.user) loaders[state.view]().catch(toastError);
}

// ============================================================ PRODUCTS

async function loadProducts() {
    const filter = new FormData($("#products-filter"));
    state.products = await api.get(withQuery("/products", Object.fromEntries(filter)));
    const canManage = hasRole("admin", "warehouse");

    $("#products-body").innerHTML = state.products.map((product) => `
        <tr data-id="${product.id}">
            <td><div class="thumb" data-image="${product.id}"></div></td>
            <td class="mono">${escapeHtml(product.sku)}</td>
            <td><strong>${escapeHtml(product.name)}</strong><div class="small muted">${escapeHtml(product.description ?? "")}</div></td>
            <td>${escapeHtml(product.category)}</td>
            <td class="num">${escapeHtml(formatMoney(product.base_price))}</td>
            <td class="num">${product.stock}</td>
            <td class="num">${escapeHtml(formatMoney(product.inventory_value))}</td>
            <td>${badge("stock", product.stock_status)}</td>
            <td class="actions">
                <button class="btn btn-small" data-action="prices">${escapeHtml(t("products.prices"))}</button>
                ${canManage ? `
                <button class="btn btn-small" data-action="movements">${escapeHtml(t("products.movements"))}</button>
                <button class="btn btn-small" data-action="edit">${escapeHtml(t("common.edit"))}</button>
                <button class="btn btn-small btn-danger" data-action="delete">${escapeHtml(t("common.delete"))}</button>` : ""}
            </td>
        </tr>`).join("") || emptyRow(9);

    loadThumbnails();
}

/** Product id -> Blob URL of its image, or null when it has none (so it is not requested again). */
const imageCache = new Map();

/** Product images are protected by the token, so they are downloaded with fetch and shown as Blob URLs. */
async function loadThumbnails() {
    for (const box of document.querySelectorAll("[data-image]")) {
        const id = box.dataset.image;
        if (!imageCache.has(id)) {
            try {
                const response = await api.get(`/products/${id}/image`, { raw: true });
                imageCache.set(id, URL.createObjectURL(await response.blob()));
            } catch {
                imageCache.set(id, null);
            }
        }
        const url = imageCache.get(id);
        if (url) box.innerHTML = `<img src="${url}" alt="">`;
    }
}

async function onProductAction(action, product) {
    if (action === "prices") return pricesDialog.open({ product });
    if (action === "movements") return movementsDialog.open({ product });
    if (action === "edit") {
        if (await productDialog.open({ product })) {
            imageCache.delete(String(product.id));
            toast(t("common.saved"));
            await loadProducts();
        }
        return;
    }
    if (action === "delete" && await confirmDialog.ask(t("products.confirmDelete", { name: product.name }))) {
        await api.delete(`/products/${product.id}`);
        imageCache.delete(String(product.id));
        toast(t("common.deleted"));
        await loadProducts();
    }
}

// ============================================================ ORDERS

async function loadOrders() {
    const filter = new FormData($("#orders-filter"));
    state.orders = await api.get(withQuery("/orders", Object.fromEntries(filter)));
    const canEdit = hasRole("admin", "commercial");
    const canDelete = hasRole("admin");

    $("#orders-body").innerHTML = state.orders.map((order) => {
        const items = order.items.map((item) =>
            `${item.quantity} × ${escapeHtml(item.product?.name ?? "?")}`).join("<br>");
        const closed = order.status === "cancelled" || order.status === "completed";
        return `
        <tr data-id="${order.id}">
            <td>#${order.id}</td>
            <td><strong>${escapeHtml(order.customer_name)}</strong></td>
            <td class="mono">${escapeHtml(order.customer_tax_id)}</td>
            <td class="small">${items}</td>
            <td class="num">${escapeHtml(formatMoney(order.order_price))}</td>
            <td>${badge("status", order.status)}</td>
            <td class="actions">
                <button class="btn btn-small" data-action="pdf">PDF</button>
                <button class="btn btn-small" data-action="rtf">RTF</button>
                ${canEdit && !closed ? `<button class="btn btn-small" data-action="edit">${escapeHtml(t("common.edit"))}</button>` : ""}
                ${canDelete ? `<button class="btn btn-small btn-danger" data-action="delete">${escapeHtml(t("common.delete"))}</button>` : ""}
            </td>
        </tr>`;
    }).join("") || emptyRow(7);
}

async function newOrder() {
    const products = await api.get("/products");
    const order = await orderDialog.open({ products });
    if (order) {
        toast(t("orders.created", { id: order.id }));
        await loadOrders();
    }
}

/** Downloads the signed invoice and offers to verify its signature in the verify dialog. */
async function downloadInvoice(order, format) {
    const response = await api.get(`/orders/${order.id}/report?format=${format}`, { raw: true });
    const blob = await response.blob();
    const signature = response.headers.get("X-Signature") ?? "";
    const fileName = `order_${order.id}_invoice.${format}`;
    downloadBlob(blob, fileName);

    toast(t("orders.invoiceDownloaded", { file: fileName }), {
        action: {
            label: t("security.verify"),
            onClick: () => verifyDialog.open({ blob, fileName, signature }),
        },
    });
}

async function onOrderAction(action, order) {
    if (action === "pdf" || action === "rtf") return downloadInvoice(order, action);
    if (action === "edit") {
        if (await orderEditDialog.open({ order })) {
            toast(t("common.saved"));
            await loadOrders();
        }
        return;
    }
    if (action === "delete" && await confirmDialog.ask(t("orders.confirmDelete", { id: order.id }))) {
        await api.delete(`/orders/${order.id}`);
        toast(t("common.deleted"));
        await loadOrders();
    }
}

// ============================================================ SUPPLIERS (JSON) AND CARRIERS (XML)

async function loadSuppliers() {
    const filter = new FormData($("#suppliers-filter"));
    state.suppliers = await api.get(withQuery("/suppliers", Object.fromEntries(filter)));
    $("#suppliers-body").innerHTML = state.suppliers.map((supplier) => `
        <tr data-id="${escapeHtml(supplier.code)}">
            <td class="mono">${escapeHtml(supplier.code)}</td>
            <td><strong>${escapeHtml(supplier.name)}</strong></td>
            <td>${escapeHtml(supplier.contact_person)}</td>
            <td><a href="mailto:${escapeHtml(supplier.email)}">${escapeHtml(supplier.email)}</a></td>
            <td>${escapeHtml(supplier.phone)}</td>
            <td>${escapeHtml(supplier.category)}</td>
            <td class="actions">
                <button class="btn btn-small" data-action="edit">${escapeHtml(t("common.edit"))}</button>
                <button class="btn btn-small btn-danger" data-action="delete">${escapeHtml(t("common.delete"))}</button>
            </td>
        </tr>`).join("") || emptyRow(7);
}

async function loadCarriers() {
    state.carriers = await api.get("/carriers");
    const canManage = hasRole("admin", "warehouse");
    $("#carriers-body").innerHTML = state.carriers.map((carrier) => `
        <tr data-id="${escapeHtml(carrier.code)}">
            <td class="mono">${escapeHtml(carrier.code)}</td>
            <td><strong>${escapeHtml(carrier.name)}</strong></td>
            <td>${escapeHtml(carrier.phone)}</td>
            <td class="num">${escapeHtml(formatMoney(carrier.price_per_shipment))}</td>
            <td class="num">${carrier.delivery_days}</td>
            <td class="actions">${canManage ? `
                <button class="btn btn-small" data-action="edit">${escapeHtml(t("common.edit"))}</button>
                <button class="btn btn-small btn-danger" data-action="delete">${escapeHtml(t("common.delete"))}</button>` : ""}
            </td>
        </tr>`).join("") || emptyRow(6);
}

/** Same actions for both file-based collections. */
async function onCodeItemAction(action, item, { dialog, path, reload }) {
    if (action === "edit") {
        if (await dialog.open({ item })) {
            toast(t("common.saved"));
            await reload();
        }
        return;
    }
    if (action === "delete" && await confirmDialog.ask(t("common.confirmDeleteItem", { name: item.name }))) {
        await api.delete(`${path}/${encodeURIComponent(item.code)}`);
        toast(t("common.deleted"));
        await reload();
    }
}

// ============================================================ VAT BATCH (thread pool)

async function runVatBatch(event) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector(".form-error");
    error.classList.add("hidden");
    const mode = event.submitter?.value ?? "parallel";
    const vat_numbers = form.numbers.value.split(/[\n,;]+/).map((line) => line.trim()).filter(Boolean);

    const buttons = form.querySelectorAll("button");
    buttons.forEach((button) => { button.disabled = true; });
    $("#vat-batch-result").innerHTML = `<div class="card"><p class="muted">${escapeHtml(t("vat.running"))}</p></div>`;

    try {
        const run = (parallel) => api.post(`/vat/batch?parallel=${parallel}`, { json: { vat_numbers } });
        if (mode === "compare") {
            const parallel = await run(true);
            const sequential = await run(false);
            state.lastBatch = { results: parallel.results, runs: [parallel, sequential] };
        } else {
            const result = await run(mode === "parallel");
            state.lastBatch = { results: result.results, runs: [result] };
        }
        renderBatchResult();
    } catch (err) {
        $("#vat-batch-result").innerHTML = "";
        error.textContent = err.message;
        error.classList.remove("hidden");
    } finally {
        buttons.forEach((button) => { button.disabled = false; });
    }
}

async function renderBatchResult() {
    const batch = state.lastBatch;
    if (!batch) {
        $("#vat-batch-result").innerHTML = "";
        return;
    }
    const slowest = Math.max(...batch.runs.map((run) => run.elapsed_seconds));
    const bars = batch.runs.map((run) => `
        <div class="time-bar">
            <span class="time-label">${escapeHtml(t(`vat.mode.${run.mode}`))} · ${escapeHtml(t("vat.threads"))}: ${run.workers}</span>
            <span class="bar"><span style="width:${Math.max(4, (run.elapsed_seconds / slowest) * 100)}%" class="bar-${run.mode}"></span></span>
            <strong>${formatNumber(run.elapsed_seconds, 2)} s</strong>
        </div>`).join("");

    let speedup = "";
    if (batch.runs.length === 2 && batch.runs[0].elapsed_seconds > 0) {
        const factor = batch.runs[1].elapsed_seconds / batch.runs[0].elapsed_seconds;
        speedup = `<p>${escapeHtml(t("vat.speedup", { factor: formatNumber(factor, 1) }))}</p>`;
    }

    const rows = batch.results.map((item) => {
        const result = item.result;
        const status = item.error
            ? `<span class="badge badge-error">${escapeHtml(t("common.error"))}</span>`
            : `<span class="badge ${result.valid ? "badge-ok" : "badge-bad"}">${escapeHtml(t(result.valid ? "vat.valid" : "vat.invalid"))}</span>`;
        return `<tr><td class="mono">${escapeHtml(item.vat)}</td><td>${status}</td>
            <td>${escapeHtml(result?.name ?? item.error ?? "")}</td><td class="small">${escapeHtml(result?.address ?? "")}</td></tr>`;
    }).join("");

    $("#vat-batch-result").innerHTML = `
        <div class="card">
            <h3>${escapeHtml(t("vat.times"))}</h3>${bars}${speedup}
        </div>
        <div class="card table-card">
            <table><thead><tr><th>${escapeHtml(t("vat.number"))}</th><th>${escapeHtml(t("orders.status"))}</th>
            <th>${escapeHtml(t("common.name"))}</th><th>${escapeHtml(t("vat.address"))}</th></tr></thead>
            <tbody>${rows}</tbody></table>
        </div>`;
}

// ============================================================ USERS

async function loadUsers() {
    state.users = await api.get("/users");
    $("#users-body").innerHTML = state.users.map((user) => `
        <tr data-id="${user.id}" class="${user.is_active ? "" : "inactive"}">
            <td>${user.id}</td>
            <td><strong>${escapeHtml(user.username)}</strong></td>
            <td>${badge("roles", user.role)}</td>
            <td>${escapeHtml(t(user.is_active ? "common.yes" : "common.no"))}</td>
            <td class="actions">
                <button class="btn btn-small" data-action="edit">${escapeHtml(t("common.edit"))}</button>
                ${user.id !== session.user.id
                    ? `<button class="btn btn-small btn-danger" data-action="delete">${escapeHtml(t("common.delete"))}</button>` : ""}
            </td>
        </tr>`).join("") || emptyRow(5);
}

async function onUserAction(action, user) {
    if (action === "edit") {
        if (await userDialog.open({ user })) {
            toast(t("common.saved"));
            await loadUsers();
        }
        return;
    }
    if (action === "delete" && await confirmDialog.ask(t("users.confirmDelete", { name: user.username }))) {
        await api.delete(`/users/${user.id}`);
        toast(t("common.deleted"));
        await loadUsers();
    }
}

// ============================================================ SETTINGS AND BACKUPS

async function loadSettings() {
    const settings = await api.get("/settings");
    const form = $("#settings-form");
    for (const [name, value] of Object.entries(settings)) {
        if (form.elements[name]) form.elements[name].value = value;
    }
}

async function saveSettings(event) {
    event.preventDefault();
    const form = event.target;
    const error = form.querySelector(".form-error");
    error.classList.add("hidden");
    try {
        const settings = await api.put("/settings", {
            json: {
                company_name: form.company_name.value.trim(),
                currency: form.currency.value.trim().toUpperCase(),
                low_stock_threshold: Number(form.low_stock_threshold.value),
            },
        });
        session.currency = settings.currency;
        toast(t("common.saved"));
    } catch (err) {
        error.textContent = err.message;
        error.classList.remove("hidden");
    }
}

async function runBackup(button) {
    const line = $("#backup-result");
    button.disabled = true;
    line.textContent = t("common.loading");
    line.className = "result-line";
    try {
        const result = await api.post("/backups");
        line.textContent = `${t("settings.backupDone")}: ${result.file} (exit code ${result.exit_code})`;
        line.classList.add("ok");
    } catch (err) {
        line.textContent = `${t("settings.backupFailed")}: ${err.message}`;
        line.classList.add("bad");
    } finally {
        button.disabled = false;
    }
}

// ============================================================ SECURITY

async function loadPublicKey() {
    const { public_key_pem } = await api.get("/security/public-key");
    $("#public-key").textContent = public_key_pem;
}

// ============================================================ EVENTS

/** One listener per table: finds the clicked button and the object of its row. */
function onTableClick(bodySelector, list, handler) {
    $(bodySelector).addEventListener("click", (event) => {
        const button = event.target.closest("button[data-action]");
        if (!button) return;
        const id = button.closest("tr").dataset.id;
        const item = state[list].find((entry) => String(entry.id ?? entry.code) === id);
        if (item) handler(button.dataset.action, item).catch(toastError);
    });
}

async function openCreateDialog(dialog, reload, data = {}) {
    if (await dialog.open(data)) {
        toast(t("common.saved"));
        await reload();
    }
}

const globalActions = {
    "new-product": () => openCreateDialog(productDialog, loadProducts),
    "new-order": newOrder,
    "new-supplier": () => openCreateDialog(supplierDialog, loadSuppliers),
    "new-carrier": () => openCreateDialog(carrierDialog, loadCarriers),
    "new-user": () => openCreateDialog(userDialog, loadUsers),
    "open-vat": () => vatDialog.open({}),
    "open-verify": () => verifyDialog.open({}),
    "open-inbox": () => inboxDialog.open({}),
    backup: (button) => runBackup(button),
};

function bindEvents() {
    $("#login-form").addEventListener("submit", login);
    $("#logout-button").addEventListener("click", () => logout());
    $("#language-select").addEventListener("change", (event) => setLanguage(event.target.value));

    $("#sidebar").addEventListener("click", (event) => {
        const button = event.target.closest("button[data-view]");
        if (button) showView(button.dataset.view);
    });

    $(".content").addEventListener("click", (event) => {
        const button = event.target.closest("button[data-action]");
        if (button && globalActions[button.dataset.action]) {
            globalActions[button.dataset.action](button)?.catch?.(toastError);
        }
    });

    for (const [formId, loader] of [["#products-filter", loadProducts], ["#orders-filter", loadOrders], ["#suppliers-filter", loadSuppliers]]) {
        $(formId).addEventListener("submit", (event) => {
            event.preventDefault();
            loader().catch(toastError);
        });
    }

    onTableClick("#products-body", "products", onProductAction);
    onTableClick("#orders-body", "orders", onOrderAction);
    onTableClick("#suppliers-body", "suppliers", (action, item) =>
        onCodeItemAction(action, item, { dialog: supplierDialog, path: "/suppliers", reload: loadSuppliers }));
    onTableClick("#carriers-body", "carriers", (action, item) =>
        onCodeItemAction(action, item, { dialog: carrierDialog, path: "/carriers", reload: loadCarriers }));
    onTableClick("#users-body", "users", onUserAction);

    $("#vat-batch-form").addEventListener("submit", runVatBatch);
    $("#settings-form").addEventListener("submit", saveSettings);
}

// ============================================================ START

async function start() {
    applyTranslations();
    $("#language-select").value = getLanguage();
    bindEvents();

    // Language change (R3): translate the static texts and redraw the current view, without reloading the page
    onLanguageChange(() => {
        if (session.user) {
            $("#user-badge").textContent = `${session.user.username} · ${t(`roles.${session.user.role}`)}`;
        }
        refresh();
    });

    setUnauthorizedHandler(() => logout(t("login.expired")));

    if (hasToken()) {
        try {
            await startSession();
        } catch {
            logout();
        }
    }
}

start();
