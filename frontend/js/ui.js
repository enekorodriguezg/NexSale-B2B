// Shared helpers for building the interface: session data, formatting, toasts and role visibility.

import { getLanguage, t } from "./i18n.js";

/** Data of the logged-in user ({ id, username, role }) and company currency (only known by admins). */
export const session = {
    user: null,
    currency: null,
};

export function hasRole(...roles) {
    return session.user !== null && roles.includes(session.user.role);
}

/** Shows or hides every element with data-roles="admin,warehouse" depending on the current user. */
export function applyRoleVisibility(root = document) {
    for (const element of root.querySelectorAll("[data-roles]")) {
        const allowed = element.dataset.roles.split(",");
        element.classList.toggle("hidden", !hasRole(...allowed));
    }
}

/** Escapes text before putting it inside HTML, so data from the API can never inject markup. */
export function escapeHtml(value) {
    return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
}

const LOCALES = { en: "en-GB", hr: "hr-HR", es: "es-ES" };

function locale() {
    return LOCALES[getLanguage()] ?? "en-GB";
}

export function formatNumber(value, decimals = 2) {
    return new Intl.NumberFormat(locale(), {
        minimumFractionDigits: decimals,
        maximumFractionDigits: decimals,
    }).format(value);
}

/** Money with the company currency when we know it, otherwise just the number. */
export function formatMoney(value, currency = session.currency) {
    if (!currency) return formatNumber(value);
    try {
        return new Intl.NumberFormat(locale(), { style: "currency", currency }).format(value);
    } catch {
        return `${formatNumber(value)} ${currency}`;
    }
}

export function formatDateTime(value) {
    return new Intl.DateTimeFormat(locale(), { dateStyle: "short", timeStyle: "medium" }).format(new Date(value));
}

export function formatDate(value) {
    return new Intl.DateTimeFormat(locale(), { dateStyle: "medium" }).format(new Date(value));
}

/** Small message in the corner. `action` = { label, onClick } adds a button to it. */
export function toast(message, { error = false, action = null, duration = 5000 } = {}) {
    const area = document.getElementById("toast-area");
    const box = document.createElement("div");
    box.className = `toast ${error ? "toast-error" : ""}`;

    const text = document.createElement("span");
    text.textContent = message;
    box.append(text);

    if (action) {
        const button = document.createElement("button");
        button.className = "btn btn-small";
        button.textContent = action.label;
        button.addEventListener("click", () => {
            box.remove();
            action.onClick();
        });
        box.append(button);
    }

    area.append(box);
    setTimeout(() => box.remove(), action ? duration * 2 : duration);
}

export function toastError(error) {
    toast(error.message ?? String(error), { error: true });
}

/** Badge with a translated label, e.g. statusBadge("status", "pending"). */
export function badge(group, value, extraClass = "") {
    return `<span class="badge badge-${escapeHtml(String(value).toLowerCase())} ${extraClass}">${escapeHtml(t(`${group}.${value}`))}</span>`;
}

/** Row shown when a table has no data. */
export function emptyRow(columns) {
    return `<tr><td colspan="${columns}" class="empty">${escapeHtml(t("common.empty"))}</td></tr>`;
}

/** Saves a Blob as a file in the user's computer. */
export function downloadBlob(blob, fileName) {
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = fileName;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
}
