import * as THREE from 'three';
import { createFooterToys } from './footer-toys';

export interface FooterToyScene {
  drop: () => void;
  setReducedMotion: (reduced: boolean) => void;
  dispose: () => void;
}

const gravity = 2600;
const bounce = .3;
const clamp = THREE.MathUtils.clamp;

type Point = { x: number; y: number };
type Body = Point & {
  vx: number;
  vy: number;
  angle: number;
  angularVelocity: number;
  halfWidth: number;
  halfHeight: number;
  live: boolean;
  onFloor: boolean;
};
type World = { width: number; height: number; floor: number };
type Toy = {
  body: Body;
  object: THREE.Group;
  size: THREE.Vector3;
  shadow: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>;
  dropAt: number;
};

function makeShadowTexture() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 64;
  const context = canvas.getContext('2d');
  if (context) {
    const gradient = context.createRadialGradient(32, 32, 2, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(2, 18, 12, .5)');
    gradient.addColorStop(1, 'rgba(2, 18, 12, 0)');
    context.fillStyle = gradient;
    context.fillRect(0, 0, 64, 64);
  }
  return new THREE.CanvasTexture(canvas);
}

function floorHeight(body: Body, world: World) {
  // A tilted model rests on its lower edge while it springs back upright.
  return world.floor + body.halfHeight * Math.abs(Math.cos(body.angle))
    + body.halfWidth * Math.abs(Math.sin(body.angle));
}

function contain(body: Body, world: World) {
  const wall = body.halfWidth * 1.07;
  if (body.x < wall || body.x > world.width - wall) {
    body.x = clamp(body.x, wall, world.width - wall);
    body.vx *= -bounce;
  }
  body.y = Math.max(body.y, floorHeight(body, world));
}

function stepBodies(toys: Toy[], world: World, dt: number, held: Toy | undefined, hand: Point) {
  for (const toy of toys) {
    const body = toy.body;
    if (!body.live) continue;

    if (toy === held) {
      const x = clamp(hand.x, body.halfWidth, world.width - body.halfWidth);
      const y = clamp(hand.y, floorHeight(body, world), world.height - body.halfHeight * .5);
      body.vx = (x - body.x) * 18;
      body.vy = (y - body.y) * 18;
      body.angularVelocity += (-body.vx * .00025 - body.angularVelocity) * 4 * dt;
    } else {
      body.vy -= gravity * dt;
    }
    body.x += body.vx * dt;
    body.y += body.vy * dt;
    body.angle += body.angularVelocity * dt;
    body.angularVelocity *= 1 - .8 * dt;
    body.onFloor = body.y <= floorHeight(body, world);
    if (body.onFloor) {
      body.vy = Math.max(0, -body.vy * bounce);
      if (body.vy < 60) body.vy = 0;
      body.vx *= 1 - 4 * dt;
      const tilt = Math.atan2(Math.sin(body.angle), Math.cos(body.angle));
      body.angularVelocity += -tilt * 44 * dt;
      body.angularVelocity *= 1 - 6 * dt;
    }
    contain(body, world);
  }

  // Keep the row of toys from piling up as they land or are pushed together.
  for (let i = 0; i < toys.length; i++) {
    const a = toys[i].body;
    if (!a.live) continue;
    for (let j = i + 1; j < toys.length; j++) {
      const b = toys[j].body;
      if (!b.live) continue;
      const dx = b.x - a.x;
      const dy = b.y - a.y;
      const minX = (a.halfWidth + b.halfWidth) * .91;
      const minY = (a.halfHeight + b.halfHeight) * .91;
      if (Math.abs(dx) >= minX || Math.abs(dy) >= minY) continue;

      // Use ellipse-space distances so a wide key and a tall lamp can sit together.
      const distance = Math.hypot(dx / minX, dy / minY);
      if (distance === 0 || distance >= 1) continue;
      const overlap = (1 / distance - 1) / 2;
      a.x -= dx * overlap;
      a.y -= dy * overlap;
      b.x += dx * overlap;
      b.y += dy * overlap;
      const length = Math.hypot(dx, dy);
      const nx = dx / length;
      const ny = dy / length;
      const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
      if (closing < 0) {
        const impulse = -(1 + bounce) * closing / 2;
        a.vx -= impulse * nx;
        a.vy -= impulse * ny;
        b.vx += impulse * nx;
        b.vy += impulse * ny;
      }
    }
  }
  for (const { body } of toys) {
    if (body.live) contain(body, world);
  }
}

