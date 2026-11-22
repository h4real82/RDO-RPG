import {expect,it,vi} from 'vitest';
import {AnimationClip,BoxGeometry,Group,Mesh,MeshStandardMaterial,Raycaster,Texture,Vector3,VectorKeyframeTrack} from 'three';
import {installRoomAppearance} from './RoomAppearance';
import { OcclusionController } from '../player/OcclusionController';
it('scopes counter atlases to their own parts and preserves generic wood bindings',async()=>{
 const interior=new Group(),support=new Group(),base=new MeshStandardMaterial();base.userData.interiorRole='wood';
 const parts=['bar-body','bar-top','table-leg'].map(name=>{const m=new Mesh(new BoxGeometry(1,1,1),base);m.name=name;interior.add(m);return m;});
 const wood=new Texture(),body=new Texture(),top=new Texture(),textures:Record<string,Texture>={wood,body,top};
 const lease=await installRoomAppearance({interior,support},{textures:{wood:{url:'wood'},counterWood:{url:'body',repeat:[.5,1],gain:2},counterTop:{url:'top',repeat:[.5,.5],offset:[.5,.5],gain:3}}},async()=>{throw new Error('unused');},async url=>textures[url]);
 const maps=parts.map(m=>(m.material as MeshStandardMaterial).map!);
 expect(maps[0].source).toBe(body.source);expect(maps[1].source).toBe(top.source);expect(maps[2].source).toBe(wood.source);
 expect(maps[1].repeat.toArray()).toEqual([.5,.5]);expect(maps[1].offset.toArray()).toEqual([.5,.5]);expect(base.map).toBeNull();
 expect((parts[1].material as MeshStandardMaterial).color.toArray()).toEqual([3,3,3]);expect(base.color.toArray()).toEqual([1,1,1]);
 lease.dispose();for(const m of parts)expect(m.material).toBe(base);
});
it('replaces visual fixtures with textured source models without touching physical support',async()=>{
 const interior=new Group(),support=new Group(),base=new MeshStandardMaterial({color:'#654321'}),floor=new Mesh(new BoxGeometry(10,.1,20),base);
 base.userData.interiorRole='floor';support.add(floor);const block=new Group();block.name='bar';interior.add(block);
 const original=new Group();original.add(new Mesh(new BoxGeometry(2,2,4),new MeshStandardMaterial()));const release=vi.fn(),texture=new Texture(),disposeTexture=vi.spyOn(texture,'dispose');
 const result=await installRoomAppearance({support,interior},{textures:{floor:{url:'floor.png',repeat:[2,3]}},models:[{url:'bar.glb',replaces:['bar'],position:{x:-3,y:0,z:1},size:{x:2,y:2,z:4}}]},async()=>({instance:original,animations:[],dispose:release}),async()=>texture);
 expect(block.visible).toBe(false);expect(original.parent?.parent).toBe(interior);expect(floor.geometry.parameters.width).toBe(10);expect(floor.material).not.toBe(base);expect(floor.material.map).toBeTruthy();expect(floor.material.color.getHexString()).toBe('ffffff');
 result.dispose();expect(release).toHaveBeenCalledTimes(1);expect(disposeTexture).toHaveBeenCalledTimes(1);expect(floor.material).toBe(base);expect(block.visible).toBe(true);
});
it('keeps the fallback fixture on failed source load and records missing data',async()=>{
 const interior=new Group(),support=new Group(),block=new Group();block.name='bar';interior.add(block);
 const result=await installRoomAppearance({support,interior},{models:[{url:'missing.glb',replaces:['bar'],position:{x:0,y:0,z:0},size:{x:1,y:1,z:1}}]},async()=>{throw new Error('missing');},async()=>new Texture());
 expect(block.visible).toBe(true);expect(result.missing).toEqual(['missing.glb']);result.dispose();
});

