function show(enabled, useSettingsInsteadOfPreferences) {
    const on = document.getElementsByClassName('state-on')[0];
    const off = document.getElementsByClassName('state-off')[0];
    const unknown = document.getElementsByClassName('state-unknown')[0];
    const button = document.getElementsByClassName('open-preferences')[0];

    if (useSettingsInsteadOfPreferences) {
        on.innerText = "The extension is on. Click the Loose Ends button in Safari’s toolbar to start. You can turn it off in Safari Settings ▸ Extensions.";
        off.innerText = "The extension is currently off. Turn it on in Safari Settings ▸ Extensions to start.";
        unknown.innerText = "You can turn on the Loose Ends extension in Safari Settings ▸ Extensions.";
        button.innerText = "Quit and Open Safari Settings…";
    } else {
        on.innerText = "The extension is on. Click the Loose Ends button in Safari’s toolbar to start. You can turn it off in Safari Preferences ▸ Extensions.";
        off.innerText = "The extension is currently off. Turn it on in Safari Preferences ▸ Extensions to start.";
        unknown.innerText = "You can turn on the Loose Ends extension in Safari Preferences ▸ Extensions.";
        button.innerText = "Quit and Open Safari Extensions Preferences…";
    }

    if (typeof enabled === "boolean") {
        document.body.classList.toggle(`state-on`, enabled);
        document.body.classList.toggle(`state-off`, !enabled);
    } else {
        document.body.classList.remove(`state-on`);
        document.body.classList.remove(`state-off`);
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences").addEventListener("click", openPreferences);
