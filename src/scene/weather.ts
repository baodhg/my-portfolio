import { Box3, CanvasTexture, Mesh, PlaneGeometry, SRGBColorSpace, ShaderMaterial, TextureLoader, Vector2, Vector3 } from 'three';
import type { Camera, Object3D, Texture } from 'three';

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
const LONGITUDE = 80 * DEGREE;
const LATITUDE = new Vector2(-45 * DEGREE, 45 * DEGREE);
const GAZE = new Vector2(-19 * DEGREE, 5 * DEGREE);
const SPAN = new Vector2(46 * DEGREE, 60 * DEGREE);
const PARALLAX = new Vector2(0.25, 0.2);
const DAY_HAZE = new Vector3(0.74, 0.8, 0.86);
const NIGHT_HAZE = new Vector3(0.03, 0.04, 0.08);
const RAIN_WIDTH = 512;
const RAIN_HEIGHT = 672;
const STREAKS = 110;
const BEADS = 46;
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
uniform sampler2D rainMap;
uniform float night;
uniform vec2 gaze;
uniform vec2 span;
uniform vec2 shift;
uniform float longitude;
uniform vec2 latitude;
uniform vec3 dayHaze;
uniform vec3 nightHaze;
uniform vec4 carAt[CARS];
uniform vec4 carTone[CARS];
varying vec2 vUv;
void main() {
  vec2 angle = gaze + (vUv - 0.5) * span + shift;
  vec2 at = vec2(0.5 + angle.x / (2.0 * longitude), (angle.y - latitude.x) / (latitude.y - latitude.x));
  vec2 margin = min(at, 1.0 - at);
  float inside = smoothstep(0.0, 0.04, min(margin.x, margin.y));
  at = clamp(at, 0.002, 0.998);
  vec3 view = mix(texture2D(dayMap, at).rgb, texture2D(nightMap, at).rgb, night);
  view = mix(mix(dayHaze, nightHaze, night), view, inside);
  vec3 lamps = vec3(0.0);
  for (int index = 0; index < CARS; index++) {
    float wide = carTone[index].a;
    vec2 reach = carAt[index].zw;
    float len = length(reach);
    vec2 offset = angle - carAt[index].xy;
    if (wide <= 0.0 || dot(offset, offset) > max(len * len * 40.0, 0.0006)) continue;
    vec2 along = reach / len;
    float a = dot(offset, along);
    float c = dot(offset, vec2(-along.y, along.x));
    float body = (1.0 - smoothstep(len * 0.8, len, abs(a))) * (1.0 - smoothstep(wide * 0.7, wide, abs(c)));
    float cabin = (1.0 - smoothstep(len * 0.4, len * 0.56, abs(a + len * 0.1))) * (1.0 - smoothstep(wide * 0.5, wide * 0.78, abs(c)));
    vec3 paint = mix(carTone[index].rgb, vec3(0.03, 0.04, 0.05), cabin);
    view = mix(view, paint * mix(1.0, 0.05, night), body * inside);
    vec2 front = offset - reach * 1.15;
    vec2 rear = offset + reach;
    float glow = max(wide, 0.0028);
    lamps += inside * (vec3(1.0, 0.93, 0.8) * 1.5 * exp(-dot(front, front) / (glow * glow * 2.5)) + vec3(1.0, 0.05, 0.03) * exp(-dot(rear, rear) / (glow * glow * 1.2)));
  }
  view += lamps * night;
  vec4 rain = texture2D(rainMap, vUv);
  view = mix(view, rain.rgb, rain.a * night);
  gl_FragColor = vec4(view, 1.0);
  #include <colorspace_fragment>
}`;

function viewOf(file: string): Texture {
  const texture = new TextureLoader().load(`${VIEW_BASE}${file}`);
  texture.colorSpace = SRGBColorSpace;
  texture.anisotropy = 8;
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
  rainMap.colorSpace = SRGBColorSpace;
  const traffic = createTraffic();
  const uniforms = {
    carAt: { value: traffic.at },
    carTone: { value: traffic.tone },
    dayMap: { value: viewOf('day.jpg') },
    nightMap: { value: viewOf('night.jpg') },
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
      context.strokeStyle = 'rgba(200, 220, 255, 0.42)';
      context.lineWidth = 1.4;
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
        context.fillStyle = 'rgba(235, 244, 255, 0.5)';
        context.beginPath();
        context.arc(bead.x, y, bead.radius, 0, Math.PI * 2);
        context.fill();
        context.fillStyle = 'rgba(255, 190, 110, 0.75)';
        context.beginPath();
        context.arc(bead.x + bead.radius * 0.3, y - bead.radius * 0.3, bead.radius * 0.4, 0, Math.PI * 2);
        context.fill();
      }
      rainMap.needsUpdate = true;
    },
  };
}
