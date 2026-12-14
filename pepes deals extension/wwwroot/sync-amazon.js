const api = globalThis.browser ?? globalThis.chrome;

const deviceType = "A2UMVHOX7UP4V7";
const keyId = "d5dc8b8b-86c8-4fc4-ae93-18c0def5314d";
const urlRegistro = "https://api.amazon.com/auth/register";
const urlRefrescar = "https://api.amazon.com/auth/token";
const urlLibreria = "https://gaming.amazon.com/api/distribution/entitlements";
const urlImportar = "https://pepe.deals/api/amazon/importar";

const dia = 24 * 60 * 60 * 1000;

const hex = (bytes) => Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
const base64Url = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const sha256 = async (texto) => new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(texto)));

async function leerJson(url, opciones) {
    const respuesta = await fetch(url, opciones);
    if (!respuesta.ok) throw new Error(`${respuesta.status} en ${url}: ${await respuesta.text()}`);
    return respuesta.json();
}

async function notificarFallo() {
    await api.notifications.create("amazonFallo", {
        type: "basic",
        iconUrl: api.runtime.getURL("iconos/icono128.png"),
        title: "pepe.deals",
        message: api.i18n.getMessage("String46").replace("{0}", "Amazon")
    });
}

async function conectar() {
    let { amazonSerial } = await api.storage.local.get("amazonSerial");
    amazonSerial ??= crypto.randomUUID().replaceAll("-", "").toUpperCase();

    const clientId = hex(new TextEncoder().encode(`${amazonSerial}#${deviceType}`));
    const verifier = base64Url(crypto.getRandomValues(new Uint8Array(32)));

    const parametros = new URLSearchParams({
        "openid.ns": "http://specs.openid.net/auth/2.0",
        "openid.claimed_id": "http://specs.openid.net/auth/2.0/identifier_select",
        "openid.identity": "http://specs.openid.net/auth/2.0/identifier_select",
        "openid.mode": "checkid_setup",
        "openid.oa2.scope": "device_auth_access",
        "openid.ns.oa2": "http://www.amazon.com/ap/ext/oauth/2",
        "openid.oa2.response_type": "code",
        "openid.oa2.code_challenge_method": "S256",
        "openid.oa2.code_challenge": base64Url(await sha256(verifier)),
        "openid.oa2.client_id": `device:${clientId}`,
        "openid.return_to": "https://www.amazon.com",
        "openid.pape.max_auth_age": "0",
        "openid.assoc_handle": "amzn_sonic_games_launcher",
        "pageId": "amzn_sonic_games_launcher",
        "marketPlaceId": "ATVPDKIKX0DER",
        "language": "en_US"
    });

    const pestaña = await api.tabs.create({ url: `https://www.amazon.com/ap/signin?${parametros}` });

    // Se guarda porque el service worker puede dormirse mientras el usuario inicia sesión
    await api.storage.local.set({ amazonSerial, amazonLogin: { pestaña: pestaña.id, verifier, clientId } });
}

// 2. Registrar el "dispositivo" con el código que devuelve el login
async function registrar(codigo, { verifier, clientId }) {
    const { amazonSerial } = await api.storage.local.get("amazonSerial");

    const datos = await leerJson(urlRegistro, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            auth_data: {
                authorization_code: codigo,
                client_domain: "DeviceLegacy",
                client_id: clientId,
                code_algorithm: "SHA-256",
                code_verifier: verifier,
                use_global_authentication: false
            },
            registration_data: {
                app_name: "AGSLauncher for Windows",
                app_version: "1.0.0",
                device_model: "Windows",
                device_serial: amazonSerial,
                device_type: deviceType,
                domain: "Device",
                os_version: "10.0.19044.0"
            },
            requested_extensions: ["customer_info", "device_info"],
            requested_token_type: ["bearer", "mac_dms"],
            user_context_map: {}
        })
    });

    await api.storage.local.set({ amazonRefreshToken: datos.response.success.tokens.bearer.refresh_token });
}

