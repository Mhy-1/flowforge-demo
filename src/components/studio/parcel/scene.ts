import {
  AmbientLight,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  DirectionalLight,
  Group,
  LinearMipmapLinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshBasicMaterial,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  NeutralToneMapping,
  OrthographicCamera,
  PCFShadowMap,
  PerspectiveCamera,
  PlaneGeometry,
  PMREMGenerator,
  RepeatWrapping,
  Scene,
  ShaderMaterial,
  SRGBColorSpace,
  Vector3,
  WebGLRenderer,
  WebGLRenderTarget,
  type Material,
  type Object3D,
  type Texture,
} from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { drawLabel, drawTape, drawGrain, drawContact, drawCarton, LIME, type LabelText } from './textures';

export type { LabelText };

/** What the parcel shows. It mirrors the order, so the drawing can never claim more than the engine did. */
export interface ParcelState {
  /** Units that are physically inside. */
  items: number;
  closed: boolean;
  taped: boolean;
  label: LabelText | null;
  failed: boolean;
}

const BOX = { width: 2.5, height: 1.42, depth: 1.86, wall: 0.036 };
const INK = 0x17171a;
const MOST_ITEMS = 6;
const LAMPS = 3;

/** A value that moves to its target like something with weight. */
class Spring {
  velocity = 0;
  target: number;
  constructor(
    public value: number,
    private stiffness = 120,
    private damping = 18,
  ) {
    this.target = value;
  }
  step(dt: number): boolean {
    this.velocity += ((this.target - this.value) * this.stiffness - this.velocity * this.damping) * dt;
    this.value += this.velocity * dt;
    if (Math.abs(this.target - this.value) > 0.0006 || Math.abs(this.velocity) > 0.004) return true;
    this.value = this.target;
    this.velocity = 0;
    return false;
  }
  jump() {
    this.value = this.target;
    this.velocity = 0;
  }
}

/** Large soft lamps around the table. Their reflections are what make black card look expensive. */
function studioLight(): Scene {
  const room = new Scene();
  room.background = new Color(0x55565b);
  const lamp = (width: number, height: number, strength: number, at: [number, number, number]) => {
    const panel = new Mesh(
      new PlaneGeometry(width, height),
      new MeshBasicMaterial({ color: new Color(strength, strength, strength * 0.985) }),
    );
    panel.position.set(...at);
    panel.lookAt(0, 0.4, 0);
    room.add(panel);
  };
  lamp(5, 3.4, 11, [-3.4, 6.4, -2.4]);
  lamp(2.4, 6, 6, [-7, 2.4, 3.4]);
  lamp(1.2, 6, 9, [6, 3, -3.4]);
  lamp(7, 2.6, 7, [-2.5, 1.2, 8]);
  return room;
}

export class ParcelScene {
  private renderer: WebGLRenderer;
  private scene = new Scene();
  private camera = new PerspectiveCamera(23, 1, 0.1, 60);
  private parcel = new Group();
  private flaps: { pivot: Group; spring: Spring; open: number; axis: 'x' | 'z'; sign: number }[] = [];
  private cartons: { mesh: Mesh; drop: Spring; shown: boolean }[] = [];
  private tape!: Mesh<BufferGeometry, MeshPhysicalMaterial>;
  private tapeLength = new Spring(0, 60, 16);
  private label!: Mesh<PlaneGeometry, MeshPhysicalMaterial>;
  private press = new Spring(0, 260, 24);
  private slot!: Mesh<PlaneGeometry, MeshBasicMaterial>;
  private slotGlow = new Spring(0, 160, 24);
  private yaw = new Spring(0, 70, 14);
  private pitch = new Spring(0, 70, 14);
  private shake = 0;
  /** The walls as one block, then the four flaps: what stands between the lamp and the table. */
  private solids: { mesh: Object3D; half: Vector3 }[] = [];
  private shadow = { scene: new Scene(), view: new OrthographicCamera(-1, 1, 1, -1, 0, 1), target: new WebGLRenderTarget(256, 256) };
  private timers: number[] = [];
  /** When the flaps will be shut, on the page's clock. */
  private shutAt = 0;
  private frame = 0;
  private last = 0;
  private state: ParcelState = { items: 0, closed: false, taped: false, label: null, failed: false };
  private owned: { dispose(): void }[] = [];
  private calm: boolean;
  private tooSlow?: () => void;
  private slowFrames = 0;