export function mountFooterToyScene(
  artwork: HTMLElement,
  stage: HTMLElement,
  startReduced: boolean,
  onContextLost: () => void,
): FooterToyScene | null {
  const canvas = document.createElement('canvas');
  const context = canvas.getContext('webgl2', { alpha: true, antialias: true });
  if (!context) return null;

  const renderer = new THREE.WebGLRenderer({ canvas, context, alpha: true });
  renderer.setClearColor(0, 0);
  renderer.setPixelRatio(Math.min(1.5, window.devicePixelRatio || 1));
  stage.appendChild(canvas);

  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(0, 1, 1, 0, -2000, 2000);
  camera.position.z = 1000;
  const keyLight = new THREE.DirectionalLight('#fff0cf', 2.05);
  keyLight.position.set(-350, 650, 650);
  const fillLight = new THREE.DirectionalLight('#e1f4e2', .85);
  fillLight.position.set(440, 310, 160);
  scene.add(new THREE.HemisphereLight('#fff7df', '#627d63', 1.05), keyLight, fillLight);

  const world: World = { width: 1, height: 1, floor: 1 };
  const shadowTexture = makeShadowTexture();
  const toys = createFooterToys().map(({ model, yaw }): Toy => {
    const view = new THREE.Group();
    view.add(model);
    view.rotation.set(.14, yaw, 0);
    const bounds = new THREE.Box3().setFromObject(view, true);
    const size = bounds.getSize(new THREE.Vector3());
    view.position.copy(bounds.getCenter(new THREE.Vector3())).negate();

    const object = new THREE.Group();
    object.visible = false;
    object.add(view);
    const shadow = new THREE.Mesh(
      new THREE.PlaneGeometry(1, 1),
      new THREE.MeshBasicMaterial({ map: shadowTexture, transparent: true, depthWrite: false }),
    );
    shadow.visible = false;
    scene.add(object, shadow);

    return {
      object, size, shadow, dropAt: Infinity,
      body: {
        x: 0, y: 0, vx: 0, vy: 0, angle: 0, angularVelocity: 0,
        halfWidth: 1, halfHeight: 1, live: false, onFloor: false,
      },
    };
  });

  let unit = 1;
  let visible = false;
  let started = false;
  let reduced = startReduced;
  let frameId = 0;
  let lastFrame = 0;
  let time = 0;
  let hand: Point = { x: 0, y: 0 };
  let drag: { toy: Toy; pointerId: number; start: Point; moved: boolean } | undefined;

  const draw = () => {
    for (const { body, object, shadow } of toys) {
      object.visible = shadow.visible = body.live;
      if (!body.live) continue;
      object.position.set(body.x, body.y, 0);
      object.rotation.z = body.angle;
      object.scale.setScalar(unit);
      const lift = Math.max(0, body.y - floorHeight(body, world));
      shadow.position.set(body.x, world.floor, -900);
      shadow.scale.set(body.halfWidth * 2.2 * (1 - Math.min(.55, lift / 500)), unit * .24, 1);
      shadow.material.opacity = .85 - Math.min(.65, lift / 400);
    }
    renderer.render(scene, camera);
  };

  const rest = () => {
    toys.forEach((toy, index) => {
      const { body } = toy;
      body.live = body.onFloor = true;
      body.x = world.width * (index + .5) / toys.length;
      body.vx = body.vy = body.angle = body.angularVelocity = 0;
      body.y = floorHeight(body, world);
      toy.dropAt = Infinity;
      contain(body, world);
    });
  };

  const resize = () => {
    const width = Math.max(1, stage.clientWidth);
    const height = Math.max(1, stage.clientHeight);
    if (width === world.width && height === world.height) return;
    const previousWidth = world.width;
    world.width = width;
    world.height = height;
    unit = Math.min(150, world.width / 9.9);
    world.floor = 8 + unit * .13;
    renderer.setSize(world.width, world.height, false);
    camera.right = world.width;
    camera.top = world.height;
    camera.updateProjectionMatrix();
    for (const { body, size } of toys) {
      body.halfWidth = unit * size.x / 2;
      body.halfHeight = unit * size.y / 2;
      body.x *= world.width / previousWidth;
      if (body.onFloor) body.y = floorHeight(body, world);
      if (body.live) contain(body, world);
    }
    if (reduced) rest();
    if (visible) draw();
  };
  resize();
  const resizeObserver = new ResizeObserver(resize);
  resizeObserver.observe(stage);

  const clearDrag = () => {
    const current = drag;
    drag = undefined;
    artwork.classList.remove('is-grabbing');
    if (current && artwork.hasPointerCapture(current.pointerId)) {
      artwork.releasePointerCapture(current.pointerId);
    }
  };

  const drop = () => {
    if (reduced) return;
    started = true;
    clearDrag();
    toys.forEach((toy, index) => {
      const body = toy.body;
      toy.dropAt = time + index * .17 + Math.random() * .065;
      if (!body.live) return;
      toy.dropAt += .56;
      const lift = Math.max(body.halfHeight, world.height - body.y + body.halfHeight * 1.4);
      body.vy = 1.3 * Math.sqrt(2 * gravity * lift);
      body.angularVelocity += (Math.random() - .5) * 5;
      body.onFloor = false;
    });
  };

  const isMoving = ({ body, dropAt }: Toy) => dropAt < Infinity || (body.live && (
    !body.onFloor || Math.abs(body.vx) > 1 || Math.abs(body.vy) > 1
    || Math.abs(body.angle) > .012 || Math.abs(body.angularVelocity) > .05
  ));

  const frame = (now: number) => {
    frameId = 0;
    if (!visible || reduced || !started) return;
    const dt = Math.min(.15, (now - lastFrame) / 1000);
    lastFrame = now;
    time += dt;

    toys.forEach((toy, index) => {
      const body = toy.body;
      if (body.live && toy.dropAt < Infinity && (body.y - body.halfHeight > world.height || time > toy.dropAt + .4)) {
        body.live = false;
      }
      if (!body.live && time >= toy.dropAt) {
        const lane = (index + .5 + (Math.random() - .5) * .22) / toys.length;
        body.x = clamp(lane * world.width, body.halfWidth, world.width - body.halfWidth);
        body.y = world.height + body.halfHeight + 10 + Math.random() * 46;
        body.vx = (Math.random() - .5) * 55;
        body.vy = -65 - Math.random() * 70;
        body.angle = (Math.random() - .5) * .8;
        body.angularVelocity = (Math.random() - .5) * 2.2;
        body.live = true;
        body.onFloor = false;
        toy.dropAt = Infinity;
      }
    });

    const steps = Math.max(1, Math.ceil(dt * 150));
    for (let step = 0; step < steps; step++) stepBodies(toys, world, dt / steps, drag?.toy, hand);
    draw();
    if (drag || toys.some(isMoving)) frameId = requestAnimationFrame(frame);
  };

  const resume = () => {
    if (visible && !reduced && started && !frameId && (drag || toys.some(isMoving))) {
      lastFrame = performance.now();
      frameId = requestAnimationFrame(frame);
    }
  };

  const visibility = new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    if (!visible) {
      cancelAnimationFrame(frameId);
      frameId = 0;
      return;
    }
    if (reduced) draw();
    else if (!started && entry.intersectionRatio >= .35) drop();
    resume();
  }, { threshold: [0, .35] });
  visibility.observe(stage);

  const local = (event: PointerEvent) => {
    const rect = stage.getBoundingClientRect();
    return { x: event.clientX - rect.left, y: rect.bottom - event.clientY };
  };
  const toyAt = (point: Point) => {
    for (let index = toys.length - 1; index >= 0; index--) {
      const { body } = toys[index];
      if (!body.live) continue;
      const dx = point.x - body.x;
      const dy = point.y - body.y;
      const c = Math.cos(body.angle);
      const s = Math.sin(body.angle);
      if (Math.abs(dx * c + dy * s) < body.halfWidth && Math.abs(dy * c - dx * s) < body.halfHeight) {
        return toys[index];
      }
    }
  };
  const pointerMove = (event: PointerEvent) => {
    if (reduced || !event.isPrimary) return;
    hand = local(event);
    if (drag?.pointerId === event.pointerId) {
      if (Math.hypot(hand.x - drag.start.x, hand.y - drag.start.y) > 6) drag.moved = true;
    } else {
      artwork.classList.toggle('is-grabbable', Boolean(toyAt(hand)));
    }
  };
  const pointerLeave = () => artwork.classList.remove('is-grabbable');
  const pointerDown = (event: PointerEvent) => {
    if (reduced || event.button !== 0 || !event.isPrimary || drag) return;
    hand = local(event);
    const toy = toyAt(hand);
    if (!toy) return;
    toy.dropAt = Infinity;
    drag = { toy, pointerId: event.pointerId, start: hand, moved: false };
    artwork.setPointerCapture(event.pointerId);
    artwork.classList.add('is-grabbing');
    resume();
  };
  const pointerUp = (event: PointerEvent) => {
    if (!drag || drag.pointerId !== event.pointerId) return;
    const { toy, moved } = drag;
    clearDrag();
    if (!moved && event.type === 'pointerup') {
      toy.body.vy = 690;
      toy.body.vx += (Math.random() - .5) * 130;
      toy.body.angularVelocity += (Math.random() - .5) * 4;
      toy.body.onFloor = false;
    }
    resume();
  };
  artwork.addEventListener('pointermove', pointerMove);
  artwork.addEventListener('pointerleave', pointerLeave);
  artwork.addEventListener('pointerdown', pointerDown);
  artwork.addEventListener('pointerup', pointerUp);
  artwork.addEventListener('pointercancel', pointerUp);
  artwork.addEventListener('lostpointercapture', pointerUp);
  canvas.addEventListener('webglcontextlost', onContextLost);

  return {
    drop: () => {
      drop();
      resume();
    },
    setReducedMotion: (value) => {
      if (reduced === value) return;
      reduced = value;
      if (reduced) {
        clearDrag();
        pointerLeave();
        cancelAnimationFrame(frameId);
        frameId = 0;
        rest();
        if (visible) draw();
      } else if (visible) {
        drop();
        resume();
      } else {
        started = false;
      }
    },
    dispose: () => {
      cancelAnimationFrame(frameId);
      visibility.disconnect();
      resizeObserver.disconnect();
      clearDrag();
      pointerLeave();
      artwork.removeEventListener('pointermove', pointerMove);
      artwork.removeEventListener('pointerleave', pointerLeave);
      artwork.removeEventListener('pointerdown', pointerDown);
      artwork.removeEventListener('pointerup', pointerUp);
      artwork.removeEventListener('pointercancel', pointerUp);
      artwork.removeEventListener('lostpointercapture', pointerUp);
      canvas.removeEventListener('webglcontextlost', onContextLost);

      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      scene.traverse((object) => {
        if (!(object instanceof THREE.Mesh)) return;
        geometries.add(object.geometry);
        const meshMaterials = Array.isArray(object.material) ? object.material : [object.material];
        meshMaterials.forEach((material) => materials.add(material));
      });
      geometries.forEach((geometry) => geometry.dispose());
      materials.forEach((material) => material.dispose());
      shadowTexture.dispose();
      renderer.dispose();
      if (!context.isContextLost()) renderer.forceContextLoss();
      canvas.remove();
    },
  };
}
