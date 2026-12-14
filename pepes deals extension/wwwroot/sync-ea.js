const api = globalThis.browser ?? globalThis.chrome;

const urlToken = "https://accounts.ea.com/connect/auth?client_id=ORIGIN_JS_SDK&response_type=token&redirect_uri=nucleus:rest&prompt=none";
const urlGraphql = "https://service-aggregation-layer.juno.ea.com/graphql";
const urlImportar = "https://pepe.deals/api/ea/importar";

const dia = 24 * 60 * 60 * 1000;

async function notificarFallo() {
    await api.notifications.create("eaFallo", {
        type: "basic",
        iconUrl: api.runtime.getURL("iconos/icono128.png"),
        title: "pepe.deals",
        message: api.i18n.getMessage("String46").replace("{0}", "EA")
    });
}

async function sacarToken() {
    // Usa la sesión que el usuario ya tiene abierta en ea.com
    const respuesta = await fetch(urlToken, { credentials: "include", cache: "no-store" });
    const datos = await respuesta.json().catch(() => ({}));
    if (!datos.access_token) throw new Error("Sin sesión en EA");
    return datos.access_token;
}

async function leerBiblioteca(token) {
    const juegos = new Map();
    let next = null;

    for (let pagina = 0; pagina < 50; pagina++) {
        const paging = next ? `{ limit: 100, next: "${next}" }` : "{ limit: 100 }";
        const query = `{ me { ownedGameProducts(paging: ${paging}) { next items { originOfferId product { name baseItem { gameType } } } } } }`;

        const respuesta = await fetch(urlGraphql, {
            method: "POST",
            headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
            body: JSON.stringify({ query })
        });
        const datos = await respuesta.json().catch(() => null);
        const resultado = datos?.data?.me?.ownedGameProducts;
        if (!respuesta.ok || !resultado) throw new Error(`${respuesta.status} en graphql: ${JSON.stringify(datos?.errors ?? datos)}`);

        for (const { originOfferId, product } of resultado.items) {
            // Solo juegos base: se descartan DLCs y ofertas sin producto en el catálogo
            if (!originOfferId || product?.baseItem?.gameType !== "BASE_GAME") continue;
            juegos.set(originOfferId, product.name);
        }

        if (!resultado.next || resultado.next === next) break;
        next = resultado.next;
    }

    return [...juegos].map(([id, title]) => ({ id, title }));
}

async function importar(tokenUsuario) {
    const juegos = await leerBiblioteca(await sacarToken());

    if (juegos.length > 0) {
        const envio = await fetch(urlImportar, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: tokenUsuario, juegos })
        });
        if (!envio.ok) throw new Error(`${envio.status} al enviar a pepe.deals`);
    }

    await api.storage.local.set({ eaUltimaSync: new Date().toISOString(), eaTotal: juegos.length });
    console.log(`[ea] sincronizados ${juegos.length} juegos`);
}

async function sincronizarEA() {
    const datos = await api.storage.local.get(["preferenciasUsuario", "eaUltimaSync", "eaUltimoIntento"]);
    const opciones = datos.preferenciasUsuario;
    if (!opciones?.sincronizarEAAuto || !opciones.tokenUsuarioId) return;

    const ahora = Date.now();
    if (datos.eaUltimaSync && ahora - Date.parse(datos.eaUltimaSync) < 7 * dia) return;
    if (datos.eaUltimoIntento && ahora - Date.parse(datos.eaUltimoIntento) < dia) return;

    await api.storage.local.set({ eaUltimoIntento: new Date(ahora).toISOString() });

    try {
        await importar(opciones.tokenUsuarioId);
    } catch (error) {
        console.error("[ea]", error);
        await notificarFallo();
    }
}

// La página de opciones pide sincronizar a mano cambiando "eaConectar"
api.storage.onChanged.addListener(async (cambios) => {
    if (!cambios.eaConectar?.newValue) return;

    const { preferenciasUsuario } = await api.storage.local.get("preferenciasUsuario");

    try {
        await importar(preferenciasUsuario.tokenUsuarioId);
    } catch (error) {
        console.error("[ea]", error);
    }
});

async function crearAlarma() {
    if (!await api.alarms.get("ea")) {
        api.alarms.create("ea", { delayInMinutes: 1, periodInMinutes: 360 });
    }
}

api.runtime.onInstalled.addListener(crearAlarma);
api.runtime.onStartup.addListener(crearAlarma);

api.alarms.onAlarm.addListener((alarma) => {
    if (alarma.name === "ea") return sincronizarEA();
});

api.notifications.onClicked.addListener((id) => {
    if (id === "eaFallo") api.runtime.openOptionsPage();
});