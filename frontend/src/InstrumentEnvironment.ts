import * as THREE from "three";
import { INDIA_BOUNDS, schematicPosition } from "./atlasGeometry";
import { machinedMetal } from "./InstrumentMaterials";

function roundedPlate(width: number, height: number, radius: number) {
  const shape = new THREE.Shape(), x = -width / 2, y = -height / 2;
  shape.moveTo(x + radius, y);
  shape.lineTo(x + width - radius, y); shape.quadraticCurveTo(x + width, y, x + width, y + radius);
  shape.lineTo(x + width, y + height - radius); shape.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  shape.lineTo(x + radius, y + height); shape.quadraticCurveTo(x, y + height, x, y + height - radius);
  shape.lineTo(x, y + radius); shape.quadraticCurveTo(x, y, x + radius, y);
  return shape;
}

/** A real geometric recess: raised rim, graphite well, engraved edge and captive screws. */
export function createInstrumentBed(parent: THREE.Group, width: number, height: number) {
  const root = new THREE.Group(); parent.add(root);
  const outer = roundedPlate(width, height, .58);
  const cutout = roundedPlate(width - .36, height - .36, .43);
  outer.holes.push(new THREE.Path(cutout.getPoints(48)));
  const rimGeometry = new THREE.ExtrudeGeometry(outer, {
    depth: .15, bevelEnabled: true, bevelThickness: .035, bevelSize: .035, bevelSegments: 2, curveSegments: 10,
  });
  rimGeometry.rotateX(-Math.PI / 2);
  const rim = new THREE.Mesh(rimGeometry, machinedMetal("#566171", .4)); root.add(rim);
  const wellGeometry = new THREE.ExtrudeGeometry(roundedPlate(width - .26, height - .26, .46), {
    depth: .06, bevelEnabled: true, bevelThickness: .02, bevelSize: .025, bevelSegments: 2, curveSegments: 10,
  });
  wellGeometry.rotateX(-Math.PI / 2);
  const well = new THREE.Mesh(wellGeometry, machinedMetal("#101925", .56, true));
  well.position.y = -.07; root.add(well);

  // One batch of edge ticks; they are decorative engraving, not a quantitative scale.
  const strokes: number[] = [];
  for (let i = 0; i <= 48; i++) {
    const x = (i / 48 - .5) * (width - 1.35), length = i % 4 === 0 ? .12 : .055;
    for (const sign of [-1, 1]) strokes.push(x, .168, sign * (height / 2 - .055), x, .168, sign * (height / 2 - .055 - length));
  }
  for (let i = 0; i <= 48; i++) {
    const z = (i / 48 - .5) * (height - 1.35), length = i % 4 === 0 ? .12 : .055;
    for (const sign of [-1, 1]) strokes.push(sign * (width / 2 - .055), .168, z, sign * (width / 2 - .055 - length), .168, z);
  }
  const ticksGeometry = new THREE.BufferGeometry(); ticksGeometry.setAttribute("position", new THREE.Float32BufferAttribute(strokes, 3));
  const ticks = new THREE.LineSegments(ticksGeometry, new THREE.LineBasicMaterial({color: "#acb7c5", transparent: true, opacity: .35})); root.add(ticks);
  const fasteners = new THREE.InstancedMesh(new THREE.CylinderGeometry(.048, .048, .018, 12), machinedMetal("#212c37", .4), 4);
  const pose = new THREE.Object3D();
  for (let i = 0; i < 4; i++) {
    pose.position.set((i % 2 ? 1 : -1) * (width / 2 - .28), .17, (i < 2 ? 1 : -1) * (height / 2 - .28));
    pose.updateMatrix(); fasteners.setMatrixAt(i, pose.matrix);
  }
  root.add(fasteners);
  const slit = new THREE.Mesh(new THREE.BoxGeometry(width * .19, .014, .018),
    new THREE.MeshBasicMaterial({color: "#c1a57d", transparent: true, opacity: .5}));
  slit.position.set(width * .25, .168, height / 2 - .095); root.add(slit);
  // A soft contact footprint gives the housing weight without a shadow-map render pass.
  const contactMaterial = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false,
    uniforms: {uSize: {value: new THREE.Vector2(width, height)}},
    vertexShader: "varying vec2 vUv;void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}",
    fragmentShader: `varying vec2 vUv;uniform vec2 uSize;void main(){vec2 p=abs((vUv-.5)*(uSize+2.))-uSize*.5+.5;
      float d=length(max(p,0.))+min(max(p.x,p.y),0.)-.5;
      float a=(1.-smoothstep(-.12,.8,d))*.38;gl_FragColor=vec4(.002,.004,.008,a);}`,
  });
  const contact = new THREE.Mesh(new THREE.PlaneGeometry(width + 2, height + 2), contactMaterial);
  contact.rotation.x = -Math.PI / 2; contact.position.y = -.1; root.add(contact);
  return root; // Parent scene traversal owns all GPU resources.
}

export function createAtlasEnvironment(parent: THREE.Group) {
  const [left, top] = schematicPosition([INDIA_BOUNDS.minX, INDIA_BOUNDS.minY]);
  const [right, bottom] = schematicPosition([INDIA_BOUNDS.maxX, INDIA_BOUNDS.maxY]);
  const width = right - left + 1.15, height = bottom - top + 1.15;
  const root = createInstrumentBed(parent, width, height);
  root.position.set((left + right) / 2, -.65, (top + bottom) / 2);
  const corners = [[left - .58, top - .58], [right + .58, top - .58], [right + .58, bottom + .58], [left - .58, bottom + .58]];
  const fitPoints = corners.flatMap(([x, z]) => [new THREE.Vector3(x, -.65, z), new THREE.Vector3(x, -.46, z)]);
  return {
    fitPoints,
    update(visible: boolean, layerDepth: number, portraitBlend: number) {
      root.visible = visible;
      // The separated geographic contours always clear the instrument bed.
      root.position.y = layerDepth > 1.01 ? -layerDepth - .2 : -.65;
      fitPoints.forEach((p, i) => { p.y = root.position.y + (i % 2 ? .19 : 0); });
      root.userData.portraitBlend = portraitBlend;
    },
  };
}
