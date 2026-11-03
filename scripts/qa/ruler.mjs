export async function runRulerQa({ engineCall, click, input, ready, until, nextUiCheck, record, invoke }) {
  const assert = (condition, message) => { if (!condition) throw new Error(message); };
  const comp = (await engineCall("l8.snapshot")).comp;
  const ruler = document.querySelector(".layer-timeline-ruler");
  const slider = ruler.querySelector('[aria-label="Zeitposition"]');
  await record("native long ruler labels retain minutes and hours without overlaps", async () => {
    await until(() => ruler.querySelectorAll(".layer-ruler-labels > span").length > 1);
    const labels = [...ruler.querySelectorAll(".layer-ruler-labels > span")];
    assert(new Set(labels.map(label => label.textContent)).size === labels.length, "Ruler repeats a time label");
    assert(labels.every(label => label.textContent.split(":").length === (comp.duration >= 3600 ? 4 : 3)), "Ruler omits a required time field");
    for (let index = 1; index < labels.length; index++) {
      assert(labels[index].getBoundingClientRect().left >= labels[index - 1].getBoundingClientRect().right + 4, "Ruler labels overlap");
    }
    await invoke("benchmark_progress", { result: { ruler: { duration: comp.duration, rate: comp.frameRate, labels: labels.map(label => label.textContent) } } });
  });
  await record("native timeline uses actual frame rate for non-drop timecode", async () => {
    const target = Math.ceil(comp.frameRate) * 60 / comp.frameRate;
    slider.focus(); input(slider, String(target)); await nextUiCheck();
    slider.dispatchEvent(new KeyboardEvent("keyup", { key: "ArrowRight", bubbles: true }));
    await ready();
    const state = await engineCall("l8.snapshot");
    assert(Math.abs(state.project.time - target) < 1e-5, "Timeline navigation did not reach the intended frame");
    assert(document.querySelector(".layer-time-display output").textContent === "00:01:00:00", "Timeline disagrees with actual frame counting");
  });
  await record("native timeline reaches the final valid frame", async () => {
    const last = Math.ceil(comp.duration * comp.frameRate - 1e-7) - 1;
    const max = Number(slider.max) / comp.frameRate;
    assert(Math.abs(max * comp.frameRate - last) < 1e-6, "Slider maximum is not the final frame");
    slider.focus(); input(slider, String(max)); await nextUiCheck();
    await invoke("benchmark_progress", { result: { finalSlider: { max: slider.max, step: slider.step, value: slider.value, expectedFrame: last } } });
    slider.dispatchEvent(new KeyboardEvent("keyup", { key: "End", bubbles: true }));
    await ready();
    const state = await engineCall("l8.snapshot");
    assert(state.project.time < comp.duration && Math.abs(state.project.time * comp.frameRate - last) < 1e-5, "End left the composition or missed its final frame");
    assert(!document.querySelector(".editor-error"), "Final frame navigation produced an error");
  });
}
