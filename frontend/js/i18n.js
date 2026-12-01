// Interface translations (R3): English, Croatian and Spanish. The language changes without reloading the page.
//
//  - Static texts in index.html use data-i18n="key" (text) or data-i18n-placeholder="key".
//  - Texts built in JavaScript use t("key", { param: value }).

const STORAGE_KEY = "nexsale_language";
const DEFAULT_LANGUAGE = "en";

const translations = {
    en: {
        common: {
            language: "Language", logout: "Log out", apply: "Apply", asc: "Ascending", desc: "Descending",
            save: "Save", cancel: "Cancel", close: "Close", edit: "Edit", delete: "Delete", yes: "Yes", no: "No",
            confirm: "Confirm", code: "Code", name: "Name", phone: "Phone", empty: "No data",
            loading: "Loading…", error: "Error", saved: "Saved", deleted: "Deleted",
            confirmDeleteItem: "Delete \"{name}\"?",
        },
        login: {
            title: "Sign in", subtitle: "NexSale B2B sales and inventory portal", username: "Username",
            password: "Password", submit: "Sign in", failed: "Wrong username or password",
            expired: "Your session has expired. Please sign in again.",
            demo: "Demo users: admin / user_com / user_ware (password = username)",
        },
        nav: {
            products: "Products", orders: "Orders", suppliers: "Suppliers", carriers: "Carriers",
            vat: "VAT check", users: "Users", settings: "Settings", security: "Security",
        },
        roles: { admin: "Administrator", commercial: "Sales", warehouse: "Warehouse" },
        status: { pending: "Pending", shipped: "Shipped", completed: "Completed", cancelled: "Cancelled" },
        stock: { IN_STOCK: "In stock", LOW_STOCK: "Low stock", OUT_OF_STOCK: "Out of stock" },
        movement: {
            ORDER_CREATED: "Order", ORDER_CANCELLED: "Order cancelled",
            ORDER_DELETED: "Order deleted", MANUAL_ADJUSTMENT: "Manual adjustment",
        },
        products: {
            title: "Product catalogue", new: "New product", edit: "Edit product", name: "Name",
            category: "Category", price: "Price", stock: "Stock", inventoryValue: "Inventory value",
            status: "Status", description: "Description", image: "Image", filterCategory: "Filter by category",
            prices: "Prices", movements: "History", confirmDelete: "Delete the product \"{name}\"?",
        },
        prices: {
            title: "Prices in other currencies", convert: "Convert", currency: "Currency", rate: "Rate",
            base: "Base price", date: "Rates of", source: "Official exchange rates of the European Central Bank (Frankfurter API).",
        },
        movements: {
            title: "Stock history", date: "Date", type: "Type", change: "Change", stockAfter: "Stock after", order: "Order",
        },
        orders: {
            title: "Orders", new: "New order", edit: "Edit order", customer: "Customer", taxId: "Tax ID (OIB)",
            items: "Items", total: "Total", status: "Status", date: "Date", searchCustomer: "Search customer",
            product: "Product", quantity: "Quantity", subtotal: "Subtotal", addItem: "+ Add product",
            create: "Create order", checkVat: "Check in VIES", noItems: "Add at least one product",
            vatConfirmed: "Customer confirmed in VIES", created: "Order #{id} created",
            confirmDelete: "Delete order #{id}? Its stock will be returned if it is still open.",
            cancelNote: "Cancelling an order returns its products to stock.",
            invoiceDownloaded: "Invoice {file} downloaded",
        },
        suppliers: { title: "Suppliers", new: "New supplier", edit: "Edit supplier", contact: "Contact person" },
        carriers: {
            title: "Carriers", new: "New carrier", edit: "Edit carrier",
            price: "Price per shipment", days: "Delivery days",
        },
        vat: {
            title: "EU VAT number check", singleTitle: "Check a VAT number",
            singleHelp: "Asks the European Commission VIES service (SOAP) whether a VAT number exists.",
            open: "Check a number", batchTitle: "Check several numbers",
            batchHelp: "One VAT number per line (country code + number). They are checked in parallel with a thread pool.",
            runParallel: "Check in parallel", runSequential: "Check one by one", compare: "Compare both",
            running: "Checking…", country: "Country", number: "VAT number", check: "Check",
            valid: "Valid", invalid: "Not valid", checkedOn: "Checked on", useData: "Use this company",
            times: "Execution time", threads: "threads", address: "Address",
            speedup: "The parallel version was {factor}× faster.",
            mode: { parallel: "Parallel", sequential: "Sequential" },
        },
        users: {
            title: "Users", new: "New user", edit: "Edit user", role: "Role", active: "Active",
            passwordNote: "Leave the password empty to keep the current one.",
            confirmDelete: "Delete the user \"{name}\"?",
        },
        settings: {
            title: "Settings", appSettings: "Company settings (INI file)", companyName: "Company name",
            currency: "Currency (ISO code)", threshold: "Low stock threshold",
            backupTitle: "Backup", backupHelp: "Starts a separate process that packs the suppliers, carriers and settings files into a .tar.gz.",
            backupRun: "Create backup", backupDone: "Backup created", backupFailed: "Backup failed",
        },
        security: {
            title: "Security", verifyTitle: "Verify an invoice signature",
            verifyHelp: "Checks with the server public key that an invoice was issued by NexSale and has not been modified.",
            verifyOpen: "Verify a file", file: "File", signature: "Signature (X-Signature)", verify: "Verify signature",
            prefilled: "Invoice received from the download", noFile: "Choose a file",
            validSignature: "Valid signature: the document is authentic and unchanged.",
            invalidSignature: "Invalid signature: the document was modified or not issued by NexSale.",
            inboxTitle: "Secure inbox", inboxHelp: "Your browser encrypts the message with the server RSA public key. Only the server can decrypt it.",
            inboxOpen: "Open the secure inbox", message: "Message", encrypt: "Encrypt", decrypt: "Send to the server and decrypt",
            ciphertext: "Encrypted message (Base64)", decrypted: "The server decrypted",
            encryptFirst: "Encrypt a message first", tooLong: "The message is too long for RSA (max. 190 bytes)",
            noWebCrypto: "This browser cannot encrypt here (Web Crypto needs https or localhost)",
            publicKey: "Server public key (RSA-2048)",
        },
    },

    hr: {
        common: {
            language: "Jezik", logout: "Odjava", apply: "Primijeni", asc: "Uzlazno", desc: "Silazno",
            save: "Spremi", cancel: "Odustani", close: "Zatvori", edit: "Uredi", delete: "Obriši", yes: "Da", no: "Ne",
            confirm: "Potvrda", code: "Šifra", name: "Naziv", phone: "Telefon", empty: "Nema podataka",
            loading: "Učitavanje…", error: "Greška", saved: "Spremljeno", deleted: "Obrisano",
            confirmDeleteItem: "Obrisati \"{name}\"?",
        },
        login: {
            title: "Prijava", subtitle: "NexSale B2B portal za prodaju i skladište", username: "Korisničko ime",
            password: "Lozinka", submit: "Prijavi se", failed: "Pogrešno korisničko ime ili lozinka",
            expired: "Sesija je istekla. Prijavite se ponovno.",
            demo: "Demo korisnici: admin / user_com / user_ware (lozinka = korisničko ime)",
        },
        nav: {
            products: "Proizvodi", orders: "Narudžbe", suppliers: "Dobavljači", carriers: "Prijevoznici",
            vat: "Provjera PDV-a", users: "Korisnici", settings: "Postavke", security: "Sigurnost",
        },
        roles: { admin: "Administrator", commercial: "Prodaja", warehouse: "Skladište" },
        status: { pending: "Na čekanju", shipped: "Poslano", completed: "Završeno", cancelled: "Otkazano" },
        stock: { IN_STOCK: "Na zalihi", LOW_STOCK: "Niska zaliha", OUT_OF_STOCK: "Nema na zalihi" },
        movement: {
            ORDER_CREATED: "Narudžba", ORDER_CANCELLED: "Otkazana narudžba",
            ORDER_DELETED: "Obrisana narudžba", MANUAL_ADJUSTMENT: "Ručna korekcija",
        },
        products: {
            title: "Katalog proizvoda", new: "Novi proizvod", edit: "Uredi proizvod", name: "Naziv",
            category: "Kategorija", price: "Cijena", stock: "Zaliha", inventoryValue: "Vrijednost zalihe",
            status: "Stanje", description: "Opis", image: "Slika", filterCategory: "Filtriraj po kategoriji",
            prices: "Cijene", movements: "Povijest", confirmDelete: "Obrisati proizvod \"{name}\"?",
        },
        prices: {
            title: "Cijene u drugim valutama", convert: "Preračunaj", currency: "Valuta", rate: "Tečaj",
            base: "Osnovna cijena", date: "Tečaj na dan", source: "Službeni tečajevi Europske središnje banke (Frankfurter API).",
        },
        movements: {
            title: "Povijest zalihe", date: "Datum", type: "Vrsta", change: "Promjena", stockAfter: "Zaliha nakon", order: "Narudžba",
        },
        orders: {
            title: "Narudžbe", new: "Nova narudžba", edit: "Uredi narudžbu", customer: "Kupac", taxId: "OIB",
            items: "Stavke", total: "Ukupno", status: "Status", date: "Datum", searchCustomer: "Traži kupca",
            product: "Proizvod", quantity: "Količina", subtotal: "Međuzbroj", addItem: "+ Dodaj proizvod",
            create: "Kreiraj narudžbu", checkVat: "Provjeri u VIES-u", noItems: "Dodajte barem jedan proizvod",
            vatConfirmed: "Kupac potvrđen u VIES-u", created: "Narudžba #{id} je kreirana",
            confirmDelete: "Obrisati narudžbu #{id}? Ako je još otvorena, zaliha će se vratiti.",
            cancelNote: "Otkazivanjem narudžbe proizvodi se vraćaju na zalihu.",
            invoiceDownloaded: "Račun {file} je preuzet",
        },
        suppliers: { title: "Dobavljači", new: "Novi dobavljač", edit: "Uredi dobavljača", contact: "Kontakt osoba" },
        carriers: {
            title: "Prijevoznici", new: "Novi prijevoznik", edit: "Uredi prijevoznika",
            price: "Cijena po pošiljci", days: "Dani dostave",
        },
        vat: {
            title: "Provjera EU PDV broja", singleTitle: "Provjeri PDV broj",
            singleHelp: "Pita servis VIES Europske komisije (SOAP) postoji li PDV broj.",
            open: "Provjeri broj", batchTitle: "Provjeri više brojeva",
            batchHelp: "Jedan PDV broj po retku (oznaka države + broj). Provjeravaju se paralelno pomoću skupa dretvi (thread pool).",
            runParallel: "Provjeri paralelno", runSequential: "Provjeri jedan po jedan", compare: "Usporedi oba",
            running: "Provjera…", country: "Država", number: "PDV broj", check: "Provjeri",
            valid: "Valjan", invalid: "Nije valjan", checkedOn: "Provjereno", useData: "Koristi ovu tvrtku",
            times: "Vrijeme izvođenja", threads: "dretve", address: "Adresa",
            speedup: "Paralelna verzija bila je {factor}× brža.",
            mode: { parallel: "Paralelno", sequential: "Slijedno" },
        },
        users: {
            title: "Korisnici", new: "Novi korisnik", edit: "Uredi korisnika", role: "Uloga", active: "Aktivan",
            passwordNote: "Ostavite lozinku praznom da zadržite trenutnu.",
            confirmDelete: "Obrisati korisnika \"{name}\"?",
        },
        settings: {
            title: "Postavke", appSettings: "Postavke tvrtke (INI datoteka)", companyName: "Naziv tvrtke",
            currency: "Valuta (ISO oznaka)", threshold: "Prag niske zalihe",
            backupTitle: "Sigurnosna kopija", backupHelp: "Pokreće zaseban proces koji pakira datoteke dobavljača, prijevoznika i postavki u .tar.gz.",
            backupRun: "Napravi kopiju", backupDone: "Kopija je napravljena", backupFailed: "Kopija nije uspjela",
        },
        security: {
            title: "Sigurnost", verifyTitle: "Provjeri potpis računa",
            verifyHelp: "Javnim ključem poslužitelja provjerava je li račun izdao NexSale i je li nepromijenjen.",
            verifyOpen: "Provjeri datoteku", file: "Datoteka", signature: "Potpis (X-Signature)", verify: "Provjeri potpis",
            prefilled: "Račun primljen iz preuzimanja", noFile: "Odaberite datoteku",
            validSignature: "Potpis je valjan: dokument je izvoran i nepromijenjen.",
            invalidSignature: "Potpis nije valjan: dokument je promijenjen ili ga nije izdao NexSale.",
            inboxTitle: "Sigurni pretinac", inboxHelp: "Preglednik šifrira poruku javnim RSA ključem poslužitelja. Samo je poslužitelj može dešifrirati.",
            inboxOpen: "Otvori sigurni pretinac", message: "Poruka", encrypt: "Šifriraj", decrypt: "Pošalji poslužitelju i dešifriraj",
            ciphertext: "Šifrirana poruka (Base64)", decrypted: "Poslužitelj je dešifrirao",
            encryptFirst: "Prvo šifrirajte poruku", tooLong: "Poruka je preduga za RSA (najviše 190 bajtova)",
            noWebCrypto: "Ovaj preglednik ovdje ne može šifrirati (Web Crypto traži https ili localhost)",
            publicKey: "Javni ključ poslužitelja (RSA-2048)",
        },
    },

    es: {
        common: {
            language: "Idioma", logout: "Cerrar sesión", apply: "Aplicar", asc: "Ascendente", desc: "Descendente",
            save: "Guardar", cancel: "Cancelar", close: "Cerrar", edit: "Editar", delete: "Borrar", yes: "Sí", no: "No",
            confirm: "Confirmar", code: "Código", name: "Nombre", phone: "Teléfono", empty: "Sin datos",
            loading: "Cargando…", error: "Error", saved: "Guardado", deleted: "Borrado",
            confirmDeleteItem: "¿Borrar \"{name}\"?",
        },
        login: {
            title: "Iniciar sesión", subtitle: "Portal de ventas e inventario NexSale B2B", username: "Usuario",
            password: "Contraseña", submit: "Entrar", failed: "Usuario o contraseña incorrectos",
            expired: "La sesión ha caducado. Vuelve a iniciar sesión.",
            demo: "Usuarios de prueba: admin / user_com / user_ware (contraseña = usuario)",
        },
        nav: {
            products: "Productos", orders: "Pedidos", suppliers: "Proveedores", carriers: "Transportistas",
            vat: "Comprobar IVA", users: "Usuarios", settings: "Ajustes", security: "Seguridad",
        },
        roles: { admin: "Administrador", commercial: "Comercial", warehouse: "Almacén" },
        status: { pending: "Pendiente", shipped: "Enviado", completed: "Completado", cancelled: "Cancelado" },
        stock: { IN_STOCK: "En stock", LOW_STOCK: "Stock bajo", OUT_OF_STOCK: "Agotado" },
        movement: {
            ORDER_CREATED: "Pedido", ORDER_CANCELLED: "Pedido cancelado",
            ORDER_DELETED: "Pedido borrado", MANUAL_ADJUSTMENT: "Ajuste manual",
        },
        products: {
            title: "Catálogo de productos", new: "Nuevo producto", edit: "Editar producto", name: "Nombre",
            category: "Categoría", price: "Precio", stock: "Stock", inventoryValue: "Valor en inventario",
            status: "Estado", description: "Descripción", image: "Imagen", filterCategory: "Filtrar por categoría",
            prices: "Precios", movements: "Historial", confirmDelete: "¿Borrar el producto \"{name}\"?",
        },
        prices: {
            title: "Precios en otras monedas", convert: "Convertir", currency: "Moneda", rate: "Tipo de cambio",
            base: "Precio base", date: "Tipos del", source: "Tipos de cambio oficiales del Banco Central Europeo (API Frankfurter).",
        },
        movements: {
            title: "Historial de stock", date: "Fecha", type: "Tipo", change: "Cambio", stockAfter: "Stock después", order: "Pedido",
        },
        orders: {
            title: "Pedidos", new: "Nuevo pedido", edit: "Editar pedido", customer: "Cliente", taxId: "NIF (OIB)",
            items: "Líneas", total: "Total", status: "Estado", date: "Fecha", searchCustomer: "Buscar cliente",
            product: "Producto", quantity: "Cantidad", subtotal: "Subtotal", addItem: "+ Añadir producto",
            create: "Crear pedido", checkVat: "Comprobar en VIES", noItems: "Añade al menos un producto",
            vatConfirmed: "Cliente confirmado en VIES", created: "Pedido #{id} creado",
            confirmDelete: "¿Borrar el pedido #{id}? Si sigue abierto, se devolverá su stock.",
            cancelNote: "Al cancelar un pedido, sus productos vuelven al stock.",
            invoiceDownloaded: "Factura {file} descargada",
        },
        suppliers: { title: "Proveedores", new: "Nuevo proveedor", edit: "Editar proveedor", contact: "Persona de contacto" },
        carriers: {
            title: "Transportistas", new: "Nuevo transportista", edit: "Editar transportista",
            price: "Precio por envío", days: "Días de entrega",
        },
        vat: {
            title: "Comprobación de NIF-IVA europeo", singleTitle: "Comprobar un NIF-IVA",
            singleHelp: "Pregunta al servicio VIES de la Comisión Europea (SOAP) si un número de IVA existe.",
            open: "Comprobar un número", batchTitle: "Comprobar varios números",
            batchHelp: "Un NIF-IVA por línea (código de país + número). Se comprueban en paralelo con un thread pool.",
            runParallel: "Comprobar en paralelo", runSequential: "Comprobar uno a uno", compare: "Comparar ambos",
            running: "Comprobando…", country: "País", number: "NIF-IVA", check: "Comprobar",
            valid: "Válido", invalid: "No válido", checkedOn: "Comprobado el", useData: "Usar esta empresa",
            times: "Tiempo de ejecución", threads: "hilos", address: "Dirección",
            speedup: "La versión en paralelo fue {factor}× más rápida.",
            mode: { parallel: "Paralelo", sequential: "Secuencial" },
        },
        users: {
            title: "Usuarios", new: "Nuevo usuario", edit: "Editar usuario", role: "Rol", active: "Activo",
            passwordNote: "Deja la contraseña vacía para mantener la actual.",
            confirmDelete: "¿Borrar el usuario \"{name}\"?",
        },
        settings: {
            title: "Ajustes", appSettings: "Ajustes de la empresa (archivo INI)", companyName: "Nombre de la empresa",
            currency: "Moneda (código ISO)", threshold: "Umbral de stock bajo",
            backupTitle: "Copia de seguridad", backupHelp: "Lanza un proceso aparte que empaqueta los archivos de proveedores, transportistas y ajustes en un .tar.gz.",
            backupRun: "Crear copia", backupDone: "Copia creada", backupFailed: "La copia ha fallado",
        },
        security: {
            title: "Seguridad", verifyTitle: "Verificar la firma de una factura",
            verifyHelp: "Comprueba con la clave pública del servidor que una factura la emitió NexSale y no se ha modificado.",
            verifyOpen: "Verificar un archivo", file: "Archivo", signature: "Firma (X-Signature)", verify: "Verificar firma",
            prefilled: "Factura recibida de la descarga", noFile: "Elige un archivo",
            validSignature: "Firma válida: el documento es auténtico y no ha cambiado.",
            invalidSignature: "Firma no válida: el documento se ha modificado o no lo emitió NexSale.",
            inboxTitle: "Buzón seguro", inboxHelp: "Tu navegador cifra el mensaje con la clave pública RSA del servidor. Solo el servidor puede descifrarlo.",
            inboxOpen: "Abrir el buzón seguro", message: "Mensaje", encrypt: "Cifrar", decrypt: "Enviar al servidor y descifrar",
            ciphertext: "Mensaje cifrado (Base64)", decrypted: "El servidor ha descifrado",
            encryptFirst: "Primero cifra un mensaje", tooLong: "El mensaje es demasiado largo para RSA (máx. 190 bytes)",
            noWebCrypto: "Este navegador no puede cifrar aquí (Web Crypto necesita https o localhost)",
            publicKey: "Clave pública del servidor (RSA-2048)",
        },
    },
};

