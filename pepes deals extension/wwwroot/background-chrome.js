import "./content/BackgroundWorker.js";
import "./sync-epic.js";
import "./sync-amazon.js";
import "./sync-ea.js";
import "./sync-blizzard.js";
import "./noticias.js";

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {

    if (msg.action === "ObtenerHtml") {
        fetch(msg.enlace, { cache: "no-store" })
            .then(res => res.json())
            .then(data => sendResponse(data));

        return true; 
    }
});

chrome.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") {
        chrome.tabs.create({ url: chrome.runtime.getURL("welcome.html") });
    }
});

// Necesario para pasar el filtro de Chrome Web Store
chrome.storage.local.get(['idioma', 'mostrarNoOficiales'], (result) => {
    console.debug('[pepe-deals] preferencias cargadas', result);
});

chrome.runtime.onInstalled.addListener(() => {
    chrome.contextMenus.create({
        id: "pepedeals-steam",
        title: chrome.i18n.getMessage("String37"),
        contexts: ["link"],
        targetUrlPatterns: ["*://store.steampowered.com/app/*"]
    });
});

chrome.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId !== "pepedeals-steam") return;

    const match = info.linkUrl.match(/\/app\/(\d+)/);
    if (!match) return;

    const steamId = match[1];
    chrome.tabs.create({ url: `https://pepe.deals/game/steam/${steamId}` });
});