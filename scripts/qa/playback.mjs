// Runs only inside the disposable native UX verification session.
export async function runPlaybackQa({ engineCall, button, click, input, ready, until, nextUiCheck, record }) {
  const press = (key, code, extra = {}) => {
    const target = document.activeElement ?? document;
    for (const type of ["keydown", "keyup"]) target.dispatchEvent(new KeyboardEvent(type, { key, code, bubbles:true, ...extra }));
  };
  const escape = async () => {
    press("Escape", "Escape");
    await until(() => !document.querySelector('.preview-options-popover'));
  };
  const openOptions = async () => {
    click(button("Vorschauoptionen"));
    await until(() => document.querySelector('[aria-label="Vorschauauflösung"]')?.matches(":enabled"));
  };
  const select = async (name, label) => {
    const control = document.querySelector(`[aria-label="${name}"]`);
    if (control.textContent.trim() === label) return;
    click(control);
    await until(() => [...document.querySelectorAll('[role="option"]')].some((option) => option.textContent.trim() === label));
    click([...document.querySelectorAll('[role="option"]')].find((option) => option.textContent.trim() === label));
    await until(() => !document.querySelector('[role="listbox"]'));
    await until(() => control.matches(":enabled")); await ready();
  };
  const active = () => document.querySelector('.playback-canvas:not([hidden])');
  const time = () => Number.parseFloat(document.querySelector('.preview-controls output').textContent);
  const start = async () => {
    document.activeElement?.blur(); click(button("Vorschau wiedergeben"));
    await until(active);
  };
  const stop = async () => {
    click(button("Vorschau anhalten"));
    await until(() => !active() && document.querySelector('button[aria-label="Vorschau wiedergeben"]')); await ready();
  };
  const visiblePixels = (canvas) => {
    const pixels = canvas.getContext("2d").getImageData(0,0,canvas.width,canvas.height).data;
    return pixels.some((value,index) => index%4 !== 3 && value > 30 && pixels[index-index%4+3] > 0);
  };
  for (const [label, factor] of [["Auto",1],["Voll",1],["Halb",2],["Drittel",3],["Viertel",4],["Benutzerdefiniert",1],["Benutzerdefiniert",40]]) {
    await record(`playback renders ${label} at factor ${factor} and stops cleanly`, async () => {
      await openOptions(); await select("Vorschauauflösung",label);
      if (label === "Benutzerdefiniert") await select("Benutzerdefinierte Vorschauskalierung",`1:${factor}`);
      await escape(); await start();
      const canvas = active(); const side = Math.max(1,Math.floor(128/factor));
      if (canvas.width !== side || canvas.height !== Math.max(1,Math.round(72*side/128))) throw new Error(`Wrong preview dimensions ${canvas.width}×${canvas.height}`);
      if (!visiblePixels(canvas)) throw new Error("Playback is blank");
      await stop();
    });
  }
  await record("preview loop persists and actually wraps to the beginning", async () => {
    await openOptions(); await select("Vorschauauflösung","Voll");
    const loop = document.querySelector('[aria-label="Vorschau wiederholen"]');
    if (loop.ariaChecked !== "true") { click(loop); await ready(); }
    await escape(); await start();
    await until(() => time() >= 0.4);
    await until(() => time() < 0.3);
    if (!active()) throw new Error("Loop stopped at the end");
    await stop();
  });
  await record("non-looping playback stops on the final frame", async () => {
    await openOptions(); click(document.querySelector('[aria-label="Vorschau wiederholen"]')); await ready(); await escape();
    await start(); await until(() => !active() && document.querySelector('button[aria-label="Vorschau wiedergeben"]')); await ready();
    const snapshot = await engineCall("l8.snapshot");
    if (Math.abs(snapshot.project.time-0.5)>1e-8) throw new Error(`Non-looping preview stopped at ${snapshot.project.time}`);
    await openOptions(); click(document.querySelector('[aria-label="Vorschau wiederholen"]')); await ready(); await escape();
  });
  for (const [name,key,code,extra] of [["Space"," ","Space",{}],["Shift Space"," ","Space",{shiftKey:true}],["Numpad 0","0","Numpad0",{location:3}],["Shift Numpad 0","0","Numpad0",{location:3,shiftKey:true}],["Alt Numpad 0","0","Numpad0",{location:3,altKey:true}]]) {
    await record(`${name} starts playback and Escape stops it`, async () => {
      document.activeElement?.blur(); press(key,code,extra); await until(active);
      press("Escape","Escape"); await until(() => !active()); await ready();
    });
  }
  await record("typing and an open options popup isolate playback shortcuts", async () => {
    const search = document.querySelector('[aria-label="Projekt durchsuchen"]'); search.focus(); press(" ","Space"); await nextUiCheck();
    if (active()) throw new Error("Typing started playback");
    search.blur(); await openOptions(); press(" ","Space"); await nextUiCheck();
    if (active()) throw new Error("Popup Space started hidden playback");
    await escape();
  });
  await record("rapid start-stop cancels preparation and a new preview still starts", async () => {
    const play = button("Vorschau wiedergeben"); play.click(); play.click();
    await until(() => document.querySelector('button[aria-label="Vorschau wiedergeben"]')); await nextUiCheck();
    if (active()) throw new Error("Cancelled preparation started late playback");
    await start(); await stop();
  });
  await record("work-area ranges use their real first and final frame", async () => {
    await engineCall("comp.workArea",{start:0.1,end:0.4});
    await engineCall("playback.settings.set",{shortcut:"spacebar",preRoll:0.1,postRoll:0.1});
    await openOptions();
    if ((document.querySelector('[aria-label="Vorschau wiederholen"]').ariaChecked === "true")) { click(document.querySelector('[aria-label="Vorschau wiederholen"]')); await ready(); }
    await select("Vorschaustart","Bereichsanfang"); await escape();
    for (const [label,first,last] of [["Arbeitsbereich",1,3],["Erweiterter Arbeitsbereich",1,4],["Gesamte Dauer",0,5],["Um aktuelle Zeit",3,5]]) {
      click(button("Erster Frame")); await ready();
      for (let index=0;index<4;index++) { click(button("Nächster Frame")); await ready(); }
      await openOptions(); await select("Vorschaubereich",label);
      const {plan} = await engineCall("playback.settings.get",{shortcut:"spacebar"});
      if (plan.first !== first || plan.end !== last) throw new Error(`Wrong ${label} plan: ${JSON.stringify(plan)}`);
      await escape(); await start();
      await until(() => !active() && document.querySelector('button[aria-label="Vorschau wiedergeben"]')); await ready();
      if (Math.abs((await engineCall("l8.snapshot")).project.time-last/10)>1e-8) throw new Error(`Playback ignored ${label} end`);
    }
    await openOptions(); await select("Vorschaubereich","Gesamte Dauer");
    if (!(document.querySelector('[aria-label="Vorschau wiederholen"]').ariaChecked === "true")) { click(document.querySelector('[aria-label="Vorschau wiederholen"]')); await ready(); }
    await escape();
  });
  await record("every preview range and start choice persists without changing composition content", async () => {
    const before = JSON.stringify((await engineCall("l8.snapshot")).comp);
    await openOptions();
    for (const [label,range] of [["Erweiterter Arbeitsbereich","workAreaExtended"],["Arbeitsbereich","workArea"],["Gesamte Dauer","entireDuration"],["Um aktuelle Zeit","aroundCurrentTime"]]) {
      await select("Vorschaubereich",label);
      if ((await engineCall("playback.settings.get",{shortcut:"spacebar"})).range !== range) throw new Error(`Range not saved: ${range}`);
    }
    for (const [label,playFrom] of [["Aktuelle Zeit","currentTime"],["Bereichsanfang","rangeStart"]]) {
      await select("Vorschaustart",label);
      if ((await engineCall("playback.settings.get",{shortcut:"spacebar"})).playFrom !== playFrom) throw new Error(`Start not saved: ${playFrom}`);
    }
    await escape();
    if (JSON.stringify((await engineCall("l8.snapshot")).comp) !== before) throw new Error("Preview settings changed composition content");
  });
  await record("shortening an oversized preview clears its obsolete failure", async () => {
    await openOptions(); await select("Vorschaubereich","Gesamte Dauer"); await select("Vorschaustart","Bereichsanfang"); await escape();
    const duration = document.querySelector('[aria-label="Kompositionsdauer"]');
    const submit = () => duration.closest("form").dispatchEvent(new Event("submit",{bubbles:true,cancelable:true}));
    input(duration,"2001"); await nextUiCheck(); submit(); await ready();
    click(button("Vorschau wiedergeben"));
    await until(() => document.querySelector('.editor-error')?.textContent.includes("Vorschaubereich zu lang"));
    input(duration,"0.6"); await nextUiCheck(); submit();
    await nextUiCheck();
    await until(() => document.querySelector('.editor[aria-busy="false"]')); await nextUiCheck();
    await until(() => !document.querySelector('.editor-error'));
    await start(); await stop();
  });
}
