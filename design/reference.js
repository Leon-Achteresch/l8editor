(() => {
  const root = document.getElementById("studio-system");
  const element = (id) => document.getElementById(id);
  const preview = element("editor-preview");
  const imageSources = { dark: preview.getAttribute("src"), light: preview.dataset.light };
  const themeToggle = element("theme-toggle");
  const feedback = element("component-feedback");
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
    const style = getComputedStyle(root);
    root.querySelectorAll("[data-token]").forEach((swatch) => {
      swatch.querySelector("output").textContent = style.getPropertyValue(swatch.dataset.token).trim().toUpperCase();
    });
    const a = luminance(style.getPropertyValue("--l8-muted"));
    const b = luminance(style.getPropertyValue("--l8-panel"));
    const contrast = (Math.max(a, b) + .05) / (Math.min(a, b) + .05);
    element("contrast-value").textContent = contrast.toFixed(2) + " : 1";
    element("contrast-result").textContent = contrast >= 4.5 ? "AA Text erfüllt" : "Kontrast prüfen";
  }

  themeToggle.addEventListener("click", () => {
    const dark = root.classList.toggle("dark");
    document.documentElement.style.colorScheme = dark ? "dark" : "light";
    themeToggle.setAttribute("aria-pressed", String(dark));
    themeToggle.textContent = dark ? "Hell anzeigen ↗" : "Dunkel anzeigen ↗";
    preview.src = dark ? imageSources.dark : imageSources.light;
    refreshColorSamples();
  });

  root.querySelectorAll("[data-density-choice]").forEach((button) => {
    button.addEventListener("click", () => {
      root.dataset.density = button.dataset.densityChoice;
      root.querySelectorAll("[data-density-choice]").forEach((choice) => choice.setAttribute("aria-pressed", String(choice === button)));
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
      let next;
      if (event.key === "ArrowRight") next = tabs[(index + 1) % tabs.length];
      if (event.key === "ArrowLeft") next = tabs[(index - 1 + tabs.length) % tabs.length];
      if (event.key === "Home") next = tabs[0];
      if (event.key === "End") next = tabs[tabs.length - 1];
      if (!next) return;
      event.preventDefault();
      selectTab(next);
      next.focus();
    });
  });

  element("project-form").addEventListener("submit", (event) => {
    event.preventDefault();
    const input = element("project-name");
    const message = element("form-feedback");
    const valid = Boolean(input.value.trim());
    input.setAttribute("aria-invalid", String(!valid));
    message.dataset.state = valid ? "success" : "error";
    message.textContent = valid ? "Projekt gespeichert: " + input.value.trim() : "Gib deinem Projekt einen Namen.";
    if (!valid) input.focus();
  });

  function updateShape() {
    element("scale-output").textContent = element("scale-control").value;
    element("inspector-shape").style.transform = `scale(${Number(element("scale-control").value) / 100})`;
    element("inspector-shape").style.visibility = element("layer-visible").checked ? "visible" : "hidden";
  }
  element("scale-control").addEventListener("input", updateShape);
  element("layer-visible").addEventListener("change", updateShape);
  element("preview-action").addEventListener("click", () => {
    feedback.textContent = "Vorschau aktualisiert. Die Werte im Inspector werden direkt übernommen.";
    element("inspector-preview").scrollIntoView({ block: "nearest" });
  });
  element("remove-action").addEventListener("click", () => {
    element("layers-panel").querySelector("li").hidden = true;
    element("layers-tab").querySelector("span").textContent = "2";
    element("remove-action").disabled = true;
    feedback.textContent = "Orbital form wurde aus dem Komponenten-Beispiel entfernt. Mit Zurücksetzen wiederherstellen.";
  });
  element("reset-action").addEventListener("click", () => {
    element("project-form").reset();
    element("project-name").removeAttribute("aria-invalid");
    element("form-feedback").textContent = "";
    element("scale-control").value = "100";
    element("layer-visible").checked = true;
    element("layers-panel").querySelector("li").hidden = false;
    element("layers-tab").querySelector("span").textContent = "3";
    element("remove-action").disabled = false;
    updateShape();
    feedback.textContent = "Komponenten-Beispiele zurückgesetzt.";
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
    start.textContent = "Testexport starten";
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
    start.textContent = "Wird exportiert …";
    exportState.textContent = "Testexport läuft.";
    exportTimer = setInterval(() => {
      progress.value += 10;
      if (progress.value < 100) return;
      clearInterval(exportTimer);
      start.disabled = false;
      start.textContent = "Erneut testen";
      exportState.textContent = "Testexport abgeschlossen. Es wurde keine Datei erzeugt.";
    }, 100);
  });
  window.addEventListener("pagehide", () => clearInterval(exportTimer));
  refreshColorSamples();
})();
