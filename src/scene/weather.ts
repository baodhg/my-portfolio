import { Box3, CanvasTexture, Matrix3, Matrix4, Mesh, PlaneGeometry, SRGBColorSpace, ShaderMaterial, TextureLoader, Vector2, Vector3 } from 'three';
import type { Camera, Object3D, Texture } from 'three';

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
const LONGITUDE = (80 * Math.PI) / 180;
const LATITUDE = new Vector2((-45 * Math.PI) / 180, (45 * Math.PI) / 180);
const GAZE = new Vector2((-19 * Math.PI) / 180, (-4 * Math.PI) / 180);
const RAIN_WIDTH = 512;
const RAIN_HEIGHT = 672;
const STREAKS = 110;
const BEADS = 46;
const BEHIND = 0.02;
const CLOSENESS = 0.16;

const VERTEX = `
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 world = modelMatrix * vec4(position, 1.0);
  vWorld = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;
const FRAGMENT = `
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D rainMap;
uniform float night;
uniform vec3 forward;
uniform vec3 side;
uniform vec3 centre;
uniform float closeness;
uniform mat3 turn;
uniform float longitude;
uniform vec2 latitude;
varying vec3 vWorld;
varying vec2 vUv;
void main() {
  vec3 eye = centre + (cameraPosition - centre) * closeness;
  vec3 ray = normalize(vWorld - eye);
  vec3 local = turn * vec3(dot(ray, side), ray.y, dot(ray, forward));
  float around = atan(local.x, max(local.z, 0.0001));
  float lift = asin(clamp(local.y, -1.0, 1.0));
  vec2 at = vec2(0.5 + around / (2.0 * longitude), (lift - latitude.x) / (latitude.y - latitude.x));
  at = clamp(at, 0.002, 0.998);
  vec3 view = mix(texture2D(dayMap, at).rgb, texture2D(nightMap, at).rgb, night);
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
  const uniforms = {
    dayMap: { value: viewOf('day.jpg') },
    nightMap: { value: viewOf('night.jpg') },
    rainMap: { value: rainMap },
    night: { value: 0 },
    forward: { value: forward },
    centre: { value: centre },
    closeness: { value: CLOSENESS },
    turn: { value: new Matrix3() },
    side: { value: side },
    longitude: { value: LONGITUDE },
    latitude: { value: LATITUDE },
  };
  const view = new Mesh(new PlaneGeometry(sideways ? size.z : size.x, size.y), new ShaderMaterial({ uniforms, vertexShader: VERTEX, fragmentShader: FRAGMENT, toneMapped: false }));
  view.position.copy(centre).addScaledVector(forward, BEHIND);
  view.rotation.y = Math.atan2(-forward.x, -forward.z);
  room.add(view);
  const streaks: Streak[] = Array.from({ length: STREAKS }, () => ({ x: Math.random() * RAIN_WIDTH, offset: Math.random() * RAIN_HEIGHT, speed: 520 + Math.random() * 360, length: 26 + Math.random() * 38 }));
  const beads: Bead[] = Array.from({ length: BEADS }, () => ({ x: Math.random() * RAIN_WIDTH, y: Math.random() * RAIN_HEIGHT, radius: 1.6 + Math.random() * 3.2, slide: Math.random() < 0.22 ? 14 + Math.random() * 30 : 0 }));
  let clock = 0;
  let aimed = false;

  return {
    update(deltaSeconds, night, camera) {
      uniforms.night.value = night;
      if (!aimed) {
        const ray = centre.clone().sub(camera.position).normalize();
        const around = Math.atan2(ray.dot(side), ray.dot(forward));
        const lift = Math.asin(ray.y);
        const turn = new Matrix4().makeRotationY(GAZE.x).multiply(new Matrix4().makeRotationX(lift - GAZE.y)).multiply(new Matrix4().makeRotationY(-around));
        uniforms.turn.value.setFromMatrix4(turn);
        aimed = true;
      }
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
