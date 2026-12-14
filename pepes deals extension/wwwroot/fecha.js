const api = globalThis.browser ?? globalThis.chrome;

export function haceTiempo(fecha) {
    const idioma = api.i18n.getUILanguage();
    const segundos = (Date.parse(fecha) - Date.now()) / 1000;
    const unidades = [["year", 31536000], ["month", 2592000], ["day", 86400], ["hour", 3600], ["minute", 60]];

    for (const [unidad, valor] of unidades) {
        if (Math.abs(segundos) >= valor) {
            return new Intl.RelativeTimeFormat(idioma).format(Math.trunc(segundos / valor), unidad);
        }
    }

    return new Intl.RelativeTimeFormat(idioma, { numeric: "auto" }).format(0, "second"); // "ahora"
}