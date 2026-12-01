import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

type Point3 = [x: number, y: number, z: number];
type Finish = THREE.MeshStandardMaterial;

function satin(color: string, roughness = .76, metalness = 0) {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness });
}

function finishes() {
  return {
    cream: satin('#eee0ba'),
    trim: satin('#fbefd3'),
    oak: satin('#a57246'),
    brass: satin('#d5a653', .36, .22),
    pine: satin('#345e49'),
    sage: satin('#829e69'),
    linen: satin('#bdd39c', .92),
    glass: satin('#365d55', .36),
    terracotta: satin('#b97d57'),
    soil: satin('#45392d'),
  };
}
type Finishes = ReturnType<typeof finishes>;

function box(group: THREE.Group, finish: Finish, size: Point3, at: Point3, radius = .035) {
  const mesh = new THREE.Mesh(new RoundedBoxGeometry(...size, 2, radius), finish);
  mesh.position.set(...at);
  group.add(mesh);
  return mesh;
}

function round(
  group: THREE.Group, finish: Finish, top: number, bottom: number, height: number, at: Point3,
) {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(top, bottom, height, 32), finish);
  mesh.position.set(...at);
  group.add(mesh);
  return mesh;
}

function ring(group: THREE.Group, finish: Finish, radius: number, tube: number, at: Point3) {
  const mesh = new THREE.Mesh(new THREE.TorusGeometry(radius, tube, 12, 40), finish);
  mesh.position.set(...at);
  group.add(mesh);
  return mesh;
}

function windowFrame(group: THREE.Group, f: Finishes, x: number, y: number, z: number, width: number, height: number) {
  box(group, f.trim, [width + .055, height + .055, .035], [x, y, z], .019);
  box(group, f.glass, [width, height, .018], [x, y, z + .02], .014);
  box(group, f.cream, [.018, height, .022], [x, y, z + .031], .007);
  box(group, f.cream, [width, .018, .022], [x, y, z + .031], .007);
}

function door(group: THREE.Group, f: Finishes, x: number, y: number, z: number) {
  box(group, f.trim, [.3, .45, .05], [x, y, z], .025);
  box(group, f.pine, [.238, .397, .032], [x, y - .006, z + .029], .022);
  box(group, f.sage, [.14, .145, .015], [x, y + .067, z + .048], .016);
  round(group, f.brass, .022, .022, .025, [x + .071, y - .03, z + .058]).rotation.x = Math.PI / 2;
  box(group, f.oak, [.35, .055, .15], [x, y - .21, z + .055], .015);
}

function cottage(f: Finishes) {
  const model = new THREE.Group();
  const front = .375;
  const outline = new THREE.Shape();
  outline.moveTo(-.57, .08);
  outline.lineTo(.57, .08);
  outline.lineTo(.57, .841);
  outline.lineTo(0, 1.326);
  outline.lineTo(-.57, .841);
  outline.closePath();
  const walls = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, {
    depth: .72,
    bevelThickness: .018,
    bevelSize: .016,
    bevelSegments: 2,
  }), f.cream);
  walls.position.z = -.36;
  model.add(walls);
  box(model, f.oak, [1.22, .105, .81], [0, .067, 0], .026);
  box(model, f.oak, [.15, .4, .16], [.37, 1.13, -.21], .025);
  box(model, f.terracotta, [.19, .055, .2], [.37, 1.357, -.21], .016);
  for (const side of [-1, 1]) {
    const slope = -.71 * side;
    const panel = box(model, f.pine, [.865, .095, .88], [.308 * side, 1.104, .006], .025);
    panel.rotation.z = slope;
    for (const z of [-.27, -.06, .15, .36]) {
      const batten = box(model, f.sage, [.78, .026, .025], [.298 * side, 1.149, z], .009);
      batten.rotation.z = slope;
    }
  }
  box(model, f.pine, [.095, .07, .91], [0, 1.381, .006], .029);
  door(model, f, 0, .326, front);
  windowFrame(model, f, -.357, .535, front, .19, .244);
  windowFrame(model, f, .357, .535, front, .19, .244);
  ring(model, f.trim, .088, .02, [0, 1.066, front + .02]);
  round(model, f.glass, .077, .077, .02, [0, 1.066, front + .014]).rotation.x = Math.PI / 2;
  return model;
}

function houseKey(f: Finishes) {
  const model = new THREE.Group();
  ring(model, f.brass, .251, .071, [-.44, 0, 0]);
  ring(model, f.cream, .252, .012, [-.44, 0, .065]);
  box(model, f.brass, [.95, .151, .12], [.28, 0, 0], .034);
  box(model, f.brass, [.146, .23, .145], [-.163, 0, 0]);
  box(model, f.brass, [.135, .23, .128], [.52, -.079, 0], .022);
  box(model, f.brass, [.153, .315, .128], [.682, -.1, 0], .023);
  box(model, f.oak, [.52, .022, .014], [.275, .014, .067], .007);
  model.rotation.z = .64;
  return model;
}

