export const VIEW_WIDTH = 640;
export const VIEW_HEIGHT = 840;

interface Palette {
  skyTop: string;
  skyLow: string;
  haze: string;
  far: string;
  mid: string;
  near: string;
  riverTop: string;
  riverLow: string;
  bank: string;
}

const DAY: Palette = { skyTop: '#6fb1ea', skyLow: '#dcecf7', haze: 'rgba(255, 246, 226, 0.75)', far: '#a9bfd4', mid: '#7f9bb8', near: '#587792', riverTop: '#8fa9a0', riverLow: '#5d7f7c', bank: '#3f6a4c' };
const NIGHT: Palette = { skyTop: '#05081a', skyLow: '#2a2350', haze: 'rgba(255, 140, 90, 0.28)', far: '#141a36', mid: '#0e1430', near: '#080d22', riverTop: '#0a1230', riverLow: '#040818', bank: '#050a14' };
const HORIZON = 470;
const LIGHTS = ['#ffd58a', '#fff1c9', '#8fd0ff', '#ff9fb4', '#b8f5d0'];

function seeded(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) % 4294967296;
    return state / 4294967296;
  };
}

function windows(context: CanvasRenderingContext2D, x: number, top: number, width: number, height: number, random: () => number, density: number): void {
  for (let row = top + 5; row < top + height - 4; row += 6) {
    for (let column = x + 3; column < x + width - 3; column += 5) {
      if (random() > density) continue;
      context.fillStyle = LIGHTS[Math.floor(random() * 2)] ?? '#ffd58a';
      context.globalAlpha = 0.45 + random() * 0.55;
      context.fillRect(column, row, 2.4, 3);
    }
  }
  context.globalAlpha = 1;
}

function block(context: CanvasRenderingContext2D, x: number, width: number, height: number, color: string, night: boolean, random: () => number, density: number): void {
  context.fillStyle = color;
  context.fillRect(x, HORIZON - height, width, height);
  if (night) windows(context, x, HORIZON - height, width, height, random, density);
  else {
    context.fillStyle = 'rgba(255, 255, 255, 0.16)';
    context.fillRect(x, HORIZON - height, width * 0.35, height);
  }
}

function row(context: CanvasRenderingContext2D, color: string, night: boolean, random: () => number, low: number, high: number, density: number): void {
  let x = -10;
  while (x < VIEW_WIDTH) {
    const width = 16 + random() * 34;
    block(context, x, width, low + random() * (high - low), color, night, random, density);
    x += width + random() * 6;
  }
}

function bitexco(context: CanvasRenderingContext2D, x: number, palette: Palette, night: boolean, random: () => number): void {
  const base = HORIZON;
  const top = base - 300;
  context.beginPath();
  context.moveTo(x - 30, base);
  context.bezierCurveTo(x - 40, base - 150, x - 30, top + 60, x - 4, top);
  context.lineTo(x + 6, top);
  context.bezierCurveTo(x + 34, top + 70, x + 40, base - 150, x + 30, base);
  context.closePath();
  context.fillStyle = night ? '#101a3e' : '#6f93b6';
  context.fill();
  context.save();
  context.clip();
  if (night) windows(context, x - 40, top, 80, 300, random, 0.5);
  context.fillStyle = night ? 'rgba(120, 190, 255, 0.35)' : 'rgba(255, 255, 255, 0.3)';
  context.fillRect(x - 6, top, 5, 300);
  context.restore();
  context.fillStyle = night ? '#1c2a5c' : '#55748f';
  context.beginPath();
  context.ellipse(x + 44, top + 86, 26, 5, 0, 0, Math.PI * 2);
  context.fill();
  context.fillRect(x + 20, top + 86, 26, 4);
  context.strokeStyle = night ? '#ff5a6e' : palette.near;
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x + 1, top);
  context.lineTo(x + 1, top - 34);
  context.stroke();
  if (night) {
    context.fillStyle = '#ff3b4f';
    context.beginPath();
    context.arc(x + 1, top - 34, 3, 0, Math.PI * 2);
    context.fill();
  }
}

function landmark(context: CanvasRenderingContext2D, x: number, night: boolean, random: () => number): void {
  const steps: [number, number][] = [[46, 150], [36, 215], [26, 268], [16, 308], [8, 336]];
  for (const [width, height] of steps) {
    context.fillStyle = night ? '#0f1738' : '#8aa5c0';
    context.fillRect(x - width / 2, HORIZON - height, width, height);
    if (night) windows(context, x - width / 2, HORIZON - height, width, height, random, 0.42);
  }
  context.strokeStyle = night ? '#ffe9a8' : '#6f8aa5';
  context.lineWidth = 2;
  context.beginPath();
  context.moveTo(x, HORIZON - 336);
  context.lineTo(x, HORIZON - 378);
  context.stroke();
}

function taper(context: CanvasRenderingContext2D, x: number, night: boolean, random: () => number): void {
  context.beginPath();
  context.moveTo(x - 24, HORIZON);
  context.lineTo(x - 18, HORIZON - 236);
  context.lineTo(x + 6, HORIZON - 252);
  context.lineTo(x + 22, HORIZON - 228);
  context.lineTo(x + 26, HORIZON);
  context.closePath();
  context.fillStyle = night ? '#121c44' : '#7896b4';
  context.fill();
  context.save();
  context.clip();
  if (night) windows(context, x - 26, HORIZON - 252, 54, 252, random, 0.55);
  context.restore();
}

