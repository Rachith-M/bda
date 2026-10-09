import * as THREE from "three";

/** Locally authored, screen-filtered finishes. No animated noise or unresolved glitter. */
export function machinedMetal(color: string, roughness = .38, graphite = false) {
  const material = new THREE.MeshPhysicalMaterial({
    color, metalness: graphite ? .58 : .88, roughness,
    clearcoat: graphite ? .18 : .35, clearcoatRoughness: .3,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = shader => {
    shader.vertexShader = "varying vec3 vMachinedPoint;\n" + shader.vertexShader;
    shader.vertexShader = shader.vertexShader.replace("#include <begin_vertex>",
      "#include <begin_vertex>\nvMachinedPoint=position;");
    shader.fragmentShader = "varying vec3 vMachinedPoint;\n" + shader.fragmentShader;
    shader.fragmentShader = shader.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>
      float brushPhase=(vMachinedPoint.x+vMachinedPoint.z*.19)*230.;
      float brush=sin(brushPhase)/(1.+pow(fwidth(brushPhase),2.));
      float millPhase=length(vMachinedPoint.xy)*48.;
      float mill=sin(millPhase)/(1.+pow(fwidth(millPhase),2.));
      diffuseColor.rgb*=1.+brush*.025+mill*.012;`);
    shader.fragmentShader = shader.fragmentShader.replace("#include <roughnessmap_fragment>",
      "#include <roughnessmap_fragment>\nroughnessFactor=clamp(roughnessFactor+brush*.025+mill*.014,.28,.7);");
  };
  material.customProgramCacheKey = () => "aerostat-machined-v1";
  return material;
}
