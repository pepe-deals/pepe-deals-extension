const api = globalThis.browser ?? globalThis.chrome;

const urlJuegos = "https://account.battle.net/api/games-and-subs";
const urlLogin = "https://account.battle.net/overview"; // redirige al login si no hay sesión
const urlImportar = "https://pepe.deals/api/battlenet/importar";

const dia = 24 * 60 * 60 * 1000;

class SinSesion extends Error { }

async function notificarFallo() {
    await api.notifications.create("blizzardFallo", {
        type: "basic",
        iconUrl: api.runtime.getURL("iconos/icono128.png"),
        title: "pepe.deals",
        message: api.i18n.getMessage("String46").replace("{0}", "Battle.net")
    });
}

// Abre la pestaña de login de Battle.net para que el usuario inicie sesión
async function conectar() {
    const pestaña = await api.tabs.create({ url: urlLogin });

    // Se guarda porque el service worker puede dormirse mientras el usuario inicia sesión
    await api.storage.local.set({ blizzardLogin: { pestaña: pestaña.id } });
}

async function leerBiblioteca() {
    // Usa la sesión que el usuario ya tiene abierta en battle.net
    const respuesta = await fetch(urlJuegos, { credentials: "include", cache: "no-store" });
    const datos = await respuesta.json().catch(() => null);

    // 401/403, o redirección al login (devuelve HTML y el json() falla)
    if (respuesta.status === 401 || respuesta.status === 403 || datos === null) throw new SinSesion();

    if (!respuesta.ok || !Array.isArray(datos?.gameAccounts)) throw new Error(`${respuesta.status} en games-and-subs`);

    const juegos = new Map();

    for (const juego of datos.gameAccounts) {
        // Se descartan "Trial" y el reino de pruebas (PTR). Los que vienen sin estado (null) se incluyen: son juegos comprados que aún no tienen cuenta de juego creada
        const estado = juego.gameAccountStatus;
        if ((estado !== "Good" && estado !== null) || juego.gameAccountRegion === "PTR") continue;
        if (!juego.titleId || !juego.localizedGameName) continue;

        juegos.set(juego.titleId, juego.localizedGameName.replace(/[®™]/g, "").trim());
    }

    return [...juegos].map(([id, title]) => ({ id, title }));
}

async function importar(tokenUsuario) {
    const juegos = await leerBiblioteca();

    if (juegos.length > 0) {
        const envio = await fetch(urlImportar, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ token: tokenUsuario, juegos })
        });
        if (!envio.ok) throw new Error(`${envio.status} al enviar a pepe.deals`);
    }

    await api.storage.local.set({ blizzardUltimaSync: new Date().toISOString(), blizzardTotal: juegos.length });
    console.log(`[blizzard] sincronizados ${juegos.length} juegos`);
}

async function sincronizarBlizzard() {
    const datos = await api.storage.local.get(["preferenciasUsuario", "blizzardUltimaSync", "blizzardUltimoIntento"]);
    const opciones = datos.preferenciasUsuario;
    if (!opciones?.sincronizarBlizzardAuto || !opciones.tokenUsuarioId) return;

    const ahora = Date.now();
    if (datos.blizzardUltimaSync && ahora - Date.parse(datos.blizzardUltimaSync) < 7 * dia) return;
    if (datos.blizzardUltimoIntento && ahora - Date.parse(datos.blizzardUltimoIntento) < dia) return;

    await api.storage.local.set({ blizzardUltimoIntento: new Date(ahora).toISOString() });

    try {
        await importar(opciones.tokenUsuarioId);
    } catch (error) {
        console.error("[blizzard]", error);
        await notificarFallo();
    }
}

// La página de opciones pide sincronizar a mano cambiando "blizzardConectar"
api.storage.onChanged.addListener(async (cambios) => {
    if (!cambios.blizzardConectar?.newValue) return;

    const { preferenciasUsuario } = await api.storage.local.get("preferenciasUsuario");

    try {
        await importar(preferenciasUsuario.tokenUsuarioId);
    } catch (error) {
        console.error("[blizzard]", error);
        // Sin sesión en Battle.net: se abre la pestaña para iniciarla
        if (error instanceof SinSesion) return conectar();
    }
});

// Detecta cuándo termina el login: la pestaña vuelve a account.battle.net fuera de /login
api.tabs.onUpdated.addListener(async (id, cambio) => {
    if (!cambio.url?.startsWith("https://account.battle.net/") || cambio.url.includes("/login")) return;

    const { blizzardLogin, preferenciasUsuario } = await api.storage.local.get(["blizzardLogin", "preferenciasUsuario"]);
    if (blizzardLogin?.pestaña !== id) return;

    try {
        await importar(preferenciasUsuario.tokenUsuarioId);
    } catch (error) {
        if (error instanceof SinSesion) return; // el login aún no ha terminado
        console.error("[blizzard]", error);
        await notificarFallo();
    }

    await api.storage.local.remove("blizzardLogin");
    await api.tabs.remove(id);
});

async function crearAlarma() {
    if (!await api.alarms.get("blizzard")) {
        api.alarms.create("blizzard", { delayInMinutes: 1, periodInMinutes: 360 });
    }
}

api.runtime.onInstalled.addListener(crearAlarma);
api.runtime.onStartup.addListener(crearAlarma);

api.alarms.onAlarm.addListener((alarma) => {
    if (alarma.name === "blizzard") return sincronizarBlizzard();
});

api.notifications.onClicked.addListener((id) => {
    if (id === "blizzardFallo") api.runtime.openOptionsPage();
});