// Ember Coast Grand Prix — particles and skid marks.
// One job: everything the car leaves behind or throws up: tyre smoke
// when it drifts, dust off the road, sparks on the wall, and the skid
// marks that stay on the asphalt so a corner shows its history.

export function createParticles() {
  return {
    puffs: [],
    sparks: [],
    marks: [],
  };
}

export function emitSmoke(fx, x, y, vx, vy, dark) {
  fx.puffs.push({
    x,
    y,
    vx: vx * 0.25 + (Math.random() - 0.5) * 40,
    vy: vy * 0.25 + (Math.random() - 0.5) * 40,
    r: 7 + Math.random() * 7,
    life: 0.55 + Math.random() * 0.35,
    maxLife: 0.9,
    dark: !!dark,
  });
  if (fx.puffs.length > 320) fx.puffs.splice(0, fx.puffs.length - 320);
}

export function emitSparks(fx, x, y, nx, ny) {
  for (let i = 0; i < 7; i++) {
    const a = Math.atan2(ny, nx) + (Math.random() - 0.5) * 2.2;
    const sp = 120 + Math.random() * 260;
    fx.sparks.push({
      x,
      y,
      vx: Math.cos(a) * sp,
      vy: Math.sin(a) * sp,
      life: 0.25 + Math.random() * 0.25,
      maxLife: 0.5,
    });
  }
  if (fx.sparks.length > 200) fx.sparks.splice(0, fx.sparks.length - 200);
}

export function addSkidMark(fx, x1, y1, x2, y2) {
  fx.marks.push({ x1, y1, x2, y2, life: 9 });
  if (fx.marks.length > 900) fx.marks.splice(0, fx.marks.length - 900);
}

export function stepParticles(fx, dt) {
  for (const p of fx.puffs) {
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= 1 - 2.4 * dt;
    p.vy *= 1 - 2.4 * dt;
    p.r += 26 * dt;
    p.life -= dt;
  }
  fx.puffs = fx.puffs.filter((p) => p.life > 0);
  for (const s of fx.sparks) {
    s.x += s.vx * dt;
    s.y += s.vy * dt;
    s.vy += 300 * dt;
    s.life -= dt;
  }
  fx.sparks = fx.sparks.filter((s) => s.life > 0);
  for (const m of fx.marks) m.life -= dt;
  fx.marks = fx.marks.filter((m) => m.life > 0);
}

export function drawParticles(ctx, fx) {
  // Skid marks first: they lie on the asphalt under everything else.
  ctx.lineCap = 'round';
  for (const m of fx.marks) {
    ctx.strokeStyle = `rgba(20, 16, 14, ${Math.min(0.5, m.life / 9) * 0.9})`;
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(m.x1, m.y1);
    ctx.lineTo(m.x2, m.y2);
    ctx.stroke();
  }
  for (const p of fx.puffs) {
    const a = Math.max(0, (p.life / p.maxLife) * (p.dark ? 0.5 : 0.34));
    ctx.fillStyle = p.dark ? `rgba(70, 60, 50, ${a})` : `rgba(235, 230, 225, ${a})`;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const s of fx.sparks) {
    const a = Math.max(0, s.life / s.maxLife);
    ctx.fillStyle = `rgba(255, ${Math.floor(170 + 60 * a)}, 60, ${a})`;
    ctx.fillRect(s.x - 1.5, s.y - 1.5, 3, 3);
  }
}
