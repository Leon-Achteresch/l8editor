export default async function scene({ THREE, stage, kit, motion, width, height, duration }) {
  const { spring, interpolate, ease, stagger, random, between } = motion;
  const tall = height > width;
  const size = tall ? 0.92 : 1.3;
  const cap = size * 0.727;

  stage.look({ environment: "studio", aperture: 0.05, bloom: 0.15 });
  kit.backdrop({ color: "#d8452e" });

  const top = await kit.text("GUTEN", { size, depth: 0.5, spacing: -0.035, material: kit.material.satin({ color: "#fff1dc" }) });
  const bottom = await kit.text("MORGEN", { size, depth: 0.5, spacing: -0.035, material: kit.material.satin({ color: "#ffb21e" }) });
  bottom.position.set(0, cap / 2, 0);
  top.position.set((top.width - bottom.width) / 2, cap * 1.5 + 0.07, 0);
  stage.add(top, bottom);

  const shape = new THREE.SphereGeometry(0.2, 64, 48);
  const point = shape.attributes.position;
  for (let i = 0; i < point.count; i++) {
    const [y, z] = [point.getY(i), point.getZ(i)];
    if (y > 0) point.setY(i, y * 0.8 - 0.07 * Math.exp(-((z / 0.022) ** 2)) * Math.min(1, y * 12));
  }
  shape.computeVertexNormals();
  const roast = ["#54290f", "#6b351a", "#40200e"].map((color) => kit.material.satin({ color, roughness: 0.36 }));
  const beans = Array.from({ length: 40 }, (_, i) => {
    const bean = stage.add(kit.mesh(shape, roast[i % 3], "Bohne"));
    const front = i % 4 === 0;
    const side = i % 8 === 0 ? 1 : -1;
    const reach = tall ? 2 : 4.6;
    return {
      bean,
      x: front ? side * between(`x${i}`, 0.5, reach) : between(`x${i}`, -reach * 1.2, reach * 1.2),
      z: front ? between(`z${i}`, 1.1, 3.2) : between(`z${i}`, -3, -0.7),
      size: between(`g${i}`, 0.7, 1.2),
      turn: between(`d${i}`, 0, 6.28),
      delay: 0.75 + random(`w${i}`) * 0.7,
    };
  });

  stage.focus(bottom);
  stage.sound((audio) => {
    audio.whoosh(0, { length: 0.6 });
    audio.hit(0.42, { gain: 0.7 });
    audio.hit(0.72, { gain: 0.9 });
    beans.slice(0, 14).forEach(({ delay, x }, i) => audio.tick(delay + 0.3, { gain: 0.3, pan: x / 6, pitch: 0.6 + random(i) * 0.3 }));
    audio.music({ mood: "warm", bpm: 96, intensity: 0.7 });
  });

  const drop = (letters, start) => (t) => letters.forEach((letter, i) => {
    const land = spring(t, { delay: start + stagger(i, 0.05), stiffness: 190, damping: 16 });
    letter.position.y = Math.max(0, 1 - land) * 4.5;
    letter.scale.y = land > 1 ? 1 - (land - 1) * 1.6 : 1;
    letter.rotation.z = Math.max(0, 1 - land) * between(`kipp${start}${i}`, -0.7, 0.7);
  });
  const dropBottom = drop(bottom.letters, 0);
  const dropTop = drop(top.letters, 0.32);

  return (t) => {
    dropBottom(t);
    dropTop(t);
    beans.forEach(({ bean, x, z, size: scale, turn, delay }) => {
      const fall = Math.min(1, Math.max(0, (t - delay + 0.35) / 0.35));
      const hop = Math.abs(Math.sin(Math.max(0, t - delay) * 9)) * Math.exp(-Math.max(0, t - delay) * 6) * 0.5;
      const flat = 0.62 * scale;
      bean.visible = fall > 0;
      bean.scale.set(scale, flat, 0.74 * scale);
      bean.position.set(x, 0.2 * flat + (1 - fall * fall) * 5 + hop, z);
      bean.rotation.set((1 - fall) * 4 + hop * 2, turn, hop * 3);
    });
    stage.camera.orbit({
      angle: interpolate(t, [0, duration], [-20, 13], ease.soft),
      height: interpolate(t, [0, duration], [2.6, 1.35], ease.soft),
      distance: interpolate(t, [0, 1.6, duration], tall ? [19, 16.2, 15.2] : [10.4, 8.4, 7.7], ease.out),
      target: [0, tall ? 1.1 : 1.05, 0],
    });
  };
}