let currentLanguage = readStoredLanguage();
const listeners = [];

function readStoredLanguage() {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        if (stored && translations[stored]) return stored;
    } catch {
        // Storage not available: use the default language
    }
    return DEFAULT_LANGUAGE;
}

/** Finds "a.b.c" inside a nested object. */
function lookup(dictionary, key) {
    return key.split(".").reduce((node, part) => (node && typeof node === "object" ? node[part] : undefined), dictionary);
}

/** Translates a key. Falls back to English, and then to the key itself, so a missing text is visible. */
export function t(key, params = {}) {
    const text = lookup(translations[currentLanguage], key) ?? lookup(translations[DEFAULT_LANGUAGE], key) ?? key;
    return String(text).replace(/\{(\w+)\}/g, (match, name) => (name in params ? params[name] : match));
}

export function getLanguage() {
    return currentLanguage;
}

/** Translates every element marked with data-i18n / data-i18n-placeholder. */
export function applyTranslations(root = document) {
    document.documentElement.lang = currentLanguage;
    for (const element of root.querySelectorAll("[data-i18n]")) {
        element.textContent = t(element.dataset.i18n);
    }
    for (const element of root.querySelectorAll("[data-i18n-placeholder]")) {
        element.placeholder = t(element.dataset.i18nPlaceholder);
    }
}

export function setLanguage(language) {
    if (!translations[language] || language === currentLanguage) return;
    currentLanguage = language;
    try {
        localStorage.setItem(STORAGE_KEY, language);
    } catch {
        // Not saved: the choice only lasts until the page is closed
    }
    applyTranslations();
    for (const listener of listeners) listener(language);
}

/** Registers a function to run after every language change (to redraw dynamic content). */
export function onLanguageChange(listener) {
    listeners.push(listener);
}

/** Keys that exist in English but not in another language (used to check the translations). */
export function missingTranslations() {
    const missing = [];
    const walk = (node, prefix) => {
        for (const [key, value] of Object.entries(node)) {
            const path = prefix ? `${prefix}.${key}` : key;
            if (typeof value === "object") walk(value, path);
            else for (const language of Object.keys(translations)) {
                if (lookup(translations[language], path) === undefined) missing.push(`${language}:${path}`);
            }
        }
    };
    walk(translations[DEFAULT_LANGUAGE], "");
    return missing;
}
