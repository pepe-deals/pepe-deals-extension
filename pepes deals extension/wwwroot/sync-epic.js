const api = globalThis.browser ?? globalThis.chrome;

const clientId = "34a02cf8f4414e29b15921876da36f9a";
const clientSecret = "daafbccc737745039dffe53d94fc76cf"; // Credenciales públicas del launcher de Epic
const urlCodigo = `https://www.epicgames.com/id/api/redirect?clientId=${clientId}&responseType=code`;
const urlToken = "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/token";
const urlLibreria = "https://library-service.live.use1a.on.epicgames.com/library/api/public/items?includeMetadata=true";
const urlImportar = "https://pepe.deals/api/epic/importar";

const dia = 24 * 60 * 60 * 1000;

async function leerJson(url, opciones) {
    const respuesta = await fetch(url, opciones);
    if (!respuesta.ok) throw new Error(`${respuesta.status} en ${url}`);
    return respuesta.json();
}

async function importar(tokenUsuario) {
    const { authorizationCode } = await leerJson(urlCodigo, { credentials: "include", cache: "no-store" });
    if (!authorizationCode) throw new Error("Sin sesión en Epic");

    const { access_token } = await leerJson(urlToken, {
        method: "POST",
        headers: { Authorization: "Basic " + btoa(`${clientId}:${clientSecret}`) },
        body: new URLSearchParams({ grant_type: "authorization_code", code: authorizationCode, token_type: "eg1" })
    });

    const juegos = [];
    let cursor = null;

    do {
        const url = cursor ? `${urlLibreria}&cursor=${encodeURIComponent(cursor)}` : urlLibreria;
        const datos = await leerJson(url, { headers: { Authorization: `Bearer ${access_token}` } });

        for (const { appName, namespace, catalogItemId } of datos.records) {
            juegos.push({ appName, namespace, catalogItemId });
        }

        cursor = datos.responseMetadata?.nextCursor;
    } while (cursor);

    if (juegos.length > 0) {
        const envio = await fetch(urlImportar, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: tokenUsuario, juegos })
        });
        if (!envio.ok) throw new Error(`${envio.status} al enviar a pepe.deals`);
    }

    return juegos.length;
}

async function sincronizarEpic() {
    const datos = await api.storage.local.get(["preferenciasUsuario", "epicUltimaSync", "epicUltimoIntento"]);
    const opciones = datos.preferenciasUsuario;
    if (!opciones?.sincronizarEpicAuto || !opciones.tokenUsuarioId) return;

    const ahora = Date.now();
    if (datos.epicUltimaSync && ahora - Date.parse(datos.epicUltimaSync) < 7 * dia) return;
    if (datos.epicUltimoIntento && ahora - Date.parse(datos.epicUltimoIntento) < dia) return;

    await api.storage.local.set({ epicUltimoIntento: new Date(ahora).toISOString() });

    try {
        const total = await importar(opciones.tokenUsuarioId);
        await api.storage.local.set({ epicUltimaSync: new Date().toISOString() });
        console.log(`[epic] sincronizados ${total} juegos`);
    } catch (error) {
        console.error("[epic]", error);
        await api.notifications.create("epicFallo", {
            type: "basic",
            iconUrl: api.runtime.getURL("iconos/icono128.png"),
            title: "pepe.deals",
            message: "fallo"
            // message: api.i18n.getMessage("String45")
        });
    }
}

async function crearAlarma() {
    // Si ya existe no la recreo, para no reiniciar el contador
    if (!await api.alarms.get("epic")) {
        api.alarms.create("epic", { delayInMinutes: 1, periodInMinutes: 360 });
    }
}

api.runtime.onInstalled.addListener(crearAlarma);
api.runtime.onStartup.addListener(crearAlarma);

api.alarms.onAlarm.addListener((alarma) => {
    if (alarma.name === "epic") return sincronizarEpic();
});

api.notifications.onClicked.addListener((id) => {
    if (id === "epicFallo") api.runtime.openOptionsPage();
});