// 3. Leer la biblioteca y enviarla
async function importar(tokenUsuario) {
    const { amazonRefreshToken, amazonSerial } = await api.storage.local.get(["amazonRefreshToken", "amazonSerial"]);

    const { access_token } = await leerJson(urlRefrescar, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
            source_token: amazonRefreshToken,
            source_token_type: "refresh_token",
            requested_token_type: "access_token",
            app_name: "AGSLauncher for Windows",
            app_version: "1.0.0"
        })
    });

    const hardwareHash = hex(await sha256(amazonSerial)).toUpperCase();
    const juegos = new Map();
    let nextToken = null;

    do {
        const datos = await leerJson(urlLibreria, {
            method: "POST",
            credentials: "omit",
            headers: {
                "Content-Type": "application/json",
                "Content-Encoding": "amz-1.0",
                "X-Amz-Target": "com.amazon.animusdistributionservice.entitlement.AnimusEntitlementsService.GetEntitlements",
                "x-amzn-token": access_token
            },
            body: JSON.stringify({
                Operation: "GetEntitlements",
                clientId: "Sonic",
                syncPoint: null,
                nextToken,
                maxResults: 50,
                productIdFilter: null,
                keyId,
                hardwareHash
            })
        });

        for (const { product } of datos.entitlements ?? []) {
            if (product.productLine === "Twitch:FuelEntitlement") continue;
            juegos.set(product.id, { id: product.id, title: product.title });
        }

        nextToken = datos.nextToken;
    } while (nextToken);

    if (juegos.size > 0) {
        const envio = await fetch(urlImportar, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: tokenUsuario, juegos: [...juegos.values()] })
        });
        if (!envio.ok) throw new Error(`${envio.status} al enviar a pepe.deals`);
    }

    await api.storage.local.set({ amazonUltimaSync: new Date().toISOString(), amazonTotal: juegos.size });
    console.log(`[amazon] sincronizados ${juegos.size} juegos`);
}

async function sincronizarAmazon() {
    const datos = await api.storage.local.get(["preferenciasUsuario", "amazonRefreshToken", "amazonUltimaSync", "amazonUltimoIntento"]);
    const opciones = datos.preferenciasUsuario;
    if (!opciones?.sincronizarAmazonAuto || !opciones.tokenUsuarioId || !datos.amazonRefreshToken) return;

    const ahora = Date.now();
    if (datos.amazonUltimaSync && ahora - Date.parse(datos.amazonUltimaSync) < 7 * dia) return;
    if (datos.amazonUltimoIntento && ahora - Date.parse(datos.amazonUltimoIntento) < dia) return;

    await api.storage.local.set({ amazonUltimoIntento: new Date(ahora).toISOString() });

    try {
        await importar(opciones.tokenUsuarioId);
    } catch (error) {
        console.error("[amazon]", error);
        await notificarFallo();
    }
}

api.storage.onChanged.addListener(async (cambios) => {
    if (!cambios.amazonConectar?.newValue) return;

    const { amazonRefreshToken, preferenciasUsuario } = await api.storage.local.get(["amazonRefreshToken", "preferenciasUsuario"]);
    if (!amazonRefreshToken) return conectar();

    try {
        await importar(preferenciasUsuario.tokenUsuarioId);
    } catch (error) {
        console.error("[amazon]", error);
        // Si lo que falla es el token de Amazon, se pide login otra vez
        if (error.message.includes(urlRefrescar)) return conectar();
        await notificarFallo();
    }
});

api.tabs.onUpdated.addListener(async (id, cambio) => {
    if (cambio.url?.includes("amazon.")) console.log("[amazon] url", cambio.url.split("?")[0], cambio.url.includes("authorization_code"));

    if (!cambio.url?.startsWith("https://www.amazon.com/")) return;

    const codigo = new URL(cambio.url).searchParams.get("openid.oa2.authorization_code");
    if (!codigo) return;

    const { amazonLogin, preferenciasUsuario } = await api.storage.local.get(["amazonLogin", "preferenciasUsuario"]);
    if (amazonLogin?.pestaña !== id) return;

    await api.storage.local.remove("amazonLogin");
    await api.tabs.remove(id);

    try {
        await registrar(codigo, amazonLogin);
        await importar(preferenciasUsuario.tokenUsuarioId);
    } catch (error) {
        console.error("[amazon]", error);
        await notificarFallo();
    }
});

async function crearAlarma() {
    if (!await api.alarms.get("amazon")) {
        api.alarms.create("amazon", { delayInMinutes: 1, periodInMinutes: 360 });
    }
}

api.runtime.onInstalled.addListener(crearAlarma);
api.runtime.onStartup.addListener(crearAlarma);

api.alarms.onAlarm.addListener((alarma) => {
    if (alarma.name === "amazon") return sincronizarAmazon();
});

api.notifications.onClicked.addListener((id) => {
    if (id === "amazonFallo") api.runtime.openOptionsPage();
});