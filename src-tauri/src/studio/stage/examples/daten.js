export default async function scene({ THREE, stage, kit, motion, width, height, duration }) {
  const { spring, interpolate, ease, stagger, clamp } = motion;
  const tall = height > width;
  const values = [12, 19, 17, 28, 36, 54];
  const months = ["Jan", "Feb", "Mär", "Apr", "Mai", "Jun"];
  const last = values.length - 1;

  stage.look({ environment: "studio", aperture: 0.035, bloom: 0.45, reflections: 1.1 });
  kit.backdrop({ color: "#0e1524", colorTop: "#18233b", reflection: 0.42, blur: 0.35 });

  const wide = tall ? 3 : 6.4;
  const chart = kit.bars({ values, width: wide, height: 3.1, depth: tall ? 0.36 : 0.62, gap: 0.3, radius: 0.06, colors: ["#33415f"], name: "Monat" });
  const hero = chart.bars[last];
  hero.material = kit.material.gloss({ color: "#ff7a3d", emissive: "#ff5a1f", emissiveIntensity: 0.18 });
  stage.add(chart);

  const labels = await Promise.all(months.map(async (month, i) => {
    const label = await kit.text(month, { font: "Inter:600", size: tall ? 0.17 : 0.23, depth: 0.03, bevel: 0.004, material: kit.material.satin({ color: i === last ? "#ff9a66" : "#8b98b8" }) });
    label.position.set(chart.bars[i].position.x, 0.07, tall ? 0.4 : 0.62);
    label.rotation.x = -1.2;
    return stage.add(label);
  }));

  const climb = values.map((value, i) => [chart.bars[i].position.x, (value / values[last]) * 3.1 + 0.42, 0]);
  const line = stage.add(kit.tube(climb, { radius: 0.028, material: kit.material.neon({ color: "#ffb48a", emissiveIntensity: 1.7 }), name: "Trend" }));
  const head = stage.add(kit.sphere(0.085, { material: kit.material.neon({ color: "#ffd7bf", emissiveIntensity: 2.2 }), name: "Trendpunkt" }));
  const starts = values.map((_, i) => 0.35 + stagger(i, 0.13));

  stage.focus(hero);
  stage.html((t) => {
    const show = (delay) => spring(t, { delay, stiffness: 110, damping: 18 });
    const [x, y] = stage.camera.toScreen(chart.tops[last].getWorldPosition(new THREE.Vector3()).add(new THREE.Vector3(0, 0.62, 0)));
    const unit = tall ? width / 14 : height / 14;
    const badge = show(2.5);
    return `<div data-name="Titel" style="position:absolute;left:7%;top:${tall ? 9 : 10}%;color:#fff">
        <div style="overflow:hidden"><div style="font-size:${unit * 1.35}px;font-weight:700;letter-spacing:-.05em;line-height:1.12;transform:translateY(${(1 - show(0.2)) * 110}%)">Jeden Monat mehr.</div></div>
        <div style="font-size:${unit * 0.46}px;font-weight:500;color:#93a0c0;margin-top:${unit * 0.1}px;opacity:${clamp(show(0.55))}">Neue Kunden im ersten Halbjahr, in Tausend</div>
      </div>
      <div data-name="Wert" style="position:absolute;left:${x}px;top:${y}px;transform:translate(-50%,-100%) scale(${Math.max(0.001, badge)});transform-origin:50% 100%;background:#fff;color:#0e1524;border-radius:${unit * 0.32}px;padding:${unit * 0.12}px ${unit * 0.34}px;font-size:${unit * 0.82}px;font-weight:700;letter-spacing:-.04em;font-variant-numeric:tabular-nums">${Math.round(interpolate(t, [2.5, 3.6], [0, values[last]], ease.out))}</div>`;
  });

  stage.sound((audio) => {
    starts.forEach((start, i) => audio.tick(start + 0.12, { gain: 0.4, pitch: 0.8 + i * 0.12, pan: (i - 2.5) / 4 }));
    audio.riser(1.1, { length: 1.4, gain: 0.45 });
    audio.hit(2.5, { gain: 0.9 });
    audio.shimmer(2.6, { gain: 0.45 });
    audio.music({ mood: "driving", bpm: 118, intensity: 0.7, hits: [2.5] });
  });

  return (t) => {
    chart.grow((i) => spring(t, { delay: starts[i], stiffness: i === last ? 70 : 120, damping: i === last ? 11 : 15 }));
    labels.forEach((label, i) => { label.scale.setScalar(Math.max(0.001, spring(t, { delay: starts[i], stiffness: 140, damping: 16 }))); });
    const run = interpolate(t, [1.1, 2.5], [0, 1], ease.inOut);
    line.visible = run > 0;
    line.grow(run);
    head.position.copy(line.at(run));
    head.visible = run > 0;
    head.scale.setScalar(1 + 0.25 * Math.sin(t * 5));
    stage.camera.orbit({
      angle: interpolate(t, [0, duration], [-30, 14], ease.soft),
      height: interpolate(t, [0, duration], [1.3, 2.9], ease.soft),
      distance: interpolate(t, [0, 2.5, duration], tall ? [15, 14, 13.4] : [10.6, 10.4, 9.7], ease.soft),
      target: [0, tall ? 1.7 : 1.75, 0],
      shift: tall ? [0, -0.06] : [0.02, -0.07],
    });
  };
}
