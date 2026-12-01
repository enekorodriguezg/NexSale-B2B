// Small client for the NexSale REST API: keeps the JWT and turns HTTP errors into exceptions.

const TOKEN_KEY = "nexsale_token";

let token = readStoredToken();
let onUnauthorized = () => {};

/** Error thrown for any non-2xx answer. `status` is the HTTP code, `message` the API detail. */
export class ApiError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}

function readStoredToken() {
    try {
        return sessionStorage.getItem(TOKEN_KEY);
    } catch {
        return null;
    }
}

export function setToken(newToken) {
    token = newToken;
    try {
        if (newToken) sessionStorage.setItem(TOKEN_KEY, newToken);
        else sessionStorage.removeItem(TOKEN_KEY);
    } catch {
        // Storage not available: the token only lives in memory
    }
}

export function hasToken() {
    return Boolean(token);
}

/** Function called when the API answers 401 (expired or invalid session). */
export function setUnauthorizedHandler(handler) {
    onUnauthorized = handler;
}

/** FastAPI returns `detail` as text, or as a list of validation errors (422). */
function errorMessage(body, status) {
    if (!body || body.detail === undefined) return `HTTP ${status}`;
    if (typeof body.detail === "string") return body.detail;
    if (Array.isArray(body.detail)) {
        return body.detail
            .map((error) => `${error.loc ? error.loc[error.loc.length - 1] + ": " : ""}${error.msg}`)
            .join(" · ");
    }
    return JSON.stringify(body.detail);
}

/**
 * Sends a request to the API.
 *  - `json`: object sent as JSON body
 *  - `form`: FormData or URLSearchParams body (files, login)
 *  - `raw`: return the Response itself (for files) instead of parsed JSON
 */
export async function request(method, url, { json, form, raw = false } = {}) {
    const headers = {};
    if (token) headers.Authorization = `Bearer ${token}`;

    let body;
    if (json !== undefined) {
        headers["Content-Type"] = "application/json";
        body = JSON.stringify(json);
    } else if (form !== undefined) {
        body = form; // the browser sets the right Content-Type
    }

    const response = await fetch(url, { method, headers, body });

    if (response.status === 401 && token) {
        onUnauthorized();
    }
    if (!response.ok) {
        const errorBody = await response.json().catch(() => null);
        throw new ApiError(response.status, errorMessage(errorBody, response.status));
    }
    if (raw) return response;
    if (response.status === 204) return null;
    return response.json();
}

export const api = {
    get: (url, options) => request("GET", url, options),
    post: (url, options) => request("POST", url, options),
    put: (url, options) => request("PUT", url, options),
    delete: (url, options) => request("DELETE", url, options),
};

/** Builds "/path?a=1&b=2", skipping empty values. */
export function withQuery(path, params) {
    const query = new URLSearchParams();
    for (const [key, value] of Object.entries(params)) {
        if (value !== undefined && value !== null && value !== "") query.set(key, value);
    }
    const text = query.toString();
    return text ? `${path}?${text}` : path;
}
