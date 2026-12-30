export default async function scene({ stage, kit, motion, width, height, duration }) {
  const { spring, interpolate, ease, stagger, clamp } = motion;
  const tall = height > width;
  const ink = "#171a2b";
  const accent = "#5a4bff";

  stage.look({ environment: "soft", aperture: 0.045, bloom: 0.1 });
  kit.backdrop({ color: "#c9cffb", colorTop: "#dfe3ff" });

  const hours = [42, 58, 35, 71, 64, 92, 78];
  const days = ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"];
  const screen = (t) => {
    const steps = Math.round(interpolate(t, [0.9, 2.4], [0, 8640], ease.out));
    const ring = interpolate(t, [0.9, 2.4], [0, 0.86], ease.out);
    const bars = hours.map((value, i) => {
      const grow = spring(t, { delay: 1.1 + stagger(i, 0.06), stiffness: 130, damping: 15 });
      return `<div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;gap:8px;height:100%">
        <div style="width:100%;height:${value * grow}%;border-radius:9px;background:${i === 5 ? `linear-gradient(180deg,#8a5bff,${accent})` : "#e3e5f6"}"></div>
        <div style="font-size:12px;font-weight:600;color:${i === 5 ? accent : "#9aa0b8"}">${days[i]}</div></div>`;
    }).join("");
    return `<div style="position:absolute;inset:0;background:#f7f7fd;padding:74px 24px 0;color:${ink}">
      <div style="font-size:15px;font-weight:500;color:#7b819b">Guten Morgen, Mia</div>
      <div style="font-size:31px;font-weight:700;letter-spacing:-1.1px;margin-top:2px">Dein Tag</div>
      <div style="margin-top:22px;height:300px;border-radius:34px;background:${accent};color:#fff;position:relative;overflow:hidden">
        <svg width="342" height="300" style="position:absolute;inset:0">
          <circle cx="171" cy="150" r="104" fill="none" stroke="#ffffff" stroke-opacity=".18" stroke-width="22"/>
          <circle cx="171" cy="150" r="104" fill="none" stroke="#ffffff" stroke-width="22" stroke-linecap="round" stroke-dasharray="${Math.max(0.1, ring * 653)} 653" transform="rotate(-90 171 150)"/>
        </svg>
        <div style="position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center">
          <div style="font-size:50px;font-weight:700;letter-spacing:-2.4px;font-variant-numeric:tabular-nums">${steps.toLocaleString("de-DE")}</div>
          <div style="font-size:15px;font-weight:500;opacity:.8">Schritte</div>
        </div>
      </div>
      <div style="margin-top:18px;background:#fff;border-radius:30px;padding:22px;height:250px;display:flex;flex-direction:column">
        <div style="font-size:17px;font-weight:600">Diese Woche</div>
        <div style="flex:1;display:flex;gap:11px;align-items:flex-end;margin-top:14px;min-height:0">${bars}</div>
      </div>
      <div style="margin-top:18px;background:#fff;border-radius:30px;padding:20px 22px;display:flex;justify-content:space-between;align-items:center">
        <div><div style="font-size:17px;font-weight:600">Abendrunde</div><div style="font-size:14px;font-weight:500;color:#7b819b;margin-top:2px">3,2 km am Fluss</div></div>
        <div style="background:${accent};color:#fff;font-size:15px;font-weight:600;border-radius:18px;padding:11px 18px">Los</div>
      </div>
    </div>`;
  };

  const phone = await kit.phone({ height: 4.1, color: "#23252e", screen });
  stage.add(phone);

  const pill = (icon, tint, title, text) => `<div style="position:absolute;inset:0;display:flex;align-items:center;gap:24px;padding:0 34px;color:${ink}">
    <div style="width:92px;height:92px;border-radius:28px;background:${tint};display:flex;align-items:center;justify-content:center;font-size:44px;font-weight:700;color:#fff">${icon}</div>
    <div><div style="font-size:36px;font-weight:700;letter-spacing:-1px">${title}</div><div style="font-size:26px;font-weight:500;color:#7b819b;margin-top:4px">${text}</div></div></div>`;
  const cards = [
    { html: pill("7", "#ff8a4c", "7 Tage am Stück", "Dein bester Lauf"), at: [-1.35, 3.1, 0.95], delay: 1.7 },
    { html: pill("✓", "#17b890", "Ziel erreicht", "Zwei Stunden früher"), at: [1.42, 1.2, 1.1], delay: 2.05 },
  ].map(({ html, at, delay }) => {
    const card = stage.add(kit.card({ html, width: 1.72, height: 0.5, radius: 0.17, depth: 0.05 }));
    return { card, at, delay };
  });

  const reach = tall ? 0.5 : 1;
  stage.focus(phone);
  const words = tall ? ["Dein Tag.", "Dein Tempo."] : ["Dein Tag.", "Dein", "Tempo."];
  stage.html((t) => `<div data-name="Titel" style="position:absolute;${tall ? "left:0;right:0;top:8%;text-align:center" : "left:7%;top:50%;transform:translateY(-50%)"};color:${ink};font-weight:700;font-size:${tall ? width * 0.125 : height * 0.135}px;letter-spacing:-.05em;line-height:.98">
    ${words.map((word, i) => `<div style="overflow:hidden;padding:0 .06em .14em 0;margin-bottom:-.14em"><div style="transform:translateY(${(1 - spring(t, { delay: 0.35 + stagger(i, 0.1), stiffness: 120, damping: 19 })) * 115}%)">${word}</div></div>`).join("")}
  </div>`);

  stage.sound((audio) => {
    audio.whoosh(0.1, { length: 0.9 });
    audio.hit(0.75, { gain: 0.45 });
    hours.forEach((_, i) => audio.tick(1.15 + i * 0.06, { gain: 0.25, pitch: 1 + i * 0.08 }));
    audio.pop(1.75);
    audio.pop(2.1, { pitch: 1.2 });
    audio.shimmer(2.35, { gain: 0.4 });
    audio.music({ mood: "playful", bpm: 112, intensity: 0.65 });
  });

  return (t) => {
    const enter = spring(t, { stiffness: 55, damping: 12 });
    phone.position.set(0, 2.25 + (1 - enter) * -5 + Math.sin(t * 1.4) * 0.04, 0);
    phone.rotation.set(-0.05, interpolate(t, [0, duration], [-0.42, -0.2], ease.soft) + (1 - enter) * 3.4, 0.035);
    cards.forEach(({ card, at: [x, y, z], delay }, i) => {
      const out = spring(t, { delay, stiffness: 140, damping: 14 });
      card.visible = t > delay;
      card.position.set(x * reach * (0.35 + 0.65 * out), y + Math.sin(t * 1.5 + i * 2) * 0.05, 0.25 + (z - 0.25) * out);
      card.rotation.set(-0.03, -0.24 + i * 0.1, i ? -0.03 : 0.04);
      card.scale.setScalar(clamp(out, 0.001, 1.2));
    });
    stage.camera.orbit({
      angle: interpolate(t, [0, duration], [5, -5], ease.soft),
      height: 2.5,
      distance: interpolate(t, [0, duration], tall ? [15.4, 14.4] : [10.2, 9.1], ease.soft),
      target: [0, 2.2, 0],
      shift: tall ? [0, -0.12] : [0.18, 0],
    });
  };
}