it('shares replacement materials and texture bindings across repeated furniture parts',async()=>{
 const support=new Group(),interior=new Group(),base=new MeshStandardMaterial();base.userData.interiorRole='wood';
 const parts=Array.from({length:40},()=>new Mesh(new BoxGeometry(),base));interior.add(...parts);
 const result=await installRoomAppearance({support,interior},{textures:{wood:{url:'wood.png'}}},async()=>{throw new Error('unused');},async()=>new Texture());
 expect(new Set(parts.map(p=>p.material)).size).toBe(1);
 expect(new Set(parts.map(p=>p.material.map)).size).toBe(1);
 const replacement=parts[0].material,dispose=vi.spyOn(replacement,'dispose');
 result.dispose();expect(dispose).toHaveBeenCalledTimes(1);expect(parts.every(p=>p.material===base)).toBe(true);
});
it('loops the baked character idle clip and advances it every frame',async()=>{
 const interior=new Group(),support=new Group(),fixture=new Group();fixture.name='npc';interior.add(fixture);
 const model=new Group();model.name='model';const spine=new Group();spine.name='spine';
 spine.add(new Mesh(new BoxGeometry(0.4,1.6,0.4),new MeshStandardMaterial()));model.add(spine);
 const clip=new AnimationClip('Idle',1,[new VectorKeyframeTrack('spine.position',[0,1],[0,0,0,2,0,0])]);
 const lease=await installRoomAppearance({interior,support},{models:[{url:'idle.glb',replaces:['npc'],position:{x:0,y:0,z:0},size:{x:1,y:1.8,z:1},animation:'Idle'}]},
  async()=>({instance:model,animations:[clip],dispose:()=>{}}),async()=>new Texture());
 const wrapper=interior.children.find(child=>child.name==='original-npc')!;
 const mover=wrapper.getObjectByName('spine')!;
 expect(mover.position.x).toBeCloseTo(0,5);
 lease.update(0.5);
 expect(mover.position.x).toBeGreaterThan(0.5);
 lease.dispose();
});
it('walks a baked NPC to both patrol endpoints without stepping backward', async () => {
 const interior = new Group(), support = new Group(), model = new Group();
 const bone = new Group();bone.name='leg';
 bone.add(new Mesh(new BoxGeometry(.4,1.7,.4),new MeshStandardMaterial()));model.add(bone);
 const idle = new AnimationClip('Idle',1,[new VectorKeyframeTrack('leg.position',[0,1],[0,0,0,0,0,0])]);
 const walk = new AnimationClip('Walking',1,[new VectorKeyframeTrack('leg.position',[0,.5,1],[0,0,0,.2,0,0,0,0,0])]);
 const appearance = await installRoomAppearance({interior,support},{models:[{
   id:'test-npc',url:'test-npc.glb',replaces:[],position:{x:0,y:0,z:0},size:{x:1,y:1.7,z:1},
   patrol:{end:{x:0,z:1},speed:.8,clipSpeed:1.25},animation:'Idle',
 }]},async()=>({instance:model,animations:[idle,walk],dispose:()=>{}}),async()=>new Texture());
 const actor=interior.getObjectByName('original-test-npc')!;
 let farthest=0,walkedBack=false;
 for(let i=0;i<165;i++){
   const previous=actor.position.z;
   appearance.update(.04);
   const change=actor.position.z-previous;
   if(Math.abs(change)>1e-6)expect(change*Math.cos(actor.rotation.y)).toBeGreaterThan(0);
   farthest=Math.max(farthest,actor.position.z);
   if(farthest>.99&&actor.position.z<.1)walkedBack=true;
 }
 expect(farthest).toBeCloseTo(1);
 expect(walkedBack).toBe(true);
 appearance.dispose();
});
it('tints a shared character so one rig can stand in for several people',async()=>{
 const interior=new Group(),support=new Group(),fixture=new Group();fixture.name='npc';interior.add(fixture);
 const model=new Group();const material=new MeshStandardMaterial({color:'#ffffff'});
 model.add(new Mesh(new BoxGeometry(1,1,1),material));
 const lease=await installRoomAppearance({interior,support},{models:[{url:'npc.glb',replaces:['npc'],position:{x:0,y:0,z:0},size:{x:1,y:1.8,z:1},tint:'#ff0000'}]},
  async()=>({instance:model,animations:[],dispose:()=>{}}),async()=>new Texture());
 const tinted=interior.getObjectByName('original-npc')!.getObjectByProperty('type','Mesh') as Mesh<BoxGeometry,MeshStandardMaterial>;
 expect(tinted.material.color.r).toBeGreaterThan(0.4);
 expect(tinted.material.color.g).toBeLessThan(0.7);
 lease.dispose();
});
it('uses the existing wood binding for new furniture roles in older room definitions',async()=>{
 const interior=new Group(),support=new Group(),material=new MeshStandardMaterial();material.userData.interiorRole='furnitureWood';interior.add(new Mesh(new BoxGeometry(),material));
 const texture=new Texture(),lease=await installRoomAppearance({interior,support},{textures:{wood:{url:'existing-wood.png'}}},async()=>{throw new Error('unused');},async()=>texture);
 const meshes:Mesh[]=[];interior.traverse(o=>{if(o instanceof Mesh)meshes.push(o);});expect(meshes.some(m=>m.material instanceof MeshStandardMaterial&&Boolean(m.material.map))).toBe(true);expect(lease.missing).toEqual([]);lease.dispose();
});

