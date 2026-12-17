async function comprobarNovedades() {
    const respuesta = await fetch("https://pepe.deals/api/extension/novedades");
    if (!respuesta.ok) return;

    const entradas = await respuesta.json();
    if (entradas.length === 0) return;

    const { ultimaNovedad } = await api.storage.local.get("ultimaNovedad");
    await api.storage.local.set({ ultimaNovedad: Math.max(...entradas.map(e => e.id)) });

    if (ultimaNovedad === undefined) return; // primera vez: no soltar todo el historial

    for (const e of entradas.filter(e => e.id > ultimaNovedad)) {
        await api.notifications.create(`novedad-${e.id}`, {
            type: "basic",
            iconUrl: api.runtime.getURL("iconos/icono128.png"),
            title: "pepe.deals",
            message: e.titulo
        });
    }
}