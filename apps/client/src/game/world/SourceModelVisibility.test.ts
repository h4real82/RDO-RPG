import{Group,Mesh,BoxGeometry,MeshBasicMaterial}from'three';import{expect,it}from'vitest';import{applySourceModelVisibility}from'./SourceModelVisibility';
it('keeps final-render models and excludes only source-annotated proxy groups',()=>{
 const root=new Group(),visible=new Group(),proxy=new Group(),unknown=new Group();visible.userData.rdo_model_render_mask=253;proxy.userData.rdo_model_render_mask=226;proxy.add(new Mesh(new BoxGeometry(),new MeshBasicMaterial()));root.add(visible,proxy,unknown);
 expect(applySourceModelVisibility(root)).toBe(1);expect(visible.visible).toBe(true);expect(proxy.visible).toBe(false);expect(unknown.visible).toBe(true);expect(proxy.children).toHaveLength(1);
 expect(root.clone(true).children[1].visible).toBe(false);expect(proxy.userData.rdo_model_render_mask).toBe(226);
});
it('does not infer model visibility from a CPV shader, model name or invalid mask',()=>{
 const root=new Group();for(const value of[undefined,'226',-1,256,2.5]){const n=new Group();n.name='model1__lod_hi__test';n.userData.rdo_model_render_mask=value;root.add(n);}expect(applySourceModelVisibility(root)).toBe(0);expect(root.children.every(n=>n.visible)).toBe(true);
});
it('never revives a model that another source rule already hid',()=>{const root=new Group(),hidden=new Group();hidden.userData.rdo_model_render_mask=253;hidden.visible=false;root.add(hidden);applySourceModelVisibility(root);expect(hidden.visible).toBe(false);});
