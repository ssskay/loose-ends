// Apply the saved theme + yarn-spool before first paint so neither flashes.
// Theme defaults to dark (the app's chosen default), not the system setting.
  document.documentElement.dataset.theme = localStorage.getItem("le_theme") || "dark";
  document.documentElement.dataset.spool = localStorage.getItem("le_spool") || "denim";
