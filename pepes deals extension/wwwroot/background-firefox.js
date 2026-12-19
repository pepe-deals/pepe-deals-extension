import "./content/BackgroundWorker.js";
import "./sync-epic.js";
import "./sync-amazon.js";
import "./sync-ea.js";
import "./sync-blizzard.js";
import "./noticias.js";

browser.runtime.onMessage.addListener(async (msg) => {
    if (msg.action === "ObtenerHtml") {
        const res = await fetch(msg.enlace);
        const data = await res.json();
        return data;
    }
});

browser.runtime.onInstalled.addListener((details) => {
    if (details.reason === "install") {
        browser.tabs.create({ url: browser.runtime.getURL("welcome.html") });
    }
});

browser.runtime.onInstalled.addListener(() => {
    browser.contextMenus.create({
        id: "pepedeals-steam",
        title: browser.i18n.getMessage("String37"),
        contexts: ["link"],
        targetUrlPatterns: ["*://store.steampowered.com/app/*"]
    });
});

browser.contextMenus.onClicked.addListener((info) => {
    if (info.menuItemId !== "pepedeals-steam") return;

    const match = info.linkUrl.match(/\/app\/(\d+)/);
    if (!match) return;

    const steamId = match[1];
    browser.tabs.create({ url: `https://pepe.deals/game/steam/${steamId}` });
});