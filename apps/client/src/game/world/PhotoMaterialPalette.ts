import {Mesh,MeshStandardMaterial,type Object3D} from 'three';
import config from '../../../../../data/reference/valentine/photo-material-palettes.json';

/** Use the existing PBR shader's linear albedo tint so the correction survives
 * material cloning for camera occlusion. No fullscreen filter or extra draw. */
export function applyPhotoMaterialPalette(root:Object3D,asset:string):number{
 const palette=config.palettes.find(p=>p.asset===asset);
 const porchAdjustments = config.porchAdjustments.filter(entry => entry.asset === asset);
 if (!palette && !porchAdjustments.length) return 0;
 let count=0;const seen=new Set<MeshStandardMaterial>();
 root.traverseVisible(object=>{
  if(!(object instanceof Mesh))return;
  const materials=Array.isArray(object.material)?object.material:[object.material];
  materials.forEach((material,index)=>{
   if(!(material instanceof MeshStandardMaterial)||seen.has(material)||!material.map)return;
   const data=material.userData;
   const textureName = material.map.name;
   const adjustment = porchAdjustments.find(entry => entry.material === material.name && entry.texture === textureName);
   if (adjustment) {
    if (data.rdo_porch_adjustment) return;
    seen.add(material);
    const gain = adjustment.linearGain;
    if (gain) material.color.setRGB(gain[0], gain[1], gain[2]);
    if (adjustment.opacity !== undefined) material.opacity = adjustment.opacity;
    Object.assign(data, {
     rdo_porch_adjustment: 'authored-gameplay',
     rdo_photo_palette_reference: 'photo-material-palettes.json',
    });
    count++;
    return;
   }
   if (!palette) return;
   const layeredWood=data.rdo_shader_hash==='0x77d8ab27'&&data.rdo_material_status==='source-layer0-only-preview'&&/woodplank|wallwood/i.test(textureName);
   const adaptedWall=index===1&&data.rdo_appearance_preview==='white-cpv-same-model-planar-albedo';
   if((!layeredWood&&!adaptedWall)||data.rdo_photo_palette)return;
   seen.add(material);data.rdo_photo_palette_original_color=material.color.getHexString();
   material.color.set(palette.color);
   Object.assign(data,{rdo_photo_palette:palette.color,rdo_photo_palette_provenance:'authored-gameplay',
    rdo_photo_palette_reference:'photo-material-palettes.json',
    rdo_photo_palette_limitation:'photo-guided uniform tint; native tint palette and full two-layer blend are not reconstructed'});
   count++;
  });
 });
 return count;
}
