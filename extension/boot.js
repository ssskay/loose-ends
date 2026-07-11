// Apply the saved yarn-spool before first paint so the accent never flashes.
  document.documentElement.dataset.spool = localStorage.getItem("le_spool") || "denim";