it('keeps a loaded NPC opaque on the camera ray while a wall still fades', async () => {
 const interior = new Group(), support = new Group(), model = new Group();
 const person = new Mesh(new BoxGeometry(.6, 1.8, .45), new MeshStandardMaterial());
 person.position.y = .9;
 model.add(person);
 const wall = new Mesh(new BoxGeometry(3, 2, .12), new MeshStandardMaterial());
 wall.position.set(0, 1, -1.5);
 interior.add(wall);
 const lease = await installRoomAppearance({ interior, support }, { models: [{
   url: 'interiors/npcs/smart-mesh-hotel-guest.glb', replaces: [],
   position: { x: 0, y: 0, z: 0 }, size: { x: .6, y: 1.8, z: .45 },
 }] }, async () => ({ instance: model, animations: [], dispose: () => {} }), async () => new Texture());
 interior.updateMatrixWorld(true);
 const occlusion = new OcclusionController([interior]);
 occlusion.update(new Raycaster(new Vector3(0, 1, 2), new Vector3(0, 0, -1), 0, 5));
 expect(person.material.opacity).toBe(1);
 expect(person.material.depthWrite).toBe(true);
 expect(wall.material.opacity).toBeLessThan(1);
 occlusion.dispose();
 lease.dispose();
});

it('places source models at authored local coordinates without doubling room offset', async () => {
  const interior = new Group(), support = new Group(), model = new Group();
  model.add(new Mesh(new BoxGeometry(1, 1, 1), new MeshStandardMaterial()));
  const appearance = await installRoomAppearance(
    { interior, support, x: -310, z: -760, floorY: 117.5 },
    {
      models: [
        {
          url: 'bar-v3.glb',
          replaces: [],
          position: { x: -4.45, y: 0, z: -1.8 },
          size: { x: 2, y: 1.2, z: 4 },
        },
      ],
    },
    async () => ({ instance: model, animations: [], dispose: () => {} }),
    async () => new Texture()
  );
  const wrapper = interior.children[0];
  expect(wrapper).toBeDefined();
  expect(wrapper.position.x).toBeCloseTo(-4.45, 3);
  expect(wrapper.position.y).toBeCloseTo(117.5, 3);
  expect(wrapper.position.z).toBeCloseTo(-1.8, 3);
  appearance.dispose();
});

