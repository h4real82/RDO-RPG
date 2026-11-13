import type{Object3D}from'three';

/** Match CodeWalker's RenderIsModelFinalRender preview rule using an audited
 * native model mask, never a shader name or guessed proxy geometry. */
export function applySourceModelVisibility(root:Object3D):number{
 let count=0;root.traverse(node=>{const mask=node.userData.rdo_model_render_mask;
  if(typeof mask!=='number'||!Number.isInteger(mask)||mask<0||mask>255||(mask&1)!==0)return;
  if(node.visible)count++;node.visible=false;node.userData.rdo_preview_visibility_rule='source-model-mask-bit0-CodeWalker-preview';
 });return count;
}
