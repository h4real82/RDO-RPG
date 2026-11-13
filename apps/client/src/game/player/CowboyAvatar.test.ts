import{Bone,Box3,BoxGeometry,Group,Mesh,MeshStandardMaterial,Vector3}from'three';
import{expect,it,vi}from'vitest';
import{CowboyAvatar}from'./CowboyAvatar';
const model=()=>{const g=new Group();const m=new Mesh(new BoxGeometry(2,4,1),new MeshStandardMaterial());m.position.y=1;g.add(m);return g;};
it('normalizes a local source model to grounded human size and follows movement without altering the player',async()=>{
 const a=new CowboyAvatar(async()=>model());await a.ready;const p={x:3,y:7,z:2};a.setPosition(p);a.root.updateMatrixWorld(true);const b=new Box3().setFromObject(a.root);
 expect(b.min.y).toBeCloseTo(7,4);expect(b.max.y-b.min.y).toBeCloseTo(1.8,2);expect(p).toEqual({x:3,y:7,z:2});
 for(let i=1;i<30;i++)a.update({x:3+i*.03,y:7,z:2},.03);
 expect(Math.sin(a.root.rotation.y)).toBeGreaterThan(.98);expect(a.state.sourceLoaded).toBe(true);expect(a.state.motion).toBe('walk');a.dispose();
});
it('retains a visible cowboy silhouette if the source cannot load',async()=>{
 const a=new CowboyAvatar(async()=>{throw new Error('offline');});await a.ready;
 expect(a.root.getObjectByName('cowboy-hat')).toBeDefined();expect(a.state.sourceLoaded).toBe(false);expect(a.state.error).toContain('offline');a.dispose();
});
it('disposes a source that finishes after the avatar has been removed',async()=>{
 let finish!:(g:Group)=>void;const a=new CowboyAvatar(()=>new Promise(r=>finish=r));a.dispose();const g=model(),m=g.children[0]as Mesh,spy=vi.spyOn(m.geometry,'dispose');finish(g);await a.ready;expect(spy).toHaveBeenCalledTimes(1);expect(a.root.children).toHaveLength(0);
});
it('lowers a horizontal rig arm into a relaxed pose',async()=>{
 const g=model(),shoulder=new Bone(),arm=new Bone(),forearm=new Bone(),hand=new Bone();arm.name='mixamorigLeftArm';forearm.name='mixamorigLeftForeArm';hand.name='mixamorigLeftHand';shoulder.add(arm);arm.add(forearm);forearm.add(hand);forearm.position.x=1;hand.position.x=1;g.add(shoulder);
 const a=new CowboyAvatar(async()=>g);await a.ready;a.root.updateMatrixWorld(true);const delta=forearm.getWorldPosition(new Vector3()).sub(arm.getWorldPosition(new Vector3())).normalize();expect(delta.y).toBeLessThan(-.9);a.dispose();
});
