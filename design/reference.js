(() => {
  const body = document.getElementById("ds-body");
  const root = document.getElementById("console-system");
  const element = (id) => document.getElementById(id);
  const preview = element("editor-preview");
  const dialog = element("export-dialog");
  const start = element("export-start");
  const progress = element("export-progress");
  const exportState = element("export-state");
  let exportTimer;

  function luminance(hex) {
    const rgb = hex.trim().replace("#", "").match(/.{2}/g).map((value) => parseInt(value, 16) / 255);
    const linear = rgb.map((value) => value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4);
    return linear[0] * .2126 + linear[1] * .7152 + linear[2] * .0722;
  }

  function refreshColorSamples() {
    const style = getComputedStyle(body);
    root.querySelectorAll("[data-token]").forEach((swatch) => {
      swatch.querySelector("output").textContent = style.getPropertyValue(swatch.dataset.token).trim().toUpperCase();
    });
    const a = luminance(style.getPropertyValue("--l8-ink-3"));
    const b = luminance(style.getPropertyValue("--l8-plate"));
    const contrast = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    element("contrast-value").textContent = contrast.toFixed(2) + " : 1";
    element("contrast-result").textContent = contrast >= 4.5 ? "AA erfüllt" : "Kontrast prüfen";
    element("contrast-result").dataset.studioBadge = contrast >= 4.5 ? "success" : "danger";
  }

  function pressExclusive(group, button) {
    group.querySelectorAll(":scope > button").forEach((item) => item.setAttribute("aria-pressed", String(item === button)));
  }

  root.querySelectorAll('[data-studio-control=segmented][role=group]').forEach((group) => {
    group.addEventListener("click", (event) => {
      const button = event.target.closest("button");
      if (!button || !group.contains(button)) return;
      pressExclusive(group, button);
      if (!button.dataset.themeChoice) return;
      const dark = button.dataset.themeChoice === "dark";
      body.classList.toggle("dark", dark);
      document.documentElement.style.colorScheme = dark ? "dark" : "light";
      preview.src = dark ? preview.dataset.dark : preview.dataset.light;
      refreshColorSamples();
    });
  });

  root.querySelectorAll("[data-studio-control=chip]").forEach((chip) => {
    chip.addEventListener("click", () => {
      const pressed = chip.getAttribute("aria-pressed") !== "true";
      chip.setAttribute("aria-pressed", String(pressed));
      chip.querySelector("use").setAttribute("href", pressed ? "#ds-check" : "#ds-plus");
    });
  });

  const tabs = [...root.querySelectorAll('[role="tab"]')];
  function selectTab(tab) {
    tabs.forEach((item) => {
      const selected = item === tab;
      item.setAttribute("aria-selected", String(selected));
      item.tabIndex = selected ? 0 : -1;
      element(item.getAttribute("aria-controls")).hidden = !selected;
    });
  }
  tabs.forEach((tab, index) => {
    tab.addEventListener("click", () => selectTab(tab));
    tab.addEventListener("keydown", (event) => {
      const targets = { ArrowRight: tabs[(index + 1) % tabs.length], ArrowLeft: tabs[(index - 1 + tabs.length) % tabs.length], Home: tabs[0], End: tabs[tabs.length - 1] };
      const next = targets[event.key];
      if (!next) return;
      event.preventDefault();
      selectTab(next);
      next.focus();
    });
  });

  element("opacity").addEventListener("input", (event) => { element("opacity-output").textContent = event.target.value + " %"; });
  element("project-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = element("project-name");
    const message = element("form-feedback");
    const valid = Boolean(input.value.trim());
    input.setAttribute("aria-invalid", String(!valid));
    message.dataset.state = valid ? "success" : "error";
    message.textContent = valid ? "Gespeichert: " + input.value.trim() : "Gib dem Projekt einen Namen.";
    if (!valid) input.focus();
  });

  root.querySelectorAll("[data-open-export]").forEach((button) => button.addEventListener("click", () => {
    exportState.textContent = "";
    progress.hidden = true;
    dialog.showModal();
  }));
  element("export-cancel").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    clearInterval(exportTimer);
    start.disabled = false;
    start.textContent = "Starten";
  });
  start.addEventListener("click", () => {
    if (!element("export-name").value.trim()) {
      exportState.textContent = "Bitte einen Dateinamen eingeben.";
      element("export-name").focus();
      return;
    }
    progress.value = 0;
    progress.hidden = false;
    start.disabled = true;
    start.textContent = "Wird gerendert …";
    exportState.textContent = "Testexport läuft.";
    exportTimer = setInterval(() => {
      progress.value += 10;
      if (progress.value < 100) return;
      clearInterval(exportTimer);
      start.disabled = false;
      start.textContent = "Erneut starten";
      exportState.textContent = "Fertig. Es wurde keine Datei erzeugt.";
    }, 100);
  });
  window.addEventListener("pagehide", () => clearInterval(exportTimer));
  refreshColorSamples();
})();
