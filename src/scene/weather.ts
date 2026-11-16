import { Box3, CanvasTexture, ImageLoader, Mesh, PlaneGeometry, SRGBColorSpace, ShaderMaterial, Texture, Vector2, Vector3 } from 'three';
import type { Camera, Object3D } from 'three';

import view from '../../assets/view.json' with { type: 'json' };
import { browserTraits, fitWidth, viewWidthLimit } from '../loading/memoryBudget.ts';
import { CARS, createTraffic } from './traffic.ts';

export interface Weather {
  update(deltaSeconds: number, night: number, camera: Camera): void;
}

interface Streak {
  x: number;
  offset: number;
  speed: number;
  length: number;
}

interface Bead {
  x: number;
  y: number;
  radius: number;
  slide: number;
}

const GLASS_NODE = 'window_glass';
const VIEW_BASE = `${import.meta.env.BASE_URL}view/`;
const DEGREE = Math.PI / 180;
const LONGITUDE = view.longitudeDegrees * DEGREE;
const LATITUDE = new Vector2((view.latitudeDegrees[0] ?? -45) * DEGREE, (view.latitudeDegrees[1] ?? 45) * DEGREE);
const DEPTH = new Vector3(view.depth.far, view.depth.mid, view.depth.near);
const GAZE = new Vector2(-19 * DEGREE, -5 * DEGREE);
const SPAN = new Vector2(46 * DEGREE, 40 * DEGREE);
const PARALLAX = new Vector2(0.25, 0.2);
const DAY_HAZE = new Vector3(0.74, 0.8, 0.86);
const NIGHT_HAZE = new Vector3(0.03, 0.04, 0.08);
const RAIN_WIDTH = 512;
const RAIN_HEIGHT = 448;
const STREAKS = 54;
const BEADS = 22;
const BEHIND = 0.02;

const VERTEX = `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}`;
const FRAGMENT = `
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D dayMid;
uniform sampler2D nightMid;
uniform sampler2D dayNear;
uniform sampler2D nightNear;
uniform sampler2D rainMap;
uniform float night;
uniform vec2 gaze;
uniform vec2 span;
uniform vec2 shift;
uniform vec3 depth;
uniform float longitude;
uniform vec2 latitude;
uniform vec3 dayHaze;
uniform vec3 nightHaze;
uniform vec4 carAt[CARS];
uniform vec4 carTone[CARS];
uniform vec2 carKind[CARS];
varying vec2 vUv;

vec3 place(vec2 angle) {
  vec2 at = vec2(0.5 + angle.x / (2.0 * longitude), (angle.y - latitude.x) / (latitude.y - latitude.x));
  vec2 margin = min(at, 1.0 - at);
  return vec3(clamp(at, 0.002, 0.998), smoothstep(0.0, 0.04, min(margin.x, margin.y)));
}

vec4 sheet(sampler2D day, sampler2D dusk, vec3 at) {
  return mix(texture2D(day, at.xy), texture2D(dusk, at.xy), night) * at.z;
}

void main() {
  vec2 base = gaze + (vUv - 0.5) * span;
  vec3 farAt = place(base + shift * depth.x);
  vec3 view = mix(texture2D(dayMap, farAt.xy).rgb, texture2D(nightMap, farAt.xy).rgb, night);
  view = mix(mix(dayHaze, nightHaze, night), view, farAt.z);
  vec4 mid = sheet(dayMid, nightMid, place(base + shift * depth.y));
  vec4 near = sheet(dayNear, nightNear, place(base + shift * depth.z));
  view = view * (1.0 - mid.a) + mid.rgb;
  view = view * (1.0 - near.a) + near.rgb;
  vec3 open = vec3((1.0 - mid.a) * (1.0 - near.a), 1.0 - near.a, 1.0);
  vec3 lamps = vec3(0.0);
  for (int index = 0; index < CARS; index++) {
    float wide = carTone[index].a;
    int tier = int(carKind[index].x);
    vec2 reach = carAt[index].zw;
    float len = length(reach);
    vec2 offset = base + shift * depth[tier] - carAt[index].xy;
    if (wide <= 0.0 || dot(offset, offset) > max(len * len * 90.0, 0.0006)) continue;
    float seen = open[tier] * farAt.z;
    vec2 along = reach / len;
    float a = dot(offset, along);
    float c = dot(offset, vec2(-along.y, along.x));
    float wake = carKind[index].y;
    float trail = wake * (1.0 - smoothstep(len, len * 8.0, -a)) * step(len * 0.6, -a) * (1.0 - smoothstep(wide * 0.3, wide * (0.6 - a / len * 0.35), abs(c)));
    view = mix(view, mix(vec3(0.78, 0.84, 0.84), vec3(0.16, 0.18, 0.22), night), trail * 0.45 * seen);
    float shade = (1.0 - smoothstep(len * 0.8, len * 1.05, abs(a))) * (1.0 - smoothstep(wide * 0.7, wide * 1.2, abs(c + wide * 0.45)));
    view = mix(view, view * 0.45, shade * seen * (1.0 - wake) * (1.0 - night));
    float nose = mix(1.0, (1.0 - 0.85 * smoothstep(len * 0.1, len, a)) * (1.0 - 0.3 * smoothstep(len * 0.5, len, -a)), wake);
    float body = (1.0 - smoothstep(len * 0.82, len, abs(a))) * (1.0 - smoothstep(wide * 0.7 * nose, wide * nose, abs(c)));
    float cabin = (1.0 - smoothstep(len * mix(0.38, 0.22, wake), len * mix(0.54, 0.34, wake), abs(a + len * 0.1))) * (1.0 - smoothstep(wide * mix(0.45, 0.28, wake), wide * mix(0.72, 0.46, wake), abs(c)));
    vec3 paint = mix(carTone[index].rgb, mix(vec3(0.03, 0.04, 0.05), vec3(0.62, 0.7, 0.78), wake), cabin);
    paint *= 0.78 + 0.22 * smoothstep(-wide, wide, c);
    view = mix(view, paint * mix(1.0, 0.07, night), body * seen);
    vec2 front = offset - reach * 1.2;
    vec2 rear = offset + reach;
    float glow = max(wide, 0.002);
    lamps += seen * (vec3(1.0, 0.93, 0.8) * 1.6 * exp(-dot(front, front) / (glow * glow * 2.5)) + (1.0 - wake) * vec3(1.0, 0.05, 0.03) * exp(-dot(rear, rear) / (glow * glow * 1.2)));
  }
  view += lamps * night;
  vec4 rain = texture2D(rainMap, vUv);
  view = mix(view, rain.rgb, rain.a * night);
  gl_FragColor = vec4(view, 1.0);
  #include <colorspace_fragment>
}`;