  constructor(
    private canvas: HTMLCanvasElement,
    { calm = false, tooSlow }: { calm?: boolean; tooSlow?: () => void } = {},
  ) {
    this.calm = calm;
    this.tooSlow = tooSlow;
    this.renderer = new WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'low-power' });
    this.renderer.outputColorSpace = SRGBColorSpace;
    this.renderer.toneMapping = NeutralToneMapping;
    this.renderer.toneMappingExposure = 1.06;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = PCFShadowMap;

    const pmrem = new PMREMGenerator(this.renderer);
    const room = studioLight();
    const target = pmrem.fromScene(room, 0.035);
    this.scene.environment = target.texture;
    this.scene.environmentIntensity = 0.95;
    pmrem.dispose();
    this.owned.push(target);

    this.light();
    this.build();
    this.scene.add(this.parcel);
    this.aim();
    this.prepare();
  }

  /** Readies the graphics for the parts that appear later, so that the first carton and label do not stutter. */
  private prepare() {
    const later = [this.label, ...this.cartons.map(({ mesh }) => mesh)];
    later.forEach((mesh) => (mesh.visible = true));
    this.renderer.compile(this.scene, this.camera);
    later.forEach((mesh) => (mesh.visible = false));
  }

  private aim() {
    const turn = 0.52;
    const rise = 0.5;
    const distance = 9.5;
    this.camera.position.set(
      Math.sin(turn) * Math.cos(rise) * distance,
      Math.sin(rise) * distance + 0.55,
      Math.cos(turn) * Math.cos(rise) * distance,
    );
    this.camera.lookAt(0.14, 0.92, 0);
  }

  private light() {
    // A few lamps side by side, so that shadows inside the box have soft edges too.
    for (let i = 0; i < LAMPS; i += 1) {
      const angle = (i / LAMPS) * Math.PI * 2;
      const lamp = new DirectionalLight(0xfffdf8, 2.5 / LAMPS);
      lamp.position.set(-2 + Math.cos(angle) * 0.9, 9.6, 2.4 + Math.sin(angle) * 0.9);
      lamp.castShadow = true;
      lamp.shadow.mapSize.set(1024, 1024);
      lamp.shadow.radius = 7;
      lamp.shadow.bias = -0.0005;
      lamp.shadow.normalBias = 0.022;
      const view = lamp.shadow.camera;
      view.left = view.bottom = -3.6;
      view.right = view.top = 3.6;
      view.near = 2;
      view.far = 16;
      this.scene.add(lamp);
    }
    this.scene.add(new AmbientLight(0xffffff, 0.1));
  }

  private keep<T extends { dispose(): void }>(resource: T): T {
    this.owned.push(resource);
    return resource;
  }

  private texture(canvas: HTMLCanvasElement, color = true): CanvasTexture {
    const texture = this.keep(new CanvasTexture(canvas));
    if (color) texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    texture.minFilter = LinearMipmapLinearFilter;
    return texture;
  }

  private build() {
    const { width: w, height: h, depth: d, wall } = BOX;
    const grain = this.texture(drawGrain(), false);
    grain.wrapS = grain.wrapT = RepeatWrapping;
    grain.repeat.set(2.5, 2.5);
    const card = this.keep(
      new MeshPhysicalMaterial({
        color: INK,
        roughness: 0.5,
        bumpMap: grain,
        bumpScale: 0.3,
        sheen: 0.25,
        sheenRoughness: 0.5,
        sheenColor: new Color(0x8a8b92),
      }),
    );
    const lining = this.keep(new MeshStandardMaterial({ color: LIME, roughness: 0.86, bumpMap: grain, bumpScale: 0.2, envMapIntensity: 0.55 }));
    /** Black card with one lined face. Faces come in the order right, left, top, bottom, front, back. */
    const lined = (face: number) => Array.from({ length: 6 }, (_, i) => (i === face ? lining : card));

    const add = (parent: Object3D, geometry: BufferGeometry, material: Material | Material[], at: [number, number, number]) => {
      const mesh = new Mesh(this.keep(geometry), material);
      mesh.position.set(...at);
      mesh.castShadow = mesh.receiveShadow = true;
      parent.add(mesh);
      return mesh;
    };
    const slab = (x: number, y: number, z: number) => new RoundedBoxGeometry(x, y, z, 3, Math.min(0.016, Math.min(x, y, z) / 2.2));

    const solid = (mesh: Object3D, x: number, y: number, z: number) => this.solids.push({ mesh, half: new Vector3(x / 2, y / 2, z / 2) });

    add(this.parcel, slab(w - wall, wall, d - wall), lined(2), [0, wall / 2, 0]);
    const block = new Group();
    block.position.y = h / 2;
    this.parcel.add(block);
    solid(block, w, h, d);
    for (const side of [1, -1]) {
      add(this.parcel, slab(w, h, wall), card, [0, h / 2, side * (d / 2 - wall / 2)]);
      // Lined with a sheet: a lined face would show around the corner of the closed parcel.
      const sheet = add(this.parcel, new PlaneGeometry(w - wall * 2, h - wall), lining, [0, h / 2, side * (d / 2 - wall - 0.001)]);
      sheet.rotation.y = side > 0 ? Math.PI : 0;
      sheet.castShadow = false;
    }
    add(this.parcel, slab(wall, h, d - wall * 2), lined(1), [w / 2 - wall / 2, h / 2, 0]);
    add(this.parcel, slab(wall, h, d - wall * 2), lined(0), [-w / 2 + wall / 2, h / 2, 0]);

    // Short flaps fold first and lie a little lower than the long ones that close over them.
    const flap = (axis: 'x' | 'z', sign: number, level: number, open: number) => {
      const pivot = new Group();
      const reach = d / 2;
      if (axis === 'x') {
        pivot.position.set(0, h - wall / 2 + level, sign * (d / 2 - wall / 2));
        solid(add(pivot, slab(w - 0.012, wall, reach - 0.006), lined(3), [0, 0, -sign * (reach / 2 - wall / 2)]), w, wall, reach);
      } else {
        pivot.position.set(sign * (w / 2 - wall / 2), h - wall / 2 + level, 0);
        solid(add(pivot, slab(reach - 0.03, wall, d - wall * 2 - 0.02), lined(3), [-sign * (reach / 2 - wall / 2), 0, 0]), reach, wall, d);
      }
      this.parcel.add(pivot);
      const spring = new Spring(open, axis === 'z' ? 95 : 78, 15);
      this.flaps.push({ pivot, spring, open, axis, sign });
    };
    flap('z', 1, -wall * 0.4, 2.12);
    flap('z', -1, -wall * 0.4, 2.3);
    flap('x', -1, wall * 0.62, 2.02);
    flap('x', 1, wall * 0.62, 2.74);

    this.buildTape();
    this.buildLabel();
    this.buildCartons();
    this.buildMark();
    this.buildFloor();
  }

  /** One strip from the left side, over the seam, to the right side. It is laid by drawing more of it. */
  private buildTape() {
    const { width: w, height: h, wall } = BOX;
    const half = 0.17;
    const top = h + wall * 1.18;
    const side = w / 2 + 0.004;
    const drop = 0.46;
    const round = 0.03;
    const path: [number, number][] = [];
    const line = (x0: number, y0: number, x1: number, y1: number, steps: number) => {
      for (let i = 0; i < steps; i += 1) path.push([x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps]);
    };
    const corner = (cx: number, cy: number, from: number, to: number) => {
      for (let i = 0; i < 6; i += 1) {
        const angle = from + ((to - from) * i) / 6;
        path.push([cx + Math.cos(angle) * round, cy + Math.sin(angle) * round]);
      }
    };
    line(-side, top - drop, -side, top - round, 16);
    corner(-side + round, top - round, Math.PI, Math.PI / 2);
    line(-side + round, top, side - round, top, 96);
    corner(side - round, top - round, Math.PI / 2, 0);
    line(side, top - round, side, top - drop, 16);
    path.push([side, top - drop]);

    const positions: number[] = [];
    const uvs: number[] = [];
    const index: number[] = [];
    let travelled = 0;
    path.forEach(([x, y], i) => {
      const before = path[i - 1];
      if (before) travelled += Math.hypot(x - before[0], y - before[1]);
      positions.push(x, y, half, x, y, -half);
      uvs.push(travelled / (half * 2 * 16), 0, travelled / (half * 2 * 16), 1);
      if (i > 0) {
        const a = (i - 1) * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    });
    const geometry = this.keep(new BufferGeometry());
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(positions), 3));
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(uvs), 2));
    geometry.setIndex(index);
    geometry.computeVertexNormals();
    geometry.setDrawRange(0, 0);
    const print = this.texture(drawTape());
    print.wrapS = RepeatWrapping;
    const material = this.keep(
      new MeshPhysicalMaterial({ map: print, roughness: 0.42, clearcoat: 0.55, clearcoatRoughness: 0.3, side: 2 }),
    );
    this.tape = new Mesh(geometry, material);
    this.tape.receiveShadow = true;
    this.parcel.add(this.tape);
  }

  private buildLabel() {
    const { depth: d } = BOX;
    const size = [1.48, 1.02] as const;
    const at = [0.36, 0.68, d / 2 + 0.006] as const;
    this.label = new Mesh(
      this.keep(new PlaneGeometry(...size)),
      this.keep(new MeshPhysicalMaterial({ color: 0xffffff, roughness: 0.6, clearcoat: 0.15, clearcoatRoughness: 0.5, emissive: 0xffffff, emissiveIntensity: 0.32, transparent: true })),
    );
    this.label.material.map = this.label.material.emissiveMap = this.texture(document.createElement('canvas'));
    this.label.position.set(...at);
    this.label.receiveShadow = true;
    this.parcel.add(this.label);

    // Where the label belongs, shown only when the carrier did not send one.
    const canvas = document.createElement('canvas');
    canvas.width = 650;
    canvas.height = 460;
    const pen = canvas.getContext('2d')!;
    pen.strokeStyle = '#ff5a4d';
    pen.lineWidth = 7;
    pen.setLineDash([26, 20]);
    pen.strokeRect(8, 8, 634, 444);
    pen.setLineDash([]);
    pen.lineWidth = 9;
    pen.beginPath();
    pen.moveTo(285, 190);
    pen.lineTo(365, 270);
    pen.moveTo(365, 190);
    pen.lineTo(285, 270);
    pen.stroke();
    this.slot = new Mesh(
      this.keep(new PlaneGeometry(...size)),
      this.keep(new MeshBasicMaterial({ map: this.texture(canvas), transparent: true, opacity: 0, toneMapped: false })),
    );
    this.slot.position.set(at[0], at[1], at[2] + 0.002);
    this.parcel.add(this.slot);
  }

  /** The mark is printed in clear gloss on matte card, so it shows only where light grazes it. */
  private buildMark() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const pen = canvas.getContext('2d')!;
    pen.fillStyle = '#fff';
    pen.translate(28, 28);
    pen.scale(200 / 24, 200 / 24);
    pen.fill(new Path2D('M4 3h17l-3.2 5H8.6v3H17l-3.2 5H8.6v5H4z'));
    const mark = new Mesh(
      this.keep(new PlaneGeometry(0.62, 0.62)),
      this.keep(
        new MeshPhysicalMaterial({ color: 0x1d1d21, roughness: 0.16, clearcoat: 1, clearcoatRoughness: 0.08, alphaMap: this.texture(canvas, false), transparent: true }),
      ),
    );
    mark.position.set(BOX.width / 2 + 0.004, 0.68, 0);
    mark.rotation.y = Math.PI / 2;
    this.parcel.add(mark);
  }

  private buildCartons() {
    const print = this.texture(drawCarton());
    const paper = this.keep(new MeshStandardMaterial({ color: 0xf4f3ee, roughness: 0.7 }));
    const face = this.keep(new MeshStandardMaterial({ map: print, roughness: 0.62 }));
    const columns = 3;
    const cell = [(BOX.width - 0.22) / columns, (BOX.depth - 0.2) / 2] as const;
    const size = [cell[0] - 0.07, 1.02, cell[1] - 0.07] as const;
    const geometry = this.keep(new RoundedBoxGeometry(...size, 3, 0.022));
    const lid = this.keep(new PlaneGeometry(size[0] - 0.05, size[2] - 0.05));
    for (let i = 0; i < MOST_ITEMS; i += 1) {
      const mesh = new Mesh(geometry, paper);
      const top = new Mesh(lid, face);
      top.rotation.x = -Math.PI / 2;
      top.position.y = size[1] / 2 + 0.002;
      top.receiveShadow = true;
      mesh.add(top);
      // The back row first: it is the one a visitor can see over the front wall.
      const row = i < columns ? 0 : 1;
      mesh.position.set((i % columns) * cell[0] - cell[0], 0, (row - 0.5) * cell[1]);
      mesh.castShadow = mesh.receiveShadow = true;
      this.parcel.add(mesh);
      this.cartons.push({ mesh, drop: new Spring(2.6, 150, 19), shown: false });
    }
  }

  private buildFloor() {
    const contact = new Mesh(
      this.keep(new PlaneGeometry(5.6, 4.9)),
      this.keep(new MeshBasicMaterial({ map: this.texture(drawContact()), transparent: true, depthWrite: false, toneMapped: false })),
    );
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = -0.004;
    const size = 9.6;
    const { scene, target } = this.shadow;
    this.keep(target);
    // Shadow maps give a table lamp's soft shadow only with a dozen lamps, which is more than some
    // phones can hold in one material. The parcel is five boxes, so the shadow is worked out instead:
    // for every point on the table, the share of a wide lamp that those boxes hide.
    const shade = this.keep(
      new ShaderMaterial({
        uniforms: { solids: { value: this.solids.map(() => new Matrix4()) }, halves: { value: this.solids.map(({ half }) => half) } },
        vertexShader: `
          varying vec3 table;
          void main() {
            table = vec3(uv.x - 0.5, 0.0, 0.5 - uv.y) * ${size.toFixed(1)};
            gl_Position = vec4(position.xy, 0.0, 1.0);
          }`,
        fragmentShader: `
          #define SOLIDS ${this.solids.length}
          #define RAYS 128
          uniform mat4 solids[SOLIDS];
          uniform vec3 halves[SOLIDS];
          varying vec3 table;
          void main() {
            float hidden = 0.0;
            for (int r = 0; r < RAYS; r++) {
              float angle = float(r) * 2.399963;
              float reach = sqrt((float(r) + 0.5) / float(RAYS)) * 2.3;
              vec3 lamp = vec3(-2.0 + cos(angle) * reach, 9.6, 2.4 + sin(angle) * reach);
              for (int s = 0; s < SOLIDS; s++) {
                vec3 from = (solids[s] * vec4(table, 1.0)).xyz;
                vec3 way = 1.0 / ((solids[s] * vec4(lamp, 1.0)).xyz - from);
                vec3 a = (-halves[s] - from) * way;
                vec3 b = (halves[s] - from) * way;
                vec3 enter = min(a, b);
                vec3 leave = max(a, b);
                if (min(min(leave.x, leave.y), leave.z) > max(max(max(enter.x, enter.y), enter.z), 0.0)) {
                  hidden += 1.0;
                  break;
                }
              }
            }
            gl_FragColor = vec4(vec3(hidden / float(RAYS)), 1.0);
          }`,
        depthTest: false,
        depthWrite: false,
      }),
    );
    const sheet = new Mesh(this.keep(new PlaneGeometry(2, 2)), shade);
    sheet.frustumCulled = false;
    sheet.onBeforeRender = () =>
      this.solids.forEach(({ mesh }, i) => (shade.uniforms.solids.value[i] as Matrix4).copy(mesh.matrixWorld).invert());
    scene.add(sheet);
    const floor = new Mesh(
      this.keep(new PlaneGeometry(size, size)),
      this.keep(new MeshBasicMaterial({ color: 0x0c0c0a, alphaMap: target.texture, opacity: 0.34, transparent: true, depthWrite: false, toneMapped: false })),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.006;
    this.scene.add(contact, floor);
  }

  /** Moves to a new state. Things happen in the order a packer would do them. */
  set(next: ParcelState) {
    const before = this.state;
    this.state = next;
    this.timers.forEach(clearTimeout);
    this.timers = [];
    const later = (delay: number, act: () => void) => {
      if (this.calm || delay <= 0) act();
      else this.timers.push(window.setTimeout(() => { act(); this.wake(); }, delay));
    };

    const items = Math.min(next.items, MOST_ITEMS);
    let clock = 0;
    this.cartons.forEach((carton, i) => {
      const wanted = i < items;
      if (wanted === carton.shown) return;
      if (!wanted) {
        carton.shown = false;
        carton.mesh.visible = false;
        carton.drop.value = carton.drop.target = 2.6;
        return;
      }
      const place = () => {
        carton.shown = carton.mesh.visible = true;
        carton.drop.target = 0;
      };
      if (before.closed && next.closed) {
        // The lid is already shut. A carton may not fall through it.
        place();
        carton.drop.jump();
        return;
      }
      later(clock, place);
      clock += 85;
    });
    const packed = clock ? clock + 300 : 0;

    const closing = next.closed && !before.closed;
    const opening = before.closed && !next.closed;
    this.flaps.forEach((flap) => {
      // The long flaps lie on top: last to close, first to open.
      const short = flap.axis === 'z';
      const delay = closing ? packed + (short ? 0 : flap.sign < 0 ? 170 : 260) : opening && short ? 190 : 0;
      later(delay, () => (flap.spring.target = next.closed ? 0 : flap.open));
    });
    const now = performance.now();
    if (closing) this.shutAt = now + packed + 620;
    const shut = next.closed ? Math.max(0, this.shutAt - now) : 0;

    // Tape and label are judged by what is on the parcel, not by the last order given: a new state
    // may arrive while they are still on their way, and it has just cancelled them.
    if (!next.taped) {
      this.tapeLength.target = 0;
      this.tapeLength.jump();
    } else if (this.tapeLength.target !== 1) later(shut, () => (this.tapeLength.target = 1));

    if (next.label) {
      const same = before.label && JSON.stringify(before.label) === JSON.stringify(next.label);
      if (!same) this.print(next.label);
      if (!this.label.visible) {
        this.press.value = 0;
        later(shut + 260, () => {
          this.label.visible = true;
          this.press.target = 1;
        });
      }
    } else {
      this.label.visible = false;
      this.press.target = this.press.value = 0;
    }

    this.slotGlow.target = next.failed ? 1 : 0;
    if (next.failed && !before.failed && !this.calm) this.shake = 1;
    if (this.calm) this.settle();
    this.wake();
  }

  private print(text: LabelText) {
    const material = this.label.material;
    material.map?.dispose();
    const texture: Texture = new CanvasTexture(drawLabel(text));
    texture.colorSpace = SRGBColorSpace;
    texture.anisotropy = 8;
    material.map = material.emissiveMap = texture;
  }

  /** Turns the parcel. Letting go brings it back, so the label always ends up facing the visitor. */
  turn(yaw: number, pitch: number) {
    this.yaw.target = yaw;
    this.pitch.target = Math.max(-0.22, Math.min(0.3, pitch));
    if (this.calm) this.settle();
    this.wake();
  }

  /** A small lean toward the pointer. Whoever asked for less motion gets none that they did not start. */
  lean(x: number, y: number) {
    if (!this.calm) this.turn(x * 0.3, y * 0.12);
  }

  private springs(): Spring[] {
    return [...this.flaps.map(({ spring }) => spring), ...this.cartons.map(({ drop }) => drop), this.tapeLength, this.press, this.slotGlow, this.yaw, this.pitch];
  }

  private settle() {
    this.springs().forEach((spring) => spring.jump());
    this.shake = 0;
  }

  private wake() {
    if (this.frame) return;
    this.last = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Draws only while something moves. A parcel at rest costs nothing. */
  private tick = (now: number) => {
    this.frame = 0;
    const took = now - this.last;
    const dt = Math.min(0.032, took / 1000);
    this.last = now;
    this.slowFrames = took > 110 ? this.slowFrames + 1 : 0;
    if (this.slowFrames > 5) return this.tooSlow?.();
    let moving = false;
    for (let part = 0; part < 2; part += 1) for (const spring of this.springs()) moving = spring.step(dt / 2) || moving;
    if (this.shake > 0) {
      this.shake = Math.max(0, this.shake - dt * 2.1);
      moving = true;
    }
    this.draw(now);
    if (moving) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(now = 0) {
    for (const { pivot, spring, axis, sign } of this.flaps) {
      if (axis === 'x') pivot.rotation.x = sign * spring.value;
      else pivot.rotation.z = -sign * spring.value;
    }
    for (const { mesh, drop } of this.cartons) mesh.position.y = 0.55 + drop.value;
    const index = this.tape.geometry.getIndex()!;
    this.tape.geometry.setDrawRange(0, Math.round((index.count / 6) * Math.max(0, Math.min(1, this.tapeLength.value))) * 6);
    const pressed = this.press.value;
    this.label.scale.setScalar(1 + (1 - pressed) * 0.35);
    this.label.position.z = BOX.depth / 2 + 0.006 + (1 - pressed) * 0.5;
    this.label.material.opacity = Math.max(0, Math.min(1, pressed * 1.6));
    this.slot.material.opacity = Math.max(0, this.slotGlow.value);
    const wobble = this.shake * this.shake * Math.sin(now / 26) * 0.045;
    this.parcel.rotation.set(this.pitch.value, this.yaw.value + wobble, wobble * 0.5);
    this.parcel.updateMatrixWorld();
    this.renderer.setRenderTarget(this.shadow.target);
    this.renderer.render(this.shadow.scene, this.shadow.view);
    this.renderer.setRenderTarget(null);
    this.renderer.render(this.scene, this.camera);
  }

  resize(width: number, height: number, density: number) {
    if (!width || !height) return;
    this.renderer.setPixelRatio(Math.min(density, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;
    // Room for the open flaps, whatever the shape of the space.
    this.camera.fov = MathUtils.radToDeg(2 * Math.atan(Math.max(2.28, 2.42 / this.camera.aspect) / this.camera.position.length()));
    this.camera.updateProjectionMatrix();
    this.draw();
  }

  dispose() {
    cancelAnimationFrame(this.frame);
    this.timers.forEach(clearTimeout);
    this.label.material.map?.dispose();
    this.owned.forEach((resource) => resource.dispose());
    this.renderer.dispose();
    this.renderer.forceContextLoss();
  }
}
