export default async function scene({ THREE, stage, kit, motion, width, height, duration }) {
  const { spring, interpolate, ease, stagger, between } = motion;
  const tall = height > width;

  stage.look({ environment: "soft", aperture: 0.05, bloom: 0.2, reflections: 1.5, keyFrom: [-6, 5.4, 4.4], keySize: 0.7 });
  kit.backdrop({ color: "#d9b59a", colorTop: "#e6c8b0", reflection: 0.05 });

  const stone = kit.material.paper({ color: "#ecd8c6", roughness: 0.85 });
  const disc = (radius, tallness, y, name) => {
    const body = new THREE.LatheGeometry([[0, 0], [radius - 0.03, 0], [radius, 0.03], [radius, tallness - 0.05], [radius - 0.05, tallness], [0, tallness]].map(([x, h]) => new THREE.Vector2(x, h)), 128);
    const mesh = kit.mesh(body, stone, name);
    mesh.position.y = y;
    return mesh;
  };
  stage.add(disc(1.75, 0.32, 0, "Sockel unten"), disc(1.15, 0.34, 0.32, "Sockel oben"));

  const smooth = (points) => new THREE.LatheGeometry(new THREE.SplineCurve(points.map(([x, y]) => new THREE.Vector2(x, y))).getPoints(90), 128);
  const bottle = new THREE.Group();
  bottle.name = "Flasche";
  const glass = kit.mesh(smooth([[0, 0], [0.4, 0], [0.56, 0.05], [0.6, 0.18], [0.6, 1.1], [0.56, 1.3], [0.4, 1.44], [0.24, 1.5], [0.22, 1.56], [0.22, 1.62], [0, 1.62]]), kit.material.glass({ color: "#fff4e6", roughness: 0.01, thickness: 0.07, ior: 1.5, attenuationColor: "#ffd9a8", attenuationDistance: 2.5, dispersion: 0.4 }));
  const oil = kit.mesh(smooth([[0, 0.07], [0.42, 0.07], [0.51, 0.13], [0.53, 0.24], [0.53, 1.0], [0.525, 1.06], [0, 1.06]]), kit.material.gloss({ color: "#f0962e", emissive: "#d9660c", emissiveIntensity: 0.5, roughness: 0.25 }), "Öl");
  const collar = kit.mesh(new THREE.CylinderGeometry(0.255, 0.255, 0.16, 96), kit.material.gold());
  collar.position.y = 1.68;
  const cap = kit.mesh(new THREE.LatheGeometry([[0, 0], [0.25, 0], [0.26, 0.01], [0.26, 0.4], [0.254, 0.425], [0.235, 0.44], [0, 0.44]].map(([x, y]) => new THREE.Vector2(x, y)), 128), kit.material.wood({ color: "#8a5a38", detail: 2.2 }));
  cap.position.y = 1.76;
  const label = kit.mesh(new THREE.CylinderGeometry(0.607, 0.607, 0.56, 128, 1, true, -0.92, 1.84), kit.material.paper({ color: "#fff6ea", side: THREE.DoubleSide }));
  label.position.y = 0.62;
  const print = await kit.text("Abendruhe", { size: 0.155, depth: 0.01, bevel: 0.002, bend: 0.612, material: kit.material.satin({ color: "#7a4526" }) });
  print.position.set(0, 0.68, 0.615);
  const small = await kit.text("Öl für die Nacht", { font: "Inter:500", size: 0.066, depth: 0.004, bevel: 0, spacing: 0.02, bend: 0.61, material: kit.material.satin({ color: "#5a463a" }) });
  small.position.set(0, 0.52, 0.612);
  bottle.add(glass, oil, collar, cap, label, print, small);
  stage.add(bottle);

  const drops = Array.from({ length: 11 }, (_, i) => {
    const radius = between(`r${i}`, 0.05, 0.15);
    const drop = stage.add(kit.sphere(radius, { name: "Tropfen", material: kit.material.gloss({ color: "#e2954a", clearcoatRoughness: 0.03, roughness: 0.2 }) }));
    const angle = Math.PI * between(`a${i}`, 1.3, 2.02);
    const far = between(`w${i}`, 1.2, 2.3);
    return { drop, angle, far, y: between(`h${i}`, 1.2, 3.4), delay: 0.9 + i * 0.07, speed: between(`s${i}`, 0.03, 0.09) };
  });

  stage.focus(print);
  stage.html((t) => {
    const line = (text, i, style) => {
      const show = interpolate(t, [1.5 + i * 0.16, 2.5 + i * 0.16], [0, 1], ease.out);
      return `<div style="${style};opacity:${show};transform:translateY(${(1 - show) * 28}px)">${text}</div>`;
    };
    const big = tall ? width * 0.105 : height * 0.098;
    return `<div data-name="Text" style="position:absolute;${tall ? "left:0;right:0;top:9%;text-align:center" : "left:7.5%;top:50%;transform:translateY(-50%)"};color:#3a251a">
      ${line("Zeit für dich.", 0, `font-size:${big}px;font-weight:600;letter-spacing:-.045em;line-height:1`)}
      ${line(tall ? "Pflege, die über Nacht wirkt." : "Pflege, die<br/>über Nacht wirkt.", 1, `font-size:${big * 0.36}px;font-weight:500;letter-spacing:-.015em;line-height:1.35;margin-top:${big * 0.34}px;opacity:.8`)}
    </div>`;
  });

  stage.sound((audio) => {
    audio.whoosh(0.1, { length: 1.2, gain: 0.5 });
    audio.sub(0.95, { gain: 0.5 });
    drops.slice(0, 6).forEach(({ delay }, i) => audio.pop(delay + 0.15, { gain: 0.22, pitch: 1.3 + i * 0.12 }));
    audio.shimmer(1.5, { gain: 0.5, length: 2 });
    audio.music({ mood: "elegant", bpm: 76, intensity: 0.55 });
  });

  return (t) => {
    const land = spring(t, { delay: 0.1, stiffness: 70, damping: 15 });
    bottle.position.y = 0.66 + (1 - land) * 3.2;
    bottle.rotation.y = interpolate(t, [0, 1.8, duration], [-3.6, -0.22, 0.2], ease.out);
    drops.forEach(({ drop, angle, far, y, delay, speed }, i) => {
      const out = spring(t, { delay, stiffness: 60, damping: 11 });
      const turn = angle + t * speed;
      drop.position.set(Math.cos(turn) * far * out, y + Math.sin(t * 1.1 + i) * 0.07, Math.sin(turn) * far * out);
      drop.scale.setScalar(Math.max(0.001, out));
    });
    stage.look({ turn: interpolate(t, [0, duration], [-26, 30], ease.soft) });
    stage.camera.orbit({
      angle: interpolate(t, [0, duration], [16, -8], ease.soft),
      height: interpolate(t, [0, duration], [2.7, 1.9], ease.soft),
      distance: interpolate(t, [0, duration], tall ? [10.6, 9.4] : [7.9, 6.6], ease.soft),
      target: [0, 1.5, 0],
      shift: tall ? [0, -0.1] : [0.17, 0],
    });
  };
}
