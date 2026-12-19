const ALARMA_NOTICIAS = "comprobarNoticias";
const api = globalThis.browser ?? globalThis.chrome;

async function leerPreferencias() {
    const { preferenciasUsuario } = await api.storage.local.get("preferenciasUsuario");
    return preferenciasUsuario ?? {};
}

async function configurarNoticias() {
    const { NoticiasNotificaciones } = await leerPreferencias();

    if (NoticiasNotificaciones !== true) {
        await api.alarms.clear(ALARMA_NOTICIAS);
        await api.storage.local.remove("ultimaNoticia");
        return;
    }

    if (!await api.alarms.get(ALARMA_NOTICIAS)) {
        api.alarms.create(ALARMA_NOTICIAS, { periodInMinutes: 15 });
        await comprobarNoticias(); // fija el punto de partida
    }
}

async function comprobarNoticias() {
    const { NoticiasNotificaciones, NoticiasIdioma } = await leerPreferencias();
    if (NoticiasNotificaciones !== true) return;

    const idioma = NoticiasIdioma === "es" ? "es" : "en";
    const respuesta = await fetch(`https://pepe.deals/api/extension/noticias?idioma=${idioma}`);
    if (!respuesta.ok) return;

    const entradas = await respuesta.json();
    const { ultimaNoticia } = await api.storage.local.get("ultimaNoticia");

    await api.storage.local.set({
        ultimaNoticia: Math.max(ultimaNoticia ?? 0, ...entradas.map(e => e.id))
    });

    if (ultimaNoticia === undefined) return; // primera vez: no soltar el historial

    for (const e of entradas.filter(e => e.id > ultimaNoticia)) {
        await api.notifications.create(`noticia-${e.id}`, {
            type: "basic",
            iconUrl: api.runtime.getURL("iconos/icono128.png"),
            title: "pepe.deals",
            message: e.titulo
        });
    }
}

api.storage.onChanged.addListener((cambios, area) => {
    if (area === "local" && cambios.preferenciasUsuario) configurarNoticias();
});

api.alarms.onAlarm.addListener(alarma => {
    if (alarma.name === ALARMA_NOTICIAS) comprobarNoticias();
});

configurarNoticias(); // por si la alarma se perdió al reiniciar el navegador