export default async function scene({ stage, kit, motion, width, height, duration }) {
  const { spring, interpolate, ease, stagger, between, clamp } = motion;
  const tall = height > width;

  stage.look({ environment: "night", aperture: 0.04, bloom: 0.75 });
  kit.backdrop({ color: "#0b0e1c", colorTop: "#141a33", reflection: 0.5, blur: 0.3 });

  const mark = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
    <path fill="#5b7bff" d="M60 4 A56 56 0 0 1 116 60 L88 60 A28 28 0 0 0 60 32 Z"/>
    <path fill="#8e6bff" d="M116 66 A56 56 0 0 1 66 116 L66 88 A28 28 0 0 0 88 66 Z"/>
    <path fill="#ff5f8f" d="M54 116 A56 56 0 0 1 4 66 L32 66 A28 28 0 0 0 54 88 Z"/>
    <path fill="#ffb35c" d="M4 54 A56 56 0 0 1 54 4 L54 32 A28 28 0 0 0 32 54 Z"/>
  </svg>`;
  const logo = await kit.svg(mark, { height: tall ? 2 : 2.1, depth: 0.42, bevel: 0.05 });
  const paint = ["#4d6bff", "#8a5cff", "#ff4f83", "#ff9f43"];
  logo.parts.forEach((part, i) => { part.material = kit.material.gloss({ color: paint[i], emissive: paint[i], emissiveIntensity: 0.4, metalness: 0.2 }); });
  const core = kit.sphere(0.3, { name: "Kern", material: kit.material.neon({ color: "#e8ecff", emissiveIntensity: 2.4 }) });
  logo.add(core);
  stage.add(logo);

  const name = await kit.text("DEIN NAME", { size: tall ? 0.56 : 0.62, depth: 0.16, spacing: 0.06, material: kit.material.satin({ color: "#ffffff", emissive: "#e4e8ff", emissiveIntensity: 0.42 }) });
  stage.add(name);

  const sparks = Array.from({ length: 46 }, (_, i) => {
    const spark = stage.add(kit.sphere(between(`g${i}`, 0.012, 0.035), { name: "Funke", material: kit.material.neon({ color: paint[i % 4], emissiveIntensity: 2.6 }) }));
    return { spark, angle: between(`w${i}`, 0, Math.PI * 2), far: between(`f${i}`, 1.6, 4.6), rise: between(`h${i}`, -0.4, 1.6), late: between(`l${i}`, 0, 0.35) };
  });

  const joined = 1.45;
  const middle = tall ? 2.05 : 1.8;
  stage.focus(logo);
  stage.sound((audio) => {
    audio.riser(0, { length: joined, gain: 0.7 });
    audio.whoosh(0.7, { length: 0.8 });
    audio.hit(joined, { gain: 1, length: 2.5 });
    audio.sub(joined, { gain: 0.9 });
    audio.shimmer(joined + 0.1, { gain: 0.6, length: 2.4 });
    audio.music({ mood: "epic", bpm: 90, intensity: 0.8, hits: [joined] });
  });

  return (t) => {
    const close = interpolate(t, [0.35, joined], [0, 1], ease.inOut);
    const settle = spring(t, { delay: joined, stiffness: 160, damping: 9 });
    const flash = t < joined ? 0 : Math.exp(-(t - joined) * 3.2);
    logo.position.set(0, middle, 0);
    logo.rotation.set(0, interpolate(t, [0, joined, duration], [-1.9, -0.12, 0.16], ease.out), 0);
    logo.parts.forEach((part, i) => {
      const angle = Math.PI / 4 - (i * Math.PI) / 2;
      const away = (1 - close) * (1.35 + i * 0.12) + (t < joined ? 0 : (1 - settle) * 0.12);
      part.position.set(Math.cos(angle) * away, Math.sin(angle) * away, (1 - close) * (i % 2 ? 2 : -2));
      part.rotation.set((1 - close) * (2 + i), (1 - close) * -3, (1 - close) * (i % 2 ? 2.5 : -2.5));
    });
    core.scale.setScalar(Math.max(0.001, 0.12 + close * 0.2 + (t < joined ? 0 : 0.65 * settle)) * (1 + flash * 0.8));
    sparks.forEach(({ spark, angle, far, rise, late }) => {
      const age = t - joined - late * 0.2;
      const out = 1 - Math.exp(-Math.max(0, age) * 2.4);
      spark.visible = age > 0 && age < 2.6;
      spark.position.set(Math.cos(angle) * far * out, Math.max(0.03, middle + Math.sin(angle) * far * out * 0.7 + rise * out - Math.max(0, age) ** 2 * 0.35), Math.sin(angle * 3) * out * 1.6);
      spark.scale.setScalar(clamp(1 - age / 2.6, 0.001, 1));
    });
    name.position.set(0, name.height / 2, 0.5);
    name.letters.forEach((letter, i) => {
      const show = spring(t, { delay: joined + 0.25 + stagger(i, 0.05, { from: "center", count: name.letters.length }), stiffness: 130, damping: 16 });
      letter.visible = show > 0.001;
      letter.position.y = (1 - show) * -0.7;
      letter.rotation.x = (1 - show) * 1.5;
    });
    stage.look({ turn: interpolate(t, [0, duration], [-50, 42], ease.soft), bloom: 0.75 + flash * 0.8 });
    stage.camera.orbit({
      angle: interpolate(t, [0, duration], [14, -7], ease.soft),
      height: interpolate(t, [0, joined, duration], [1, 1.5, 1.8], ease.soft),
      distance: interpolate(t, [0, joined, duration], tall ? [17, 15, 14.4] : [11.5, 9.2, 8.7], ease.inOut),
      target: [0, tall ? 1.5 : 1.4, 0],
    });
    stage.camera.shake({ amount: 0.012 + flash * 0.07, speed: 1 + flash * 5 });
  };
}
