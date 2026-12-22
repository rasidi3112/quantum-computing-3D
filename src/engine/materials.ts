import { Color, MeshPhysicalMaterial, MeshStandardMaterial, Vector2 } from 'three';
import { normalFromHeight, roughnessVariation, scratchHeight } from './textures';

/** Pustaka material fisik; warna logam memakai reflektansi terukur pada sudut tegak lurus. */
export function createMaterials() {
  const scratches = normalFromHeight(scratchHeight(512, 520, 21), 512, 1.1);
  const smudges = roughnessVariation(256, 5, 0.84, 1);

  const metal = (name: string, color: number, roughness: number, detail = 0): MeshStandardMaterial => {
    const material = new MeshStandardMaterial({ name, color: new Color(color), metalness: 1, roughness });
    if (detail > 0) {
      material.normalMap = scratches;
      material.normalScale = new Vector2(detail, detail);
      material.roughnessMap = smudges;
    }
    return material;
  };

  // Permukaan bubut: kilau memanjang tegak lurus terhadap serat melingkar.
  const goldPlate = new MeshPhysicalMaterial({
    name: 'emas-pelat',
    color: new Color(0xf9c983),
    metalness: 1,
    roughness: 0.3,
    anisotropy: 0.55,
    normalMap: scratches,
    normalScale: new Vector2(0.1, 0.1),
    roughnessMap: smudges,
  });

  return {
    goldPlate,
    gold: metal('emas', 0xf9c983, 0.24, 0.06),
    goldBright: metal('emas-kilap', 0xffd28c, 0.16),
    copper: metal('tembaga', 0xf0a883, 0.3, 0.08),
    steel: metal('baja', 0xc3c5c8, 0.27, 0.07),
    steelTube: metal('baja-pipa', 0xb9bcc0, 0.32),
    steelSatin: metal('baja-satin', 0xb4b8bd, 0.4),
    coax: metal('koaksial', 0xd2d0cb, 0.22),
    niobium: metal('niobium-titanium', 0x8d9096, 0.3),
    aluminium: metal('aluminium', 0xdfe1e4, 0.38, 0.08),
    silver: metal('perak', 0xf2efe9, 0.34, 0.12),
    shield: metal('pelindung-magnet', 0x7f8286, 0.42, 0.1),
    darkSteel: metal('baja-gelap', 0x4a4d52, 0.36, 0.05),
    black: new MeshStandardMaterial({ name: 'anodis-hitam', color: 0x15171a, metalness: 0.55, roughness: 0.46 }),
    carbon: new MeshPhysicalMaterial({ name: 'serat-karbon', color: 0x101113, metalness: 0.1, roughness: 0.42, clearcoat: 0.6, clearcoatRoughness: 0.2 }),
    rubber: new MeshStandardMaterial({ name: 'karet', color: 0x17191c, metalness: 0, roughness: 0.62 }),
    cableBlue: new MeshStandardMaterial({ name: 'kabel-biru', color: 0x1c4f86, metalness: 0, roughness: 0.45 }),
    ceramic: new MeshStandardMaterial({ name: 'keramik', color: 0xe9e6df, metalness: 0, roughness: 0.5 }),
  };
}

export type Materials = ReturnType<typeof createMaterials>;