function apartment(f: Finishes) {
  const model = new THREE.Group();
  const front = .307;
  box(model, f.sage, [.951, 1.253, .603], [0, .72, 0]);
  box(model, f.pine, [1.045, .101, .69], [0, .068, 0], .023);
  box(model, f.trim, [1.043, .077, .695], [0, 1.358, 0], .025);
  box(model, f.pine, [.893, .054, .58], [0, 1.408, 0], .023);
  box(model, f.cream, [.196, .137, .2], [.233, 1.482, -.135], .023);
  box(model, f.terracotta, [.228, .045, .232], [.233, 1.568, -.135], .017);
  for (const y of [.651, .998]) {
    windowFrame(model, f, -.238, y, front, .22, .222);
    windowFrame(model, f, .238, y, front, .22, .222);
    box(model, f.trim, [.961, .022, .041], [0, y - .155, front], .009);
  }
  door(model, f, -.2, .294, front);
  windowFrame(model, f, .239, .308, front, .221, .225);
  const side = new THREE.Group();
  windowFrame(side, f, 0, .998, 0, .16, .22);
  side.rotation.y = -Math.PI / 2;
  side.position.x = -.478;
  model.add(side);
  return model;
}

function sofa(f: Finishes) {
  const model = new THREE.Group();
  box(model, f.pine, [1.47, .169, .681], [0, .209, 0], .055);
  box(model, f.sage, [1.39, .593, .171], [0, .529, -.264], .079);
  for (const x of [-.587, .587]) {
    for (const z of [-.247, .245]) {
      round(model, f.oak, .049, .038, .12, [x, .086, z]);
    }
  }
  for (const x of [-.638, .638]) {
    box(model, f.sage, [.194, .348, .713], [x, .427, .009], .074);
  }
  for (const x of [-.268, .268]) {
    box(model, f.linen, [.527, .144, .517], [x, .351, .083], .056);
    const back = box(model, f.linen, [.525, .416, .115], [x, .557, -.155], .054);
    back.rotation.x = -.12;
  }
  const cushion = box(model, f.terracotta, [.265, .251, .105], [-.313, .529, -.009], .049);
  cushion.rotation.set(-.16, -.19, .24);
  return model;
}

function lamp(f: Finishes) {
  const model = new THREE.Group();
  round(model, f.oak, .251, .275, .07, [0, .055, 0]);
  round(model, f.brass, .206, .249, .052, [0, .109, 0]);
  round(model, f.brass, .035, .048, .918, [0, .593, 0]);
  round(model, f.brass, .076, .052, .09, [0, .961, 0]);
  round(model, f.trim, .221, .359, .41, [0, 1.15, 0]);
  ring(model, f.cream, .355, .018, [0, .949, 0]).rotation.x = Math.PI / 2;
  ring(model, f.brass, .219, .014, [0, 1.356, 0]).rotation.x = Math.PI / 2;
  round(model, f.brass, .039, .039, .037, [0, 1.379, 0]);
  return model;
}

function plant(f: Finishes) {
  const model = new THREE.Group();
  round(model, f.oak, .213, .205, .055, [0, .052, 0]);
  round(model, f.terracotta, .28, .194, .355, [0, .241, 0]);
  round(model, f.cream, .293, .28, .084, [0, .404, 0]);
  round(model, f.soil, .258, .254, .021, [0, .441, 0]);
  const leafGeometry = new THREE.SphereGeometry(1, 20, 12);
  const root = new THREE.Vector3(0, .447, 0);
  for (const [i, [x, y, z, angle]] of [
    [-.256, .739, .058, .89],
    [.239, .727, .142, -.83],
    [-.232, .995, -.065, .8],
    [.263, .969, -.028, -.88],
    [-.112, 1.177, 0, .37],
    [.116, 1.245, -.044, -.34],
  ].entries()) {
    const leaf = new THREE.Mesh(leafGeometry, i % 2 ? f.sage : f.pine);
    leaf.scale.set(.124, .216, .035);
    leaf.position.set(x, y, z);
    leaf.rotation.set(.21, i % 2 ? .26 : -.25, angle);
    model.add(leaf);

    const petiole = new THREE.Vector3(0, -.154, 0).applyEuler(leaf.rotation).add(leaf.position);
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(.011, .016, root.distanceTo(petiole), 8), f.pine);
    stem.position.copy(root).lerp(petiole, .5);
    stem.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), petiole.clone().sub(root).normalize());
    model.add(stem);
  }
  return model;
}

export function createFooterToys() {
  const f = finishes();
  return [
    { model: cottage(f), yaw: -.28 },
    { model: houseKey(f), yaw: -.19 },
    { model: apartment(f), yaw: .32 },
    { model: sofa(f), yaw: -.32 },
    { model: lamp(f), yaw: .06 },
    { model: plant(f), yaw: .22 },
  ];
}