function bridge(context: CanvasRenderingContext2D, night: boolean): void {
  const deck = HORIZON + 26;
  const pylonX = 196;
  context.strokeStyle = night ? '#3a4a86' : '#d9dee6';
  context.lineWidth = 5;
  context.beginPath();
  context.moveTo(-10, deck + 6);
  context.lineTo(430, deck - 6);
  context.stroke();
  const top: [number, number] = [pylonX + 44, deck - 150];
  const hues = ['#ff4d6d', '#ffb347', '#ffe66d', '#5ce1a8', '#4dabf7', '#b197fc'];
  for (let cable = 0; cable < 14; cable += 1) {
    context.strokeStyle = night ? (hues[cable % hues.length] ?? '#ffffff') : 'rgba(240, 244, 250, 0.9)';
    context.lineWidth = night ? 1.6 : 1;
    context.beginPath();
    context.moveTo(top[0], top[1] + cable * 4);
    context.lineTo(pylonX - 150 + cable * 26 + (cable > 6 ? 40 : 0), deck - 1);
    context.stroke();
  }
  context.strokeStyle = night ? '#ffd58a' : '#f1f3f6';
  context.lineWidth = 9;
  context.beginPath();
  context.moveTo(pylonX, deck + 4);
  context.lineTo(top[0], top[1]);
  context.stroke();
  for (let pier = 20; pier < 430; pier += 82) {
    context.fillStyle = night ? '#1a2350' : '#b9c1cc';
    context.fillRect(pier, deck, 7, 26);
  }
}

function river(context: CanvasRenderingContext2D, palette: Palette, night: boolean, random: () => number): void {
  const water = context.createLinearGradient(0, HORIZON, 0, VIEW_HEIGHT);
  water.addColorStop(0, palette.riverTop);
  water.addColorStop(1, palette.riverLow);
  context.fillStyle = water;
  context.fillRect(0, HORIZON, VIEW_WIDTH, VIEW_HEIGHT - HORIZON);
  for (let streak = 0; streak < (night ? 150 : 70); streak += 1) {
    const x = random() * VIEW_WIDTH;
    const y = HORIZON + 4 + random() * random() * 250;
    context.fillStyle = night ? (LIGHTS[Math.floor(random() * LIGHTS.length)] ?? '#ffffff') : 'rgba(255, 255, 255, 0.55)';
    context.globalAlpha = night ? 0.18 + random() * 0.4 : 0.15 + random() * 0.2;
    context.fillRect(x, y, night ? 2 : 14 + random() * 30, night ? 10 + random() * 46 : 1.4);
  }
  context.globalAlpha = 1;
  context.fillStyle = palette.bank;
  context.beginPath();
  context.moveTo(0, VIEW_HEIGHT);
  context.lineTo(0, VIEW_HEIGHT - 120);
  context.quadraticCurveTo(VIEW_WIDTH * 0.5, VIEW_HEIGHT - 190, VIEW_WIDTH, VIEW_HEIGHT - 90);
  context.lineTo(VIEW_WIDTH, VIEW_HEIGHT);
  context.closePath();
  context.fill();
  for (let lamp = 0; lamp < 26; lamp += 1) {
    const x = (lamp / 25) * VIEW_WIDTH;
    const y = VIEW_HEIGHT - 122 - Math.sin((lamp / 25) * Math.PI) * 46 + (lamp / 25) * 30;
    context.fillStyle = night ? '#ffcf7a' : '#2f5a3e';
    context.beginPath();
    context.arc(x, y, night ? 2.4 : 7, 0, Math.PI * 2);
    context.fill();
  }
}

export function paintSkyline(context: CanvasRenderingContext2D, night: boolean): void {
  const palette = night ? NIGHT : DAY;
  const random = seeded(night ? 11 : 7);
  const sky = context.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, palette.skyTop);
  sky.addColorStop(1, palette.skyLow);
  context.fillStyle = sky;
  context.fillRect(0, 0, VIEW_WIDTH, HORIZON);
  const glow = context.createRadialGradient(VIEW_WIDTH * 0.45, HORIZON, 0, VIEW_WIDTH * 0.45, HORIZON, 420);
  glow.addColorStop(0, palette.haze);
  glow.addColorStop(1, 'rgba(0, 0, 0, 0)');
  context.fillStyle = glow;
  context.fillRect(0, 0, VIEW_WIDTH, HORIZON);
  if (night) {
    for (let star = 0; star < 60; star += 1) {
      context.fillStyle = `rgba(255, 255, 255, ${0.2 + random() * 0.5})`;
      context.fillRect(random() * VIEW_WIDTH, random() * 260, 1.4, 1.4);
    }
  } else {
    for (let cloud = 0; cloud < 7; cloud += 1) {
      const x = random() * VIEW_WIDTH;
      const y = 60 + random() * 200;
      const fade = context.createRadialGradient(x, y, 0, x, y, 90 + random() * 60);
      fade.addColorStop(0, 'rgba(255, 255, 255, 0.85)');
      fade.addColorStop(1, 'rgba(255, 255, 255, 0)');
      context.fillStyle = fade;
      context.fillRect(x - 160, y - 60, 320, 120);
    }
  }
  row(context, palette.far, night, random, 30, 90, 0.2);
  landmark(context, 560, night, random);
  row(context, palette.mid, night, random, 50, 150, 0.32);
  taper(context, 400, night, random);
  bitexco(context, 300, palette, night, random);
  row(context, palette.near, night, random, 30, 110, 0.4);
  river(context, palette, night, random);
  bridge(context, night);
}
