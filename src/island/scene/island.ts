import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clog, type Occasion, occasions } from './calendar';
import { toon } from './toon';
import type { Waypoint } from './shelter';
import { wardrobe } from './wardrobe';

/**
 * Halloween week (scene/calendar.ts): the campfire burns green, a witch's fire, its flames, its
 * light and its embers (life.ts). Core, flames, and the light it throws.
 */
export const GREEN_FIRE = occasions.has('halloween') ? { core: '#d8ff9c', flame: '#46e06a', light: '#5cff7a', embers: ['#c8ff8a', '#46e06a'] } : null;

export interface LightMarker {
  position: THREE.Vector3; // world
  color: THREE.Color;
  radius: number;
  intensity: number;
  flicker: number;
  day: boolean;
  halo: boolean; // false: just the light, no glow sprite
}

export interface CanopyMarker {
  position: THREE.Vector3;
  radius: number;
  palette: string;
  squash: number;
  owner?: string; // id of the named thing this canopy belongs to (e.g. "blossom")
  tree: number; // canopies of the same tree share this
}

export interface Emitter {
  kind: 'smoke' | 'embers' | 'petals' | 'sparkle' | 'brew';
  position: THREE.Vector3;
  owner?: string; // id of the named thing it belongs to (e.g. "hut", for its chimney)
}

/** A roof's eave, where icicles hang on a freezing day: they run along its local x, centred on it. */
export interface Eave {
  matrix: THREE.Matrix4; // world
  length: number;
}

export interface IslandInfo {
  extent: [number, number, number, number]; // min x, min y(north), max x, max y — Blender coords
  cell: number;
}

/**
 * The island as exported from Blender (tools/models), with its markers resolved:
 * named things you can click, lights, canopies, particle emitters, eaves, animated parts and clips.
 */
export class Island {
  readonly root: THREE.Group;
  readonly terrain: THREE.Mesh;
  readonly named = new Map<string, THREE.Object3D>();
  readonly lights: LightMarker[] = [];
  readonly canopies: CanopyMarker[] = [];
  readonly emitters: Emitter[] = [];
  readonly eaves: Eave[] = [];
  /** The ways indoors out of the rain (layout.py SHELTER), by name, in order. */
  readonly routes = new Map<string, Waypoint[]>();
  /** Keyframed clips from Blender: "<id>_idle" loops, others play on demand (e.g. "george_pet"). */
  readonly clips: THREE.AnimationClip[];
  readonly shore: THREE.Texture;
  readonly info: IslandInfo;

  private constructor(root: THREE.Group, clips: THREE.AnimationClip[], shore: THREE.Texture, info: IslandInfo) {
    this.root = root;
    this.clips = clips;
    this.shore = shore;
    this.info = info;
    // the special days' things (tools/models/holidays.py): only today's stay, lights and all
    // ("!sinterklaas": everywhere but that day), and in the clog only what's in it today
    const off: THREE.Object3D[] = [];
    root.traverse((o) => {
      const tag = o.userData.holiday as string | undefined;
      if (tag && occasions.has(tag.replace('!', '') as Occasion) === tag.startsWith('!')) off.push(o);
      if (o.userData.clog && o.userData.clog !== clog) off.push(o);
    });
    for (const o of off) o.removeFromParent();
    root.updateMatrixWorld(true);

    let terrain: THREE.Mesh | undefined;
    root.traverse((o) => {
      const x = o.userData;
      // an id on several things (Vincent surfing, and his board) is the one it's named after: the
      // order they come in is up to Blender's exporter
      if (x.id && (!this.named.has(x.id) || o.name === x.id)) this.named.set(x.id, o);
      if (x.light) {
        this.lights.push({
          position: o.getWorldPosition(new THREE.Vector3()),
          color: new THREE.Color(GREEN_FIRE && ownerId(o) === 'campfire' ? GREEN_FIRE.light : x.color),
          radius: x.radius,
          intensity: x.intensity,
          flicker: x.flicker,
          day: Boolean(x.day),
          halo: x.halo !== 0,
        });
      }
      if (x.canopy) {
        this.canopies.push({
          position: o.getWorldPosition(new THREE.Vector3()),
          radius: x.canopy,
          palette: x.palette,
          squash: x.squash ?? 1,
          owner: ownerId(o),
          tree: o.parent?.id ?? o.id,
        });
      }
      if (x.emit) this.emitters.push({ kind: x.emit, position: o.getWorldPosition(new THREE.Vector3()), owner: ownerId(o) });
      if (x.route) {
        const route = this.routes.get(x.route) ?? [];
        route[x.step] = { at: o.getWorldPosition(new THREE.Vector3()), fixed: Boolean(x.fixed) };
        this.routes.set(x.route, route);
      }
      if (x.icicles) this.eaves.push({ matrix: o.matrixWorld.clone(), length: x.icicles });
      if (x.terrain) terrain = o as THREE.Mesh;
      if (x.wear && !(o as THREE.Mesh).isMesh) wardrobe.adopt(o);

      if ((o as THREE.Mesh).isMesh) {
        const mesh = o as THREE.Mesh;
        const src = mesh.material as THREE.MeshStandardMaterial;
        const glow = src.name.startsWith('glow_');
        mesh.material = wardrobe.adopt(o) ?? toon(src.color, { glow, vertexColors: Boolean(x.terrain) || src.name === 'terrain' });
        if (src.name === 'terrain') terrain = mesh;
        mesh.castShadow = !glow;
        mesh.receiveShadow = true;
      }
    });
    // thin things (bunting) would only shadow themselves: they still cast, but take none
    root.traverse((o) => {
      if (!o.userData.unshaded) return;
      o.traverse((m) => {
        if ((m as THREE.Mesh).isMesh) m.receiveShadow = false;
      });
    });
    if (!terrain) throw new Error('island.glb has no terrain');
    this.terrain = terrain;
    (terrain.material as THREE.MeshToonMaterial).color.set(0xffffff);
    if (GREEN_FIRE) {
      for (let i = 0; i < 3; i++) {
        this.part('campfire', `flame${i}`)?.traverse((m) => {
          if ((m as THREE.Mesh).isMesh) (m as THREE.Mesh).material = toon(new THREE.Color(i ? GREEN_FIRE.flame : GREEN_FIRE.core), { glow: true });
        });
      }
    }
    terrain.castShadow = true;
  }

  static async load(base = '/models/'): Promise<Island> {
    const [gltf, shore, info] = await Promise.all([
      new GLTFLoader().loadAsync(`${base}island.glb?v=${__MODELS__}`),
      new THREE.TextureLoader().loadAsync(`${base}shore.png?v=${__MODELS__}`),
      fetch(`${base}island.json?v=${__MODELS__}`).then((r) => r.json() as Promise<IslandInfo>),
    ]);
    shore.magFilter = THREE.LinearFilter;
    shore.colorSpace = THREE.NoColorSpace;
    return new Island(gltf.scene, gltf.animations, shore, info);
  }

  get(id: string) {
    return this.named.get(id);
  }

  /** A child part by name (e.g. "flag", "arm_strum", "wing_l"). */
  part(id: string, name: string) {
    return this.get(id)?.getObjectByName(name);
  }

  /** World position of a named thing (its foot). */
  positionOf(id: string) {
    return this.get(id)?.getWorldPosition(new THREE.Vector3());
  }
}

function ownerId(o: THREE.Object3D): string | undefined {
  for (let p: THREE.Object3D | null = o; p; p = p.parent) if (p.userData.id) return p.userData.id;
  return undefined;
}