function shrunk(image: HTMLImageElement, maxWidth: number): HTMLImageElement | HTMLCanvasElement {
  const size = fitWidth(image.naturalWidth, image.naturalHeight, maxWidth);
  if (size.width === image.naturalWidth) return image;
  const canvas = document.createElement('canvas');
  canvas.width = size.width;
  canvas.height = size.height;
  const context = canvas.getContext('2d');
  if (!context) return image;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, size.width, size.height);
  return canvas;
}

function viewOf(file: string, layered = false, maxWidth = Number.POSITIVE_INFINITY): Texture {
  const texture = new Texture();
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
  texture.premultiplyAlpha = layered;
  new ImageLoader().load(`${VIEW_BASE}${file}`, (image) => {
    texture.image = shrunk(image, maxWidth);
    texture.needsUpdate = true;
  });
  return texture;
}

export function createWeather(room: Object3D, named: (node: Object3D) => string, focus: Vector3): Weather | null {
  const pane = new Box3();
  room.traverse((node) => {
    if (node instanceof Mesh && named(node).startsWith(GLASS_NODE)) pane.expandByObject(node);
  });
  if (pane.isEmpty()) return null;
  const size = pane.getSize(new Vector3());
  const centre = pane.getCenter(new Vector3());
  const sideways = size.x < size.z;
  const out = sideways ? Math.sign(centre.x - focus.x) || 1 : Math.sign(centre.z - focus.z) || -1;
  const forward = sideways ? new Vector3(out, 0, 0) : new Vector3(0, 0, out);
  const side = new Vector3().crossVectors(forward, new Vector3(0, 1, 0));
  const canvas = document.createElement('canvas');
  canvas.width = RAIN_WIDTH;
  canvas.height = RAIN_HEIGHT;
  const context = canvas.getContext('2d');
  if (!context) return null;
  const rainMap = new CanvasTexture(canvas);
  const viewWidth = viewWidthLimit(browserTraits());
  rainMap.colorSpace = SRGBColorSpace;
  const traffic = createTraffic();
  const uniforms = {
    carAt: { value: traffic.at },
    carTone: { value: traffic.tone },
    carKind: { value: traffic.kind },
    dayMid: { value: viewOf('day-mid.webp', true, viewWidth) },
    nightMid: { value: viewOf('night-mid.webp', true, viewWidth) },
    dayNear: { value: viewOf('day-near.webp', true, viewWidth) },
    nightNear: { value: viewOf('night-near.webp', true, viewWidth) },
    depth: { value: DEPTH },
    dayMap: { value: viewOf('day.jpg', false, viewWidth) },
    nightMap: { value: viewOf('night.jpg', false, viewWidth) },
    rainMap: { value: rainMap },
    night: { value: 0 },
    gaze: { value: GAZE },
    span: { value: SPAN },
    shift: { value: new Vector2() },
    longitude: { value: LONGITUDE },
    latitude: { value: LATITUDE },
    dayHaze: { value: DAY_HAZE },
    nightHaze: { value: NIGHT_HAZE },
  };
  const view = new Mesh(new PlaneGeometry(sideways ? size.z : size.x, size.y), new ShaderMaterial({ uniforms, defines: { CARS }, vertexShader: VERTEX, fragmentShader: FRAGMENT, toneMapped: false }));
  view.position.copy(centre).addScaledVector(forward, BEHIND);
  view.rotation.y = Math.atan2(-forward.x, -forward.z);
  room.add(view);
  const streaks: Streak[] = Array.from({ length: STREAKS }, () => ({ x: Math.random() * RAIN_WIDTH, offset: Math.random() * RAIN_HEIGHT, speed: 520 + Math.random() * 360, length: 26 + Math.random() * 38 }));
  const beads: Bead[] = Array.from({ length: BEADS }, () => ({ x: Math.random() * RAIN_WIDTH, y: Math.random() * RAIN_HEIGHT, radius: 1.6 + Math.random() * 3.2, slide: Math.random() < 0.22 ? 14 + Math.random() * 30 : 0 }));
  let clock = 0;
  let elapsed = 0;
  let home: Vector2 | null = null;
  const ray = new Vector3();
  const angles = new Vector2();

  return {
    update(deltaSeconds, night, camera) {
      uniforms.night.value = night;
      ray.copy(centre).sub(camera.position).normalize();
      angles.set(Math.atan2(ray.dot(side), Math.max(ray.dot(forward), 0.05)), Math.asin(Math.min(1, Math.max(-1, ray.y))));
      home ??= angles.clone();
      uniforms.shift.value.copy(angles).sub(home).multiply(PARALLAX);
      elapsed += deltaSeconds;
      traffic.update(elapsed);
      if (night < 0.01) return;
      clock += deltaSeconds;
      context.clearRect(0, 0, RAIN_WIDTH, RAIN_HEIGHT);
      context.lineCap = 'round';
      context.strokeStyle = 'rgba(200, 220, 255, 0.26)';
      context.lineWidth = 1.1;
      context.beginPath();
      for (const streak of streaks) {
        const y = ((streak.offset + clock * streak.speed) % (RAIN_HEIGHT + streak.length)) - streak.length;
        context.moveTo(streak.x, y);
        context.lineTo(streak.x - streak.length * 0.12, y + streak.length);
      }
      context.stroke();
      for (const bead of beads) {
        const y = (bead.y + clock * bead.slide) % RAIN_HEIGHT;
        if (bead.slide > 0) {
          context.strokeStyle = 'rgba(220, 235, 255, 0.16)';
          context.lineWidth = bead.radius * 0.9;
          context.beginPath();
          context.moveTo(bead.x, y - 34);
          context.lineTo(bead.x, y);
          context.stroke();
        }
        context.fillStyle = 'rgba(235, 244, 255, 0.28)';
        context.beginPath();
        context.arc(bead.x, y, bead.radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255, 190, 110, 0.4)';
        context.beginPath();
        context.arc(bead.x + bead.radius * 0.3, y - bead.radius * 0.3, bead.radius * 0.4, 0, Math.PI * 2);
        context.fill();
      }
      rainMap.needsUpdate = true;
    },
  };
}
