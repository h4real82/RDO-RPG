import {BoxGeometry,CylinderGeometry,Group,LatheGeometry,Mesh,MeshStandardMaterial,SphereGeometry,TorusGeometry,Vector2} from 'three';

/** Own, UV-mapped gameplay models for photo adaptations and authored room roles.
 * Source wood/fabric maps are installed by RoomAppearance; no original model claim. */
export const REFERENCE_FURNITURE_KINDS=['chair','desk','dresser','wardrobe','armchair','sofa','washstand','stove','fireplace','rifle-rack','medicine-cabinet','goods-shelf','ticket-booth','cell-bars','crate-stack','exam-cot','folding-chair','cash-register','plain-table','stall-divider','trough','hay-stack','feed-barrel','forge','anvil','workbench','cinema-screen','saddle-rack','floor-hatch','serving-cask','church-pew','church-altar','church-pulpit','church-cross','trophy-stag','dried-herbs','window-frame','whirlpool','bed-deluxe','rug-runner','rug-oval'] as const;
export function createReferenceFurniture(kind:string,width:number,depth:number,height=1):Group|undefined {
 if(!(REFERENCE_FURNITURE_KINDS as readonly string[]).includes(kind))return;
 const root=new Group();root.name=`reference-${kind}`;root.scale.set(width,height,depth);
 root.userData.provenance='authored-gameplay';root.userData.referenceSet='user-interiors-2026-10-24';
 if(['saddle-rack','floor-hatch','church-pew','church-altar','church-pulpit','church-cross'].includes(kind))root.userData.referenceSet='authored-room-role-correction-2026-10-29';
 const wood=new MeshStandardMaterial({color:'#d4b68e',roughness:.75}),trim=new MeshStandardMaterial({color:'#b38256',roughness:.68});
 wood.userData.interiorRole='furnitureWood';trim.userData.interiorRole='furnitureWood';
 const iron=new MeshStandardMaterial({color:'#2b2b29',metalness:.75,roughness:.5});
 const brass=new MeshStandardMaterial({color:'#c8a35e',metalness:.75,roughness:.35});
 const fabric=new MeshStandardMaterial({color:'#963844',roughness:.95});fabric.userData.interiorRole='rug';
 const porcelain=new MeshStandardMaterial({color:'#ede8d8',roughness:.3});
 const box=(name:string,x:number,y:number,z:number,w:number,h:number,d:number,material=wood)=>{
  const mesh=new Mesh(new BoxGeometry(w,h,d),material);mesh.name=name;mesh.position.set(x,y,z);root.add(mesh);return mesh;
 };
 const cylinder=(name:string,x:number,y:number,z:number,r:number,h:number,material=iron)=>{
  const mesh=new Mesh(new CylinderGeometry(r,r,h,8),material);mesh.name=name;mesh.position.set(x,y,z);root.add(mesh);return mesh;
 };
 const feet=()=>{for(const x of [-.39,.39])for(const z of [-.36,.36])box('turned-foot',x,.12,z,.07,.24,.09,trim);};
 const crown=()=>{box('cornice',0,.97,0,1.04,.06,1.04,trim);box('plinth',0,.16,0,1.02,.07,1.02,trim);};
 const drawers=(count:number,start=.25,end=.87)=>{for(let i=0;i<count;i++){
  const h=(end-start)/count,y=start+h*(i+.5);
  box('drawer-front',0,y,.485,.88,h-.025,.04,trim);
  for(const x of [-.23,.23])box('drawer-handle',x,y,.525,.1,.025,.04,brass);
 }};
 const shelf=(stock:'medicine'|'goods'|'empty')=>{
  box('cabinet-back',0,.53,-.46,1,.9,.08);
  for(const x of [-.46,.46])box('shelf-upright',x,.53,0,.08,.9,1,trim);
  box('lower-cupboard',0,.18,0,.92,.25,.92);drawers(1,.1,.27);
  for(const y of [.32,.54,.76,.95])box('shelf-board',0,y,0,.95,.035,1,trim);
  if(stock!=='empty')for(let row=0;row<3;row++)for(let col=0;col<5;col++){
   const x=(col-2)*.17,y=.35+row*.22;
   if(stock==='medicine'){
    const jar=cylinder('medicine-bottle',x,y+.055,.05,.045,.11,col%2?porcelain:brass);
    box('bottle-label',x,y+.06,.098,.06,.045,.005,porcelain);
    cylinder('bottle-neck',x,y+.13,.05,.024,.04,iron);jar.userData.decorative=true;
   }else{box('stock-package',x,y+.06,col%2?.12:0,.12,.12,.25,col%3?trim:porcelain);}
  }
  crown();
 };
 if(kind==='church-pew'){
  box('pew-seat',0,.5,.04,.96,.08,.85,trim);
  for(const x of[-.455,.455]){
   box('pew-end',x,.38,0,.07,.76,.92,wood);
   box('pew-back-post',x,.5,-.43,.07,1,.1,trim);
  }
  box('pew-back',0,.77,-.43,.9,.4,.1,wood);
  box('pew-top-rail',0,.96,-.43,.98,.08,.12,trim);
  box('pew-stretcher',0,.18,0,.9,.08,.1,wood);
 }else if(kind==='church-altar'){
  box('altar-plinth',0,.045,0,1,.09,1,trim);
  box('altar-body',0,.48,0,.91,.8,.88,wood);
  box('altar-top',0,.955,0,1,.09,1,trim);
  for(const x of[-.3,0,.3])box('altar-front-panel',x,.5,-.455,.24,.58,.03,trim);
  box('altar-cross-upright',0,.5,-.478,.025,.34,.015,wood);
  box('altar-crossbar',0,.56,-.478,.14,.025,.015,wood);
 }else if(kind==='church-pulpit'){
  box('pulpit-base',0,.045,0,1,.09,1,trim);
  box('pulpit-body',0,.45,0,.82,.81,.82,wood);
  for(const x of[-.415,.415])box('pulpit-edge',x,.45,-.4,.06,.81,.08,trim);
  box('pulpit-front-panel',0,.46,-.425,.65,.55,.035,trim);
  const rest=box('pulpit-reading-rest',0,.88,0,.98,.07,.9,trim);rest.rotation.x=-.15;
  box('pulpit-book-stop',0,.96,-.4,.85,.06,.04,wood);
 }else if(kind==='church-cross'){
  box('cross-base',0,.035,0,.65,.07,.9,trim);
  box('cross-upright',0,.5,0,.18,1,.3,wood);
  box('crossbeam',0,.72,0,1,.06,.34,trim);
 }else if(kind==='serving-cask'){
  const stave=wood.clone();stave.userData.interiorRole='barrel';
  const body=new Mesh(new LatheGeometry([[.3,-.43],[.35,-.37],[.39,0],[.35,.37],[.3,.43]].map(([r,h])=>new Vector2(r,h)),16),stave);
  body.name='horizontal-cask';body.rotation.z=-Math.PI/2;body.position.y=.57;root.add(body);
  for(const x of[-.435,.435]){const lid=cylinder('cask-head',x,.57,0,.3,.025,stave);lid.rotation.z=Math.PI/2;}
  for(const[x,r]of[[-.32,.365],[0,.395],[.32,.365]]){const hoop=new Mesh(new TorusGeometry(r,.014,5,16),iron);hoop.name='cask-hoop';hoop.rotation.y=Math.PI/2;hoop.position.set(x,.57,0);root.add(hoop);}
  for(const x of[-.32,.32])box('cask-stand',x,.135,0,.12,.27,.78,trim);
  box('cask-stand-stretcher',0,.1,0,.75,.08,.1,wood);
  const tap=cylinder('cask-tap',.48,.43,0,.025,.12,brass);tap.rotation.z=Math.PI/2;
  cylinder('cask-spout',.53,.37,0,.02,.1,brass);box('cask-tap-handle',.48,.48,0,.06,.025,.15,brass);
 }else if(kind==='saddle-rack'){
  for(const z of[-.36,0,.36]){
   for(const x of[-.37,.37])box('rack-leg',x,.4,z,.09,.8,.07,trim);
   box('saddle-support',0,.84,z,1,.14,.18,wood);
   box('rack-stretcher',0,.18,z,.8,.06,.07,trim);
  }
  for(const x of[-.37,.37])box('rack-long-rail',x,.48,0,.06,.07,.94,wood);
 }else if(kind==='floor-hatch'){
  box('hatch-panel',0,.46,0,.94,.88,.94,wood);
  for(const x of[-.49,.49])box('hatch-frame',x,.5,0,.02,1,1,trim);
  for(const z of[-.49,.49])box('hatch-frame',0,.5,z,.96,1,.02,trim);
  for(const x of[-.3,.3])box('hatch-hinge',x,.94,-.32,.1,.1,.27,iron);
  box('hatch-pull',0,.97,.28,.21,.06,.08,iron);
 }else if(kind==='hay-stack'){
  const straw=new MeshStandardMaterial({color:'#c6ac66',roughness:1});straw.userData.interiorRole='hay';
  const twine=new MeshStandardMaterial({color:'#79643d',roughness:1});
  for(const z of[-.25,.25]){
   box('hay-bale',0,.22,z,.96,.44,.46,straw);
   for(const x of[-.27,.27])box('bale-binding',x,.226,z,.018,.452,.472,twine);
  }
  box('hay-bale',0,.705,0,.82,.53,.82,straw);
  for(const x of[-.25,.25])box('bale-binding',x,.705,0,.018,.542,.832,twine);
 }else if(kind==='feed-barrel'){
  wood.userData.interiorRole='barrel';trim.userData.interiorRole='barrel';
  const profile=[[.39,0],[.43,.08],[.47,.42],[.46,.72],[.4,.97]].map(([x,y])=>new Vector2(x,y));
  const staves=new Mesh(new LatheGeometry(profile,16),wood);staves.name='barrel-staves';root.add(staves);
  cylinder('barrel-lid',0,.985,0,.4,.03,trim);cylinder('barrel-bottom',0,.015,0,.39,.03,wood);
  for(const[y,r]of[[.1,.435],[.43,.47],[.85,.43]]){const hoop=new Mesh(new TorusGeometry(r,.014,5,16),iron);hoop.name='barrel-hoop';hoop.rotation.x=Math.PI/2;hoop.position.y=y;root.add(hoop);}
 }else if(kind==='stall-divider'){
  for(const x of [-.47,.47])box('stall-post',x,.5,0,.06,1,.9,trim);
  for(const y of [.25,.6,.88])box('stall-rail',0,y,0,.98,.065,.8,wood);
 }else if(kind==='trough'){
  box('trough-bottom',0,.3,0,.9,.12,.9);
  for(const x of [-.45,.45])box('trough-side',x,.6,0,.1,.55,1,trim);
  for(const z of [-.45,.45])box('trough-end',0,.6,z,.9,.55,.1,trim);
  box('dark-feed',0,.45,0,.78,.04,.8,iron);
  for(const x of [-.35,.35])box('trough-foot',x,.13,0,.12,.26,.8);
 }else if(kind==='dresser'||kind==='wardrobe'){
  feet();box('cabinet-body',0,.56,0,.96,.76,.94);crown();
  if(kind==='dresser')drawers(4);
  else{
   for(const x of [-.23,.23]){box('wardrobe-door',x,.59,.49,.43,.69,.035,trim);box('raised-door-panel',x,.61,.515,.33,.5,.025);box('door-pull',x<0?-.045:.045,.55,.54,.02,.1,.025,brass);}
  }
 }else if(kind==='desk'||kind==='plain-table'){
  for(const x of [-.43,.43])for(const z of [-.4,.4])box('table-leg',x,.46,z,.065,.88,.08,trim);
  box('tabletop',0,.94,0,1,.09,1,trim);box('table-apron',0,.8,0,.92,.16,.89);
  if(kind==='desk'){for(const x of [-.31,.31]){box('pedestal',x,.47,-.03,.28,.73,.83);for(const y of [.28,.49,.7]){box('desk-drawer',x,y,.4,.25,.17,.035,trim);box('drawer-pull',x,y,.43,.08,.025,.025,brass);}}
   box('desk-blotter',0,.99,0,.36,.012,.52,fabric);box('papers',.31,.995,-.14,.2,.008,.29,porcelain);}
 }else if(kind==='chair'||kind==='folding-chair'){
  box('seat',0,.44,0,.9,.09,.88,trim);
  for(const x of [-.37,.37])for(const z of [-.34,.34]){const leg=box('chair-leg',x,.22,z,.07,.44,.07,kind==='folding-chair'?iron:wood);if(kind==='folding-chair')leg.rotation.x=z>0?.22:-.22;}
  for(const x of [-.39,.39])box('back-post',x,.73,-.36,.07,.53,.07,trim);
  box('back-crest',0,.97,-.36,.88,.06,.09,trim);
  if(kind==='folding-chair')box('canvas-back',0,.78,-.36,.7,.22,.035,fabric);
  else for(const x of [-.23,0,.23])box('chair-spindle',x,.76,-.36,.035,.35,.04);
 }else if(kind==='armchair'||kind==='sofa'){
  feet();box('upholstered-seat',0,.4,.03,.84,.2,.84,fabric);
  const back=new Mesh(new SphereGeometry(.5,10,6),fabric);back.name='rounded-upholstered-back';back.scale.set(.9,.7,.3);back.position.set(0,.65,-.32);root.add(back);
  for(const x of [-.44,.44]){box('wood-arm-frame',x,.5,0,.09,.42,.9,trim);box('padded-armrest',x,.65,0,.13,.14,.86,fabric);}
  box('seat-front-rail',0,.26,.43,.91,.09,.08,trim);
  if(kind==='sofa')for(const x of [-.22,.22])box('sofa-seat-cushion',x,.53,.04,.41,.08,.75,fabric);
 }else if(kind==='washstand'){
  feet();box('washstand-cupboard',0,.43,0,.92,.55,.9);drawers(2,.2,.61);box('marble-top',0,.74,0,1,.07,1,porcelain);
  const bowl=cylinder('wash-basin',-.16,.83,.04,.25,.12,porcelain);bowl.scale.y=.65;
  cylinder('basin-water',-.16,.873,.04,.18,.01,iron);cylinder('water-pitcher',.3,.86,-.1,.11,.22,porcelain);
  box('back-splash',0,.88,-.45,.96,.22,.06,trim);
 }else if(kind==='fireplace'){
  const masonry=new MeshStandardMaterial({color:'#c1b9b0',roughness:1});masonry.userData.interiorRole='masonry';
  box('fireplace-hearth',0,.04,0,1,.08,1,masonry);
  for(const x of[-.4,.4])box(x<0?'fireplace-left-jamb':'fireplace-right-jamb',x,.45,-.03,.18,.74,.78,masonry);
  box('fireplace-lintel',0,.85,-.03,1,.16,.78,masonry);
  box('fireplace-dark-back',0,.44,-.4,.64,.66,.05,iron);
  box('fireplace-grate',0,.13,-.02,.62,.07,.62,iron);
  for(const x of[-.22,0,.22])box('fireplace-grate-bar',x,.2,.22,.025,.18,.025,iron);
  box('fireplace-mantel',0,.96,-.02,1.04,.08,.94,trim);
 }else if(kind==='stove'){
  feet();const body=cylinder('cast-iron-stove',0,.39,0,.38,.49);box('stove-door',0,.4,.36,.39,.31,.04,iron);
  box('stove-latch',.12,.4,.4,.06,.025,.04,brass);cylinder('chimney-pipe',0,.79,-.23,.09,.42);
  box('stove-hearth',0,.035,0,1,.07,1,trim);
  body.userData.decorative=true;
 }else if(kind==='rifle-rack'){
  box('rack-back',0,.54,-.44,1,.88,.1);
  for(const x of [-.46,.46])box('rack-post',x,.55,0,.08,.9,.9,trim);
  box('rack-base-cupboard',0,.16,0,.94,.28,.92);drawers(1,.06,.25);
  // Mounting rails sit behind the weapons; full-depth shelf boards would
  // incorrectly cut through the stocks and barrels visible in the references.
  for(const y of [.42,.8])box('rifle-mounting-rail',0,y,-.21,.9,.05,.08,trim);
  crown();
  for(let i=0;i<5;i++){
   const x=(i-2)*.17;box('rifle-stock',x,.32,.12,.07,.29,.13,trim);
   cylinder('rifle-barrel',x,.64,.11,.014,.4);box('rifle-receiver',x,.46,.11,.045,.11,.06,iron);
  }
 }else if(kind==='medicine-cabinet'||kind==='goods-shelf')shelf(kind==='medicine-cabinet'?'medicine':'goods');
 else if(kind==='ticket-booth'){
  box('paneled-counter',0,.25,0,1,.5,1);box('counter-lip',0,.52,0,1.05,.06,1.05,trim);
  for(const x of [-.45,0,.45])for(const z of [-.44,.44])box('booth-post',x,.76,z,.055,.46,.065,trim);
  for(const x of [-.23,.23])for(const z of [-.48,.48])box('counter-panel',x,.27,z,.36,.3,.045,trim);
  for(const z of [-.44,.44]){box('window-lintel',0,.93,z,1,.1,.08,trim);
   for(let i=0;i<6;i++)cylinder('ticket-window-bar',-.18+i*.07,.76,z,.008,.32,brass);}
  box('booth-cornice',0,.99,0,1.06,.05,1.06,trim);
 }else if(kind==='cell-bars'){
  for(const y of [.05,.95])box('cell-rail',0,y,0,1,.06,.7,iron);
  for(let i=0;i<10;i++)box('vertical-cell-bar',-.46+i*.102,.5,0,.02,.9,.2,iron);
  for(const x of [-.48,.48])box('cell-frame-post',x,.5,0,.04,1,.5,iron);
  box('cell-door-lock',.32,.5,.16,.1,.08,.2,brass);box('cell-sill',0,.02,0,1,.04,1,wood);
 }else if(kind==='crate-stack'){
  for(const [x,y,z,w,h,d]of [[-.23,.25,0,.49,.5,.94],[.25,.2,.1,.46,.4,.74],[-.2,.72,-.05,.48,.43,.8]]){
   box('crate-body',x,y,z,w,h,d);for(const sy of [-1,1])box('crate-banding',x,y+sy*h*.35,z,w+.025,.035,d+.025,trim);
   for(const sx of [-1,1])box('crate-corner',x+sx*w*.42,y,z+d/2,.03,h,.03,trim);
  }
 }else if(kind==='exam-cot'){
  for(const x of [-.42,.42])for(const z of [-.4,.4])box('cot-leg',x,.3,z,.055,.6,.065,iron);
  box('cot-frame',0,.6,0,1,.12,1,trim);box('cot-mattress',0,.73,0,.92,.16,.95,porcelain);
  box('cot-pillow',0,.86,-.32,.72,.1,.23,porcelain);box('cot-linen',0,.83,.12,.93,.035,.65,fabric);
  box('cot-headboard',0,.86,-.46,.96,.25,.05,iron);
 }else if(kind==='cinema-screen'){
  const cloth=new MeshStandardMaterial({color:'#e4ddc9',roughness:1});cloth.userData.interiorRole='screen';
  for(const x of[-.48,.48])box('screen-timber-post',x,.5,0,.035,1,.8,wood);
  for(const y of[.17,.98])box('screen-timber-frame',0,y,0,1,.035,.8,wood);
  box('woven-projection-cloth',0,.58,.18,.92,.76,.06,cloth);for(const x of[-.4,.4])box('screen-foot',x,.035,0,.18,.07,1,trim);
 }else if(kind==='forge'){
  const stone=new MeshStandardMaterial({color:'#9c8d77',roughness:1});stone.userData.interiorRole='stone';
  box('masonry-base',0,.12,0,1,.24,1,stone);box('hearth-back',0,.48,-.4,1,.62,.16,stone);
  for(const x of[-.42,.42])box('brick-hearth-pier',x,.45,0,.16,.55,.9,stone);
  box('hearth-lintel',0,.72,0,1.04,.12,1,stone);box('chimney',0,.87,-.15,.46,.26,.55,stone);
  box('coal-bed',0,.26,.05,.7,.05,.6,iron);const coal=new MeshStandardMaterial({color:'#9e4319',emissive:'#bc4f15',emissiveIntensity:1.4,roughness:1});
  for(let i=0;i<9;i++){const ember=new Mesh(new SphereGeometry(.045,6,4),coal);ember.position.set((i%3-1)*.17,.31,Math.floor(i/3)*.15-.1);root.add(ember);}
  for(const x of[-.22,.22])box('firewood',x,.09,.46,.34,.1,.08,wood);
 }else if(kind==='anvil'){
  cylinder('wooden-anvil-block',0,.25,0,.3,.5,wood);box('anvil-foot',0,.53,0,.57,.1,.58,iron);box('anvil-waist',0,.68,0,.25,.24,.29,iron);box('anvil-face',-.1,.86,0,.7,.12,.4,iron);
  const horn=new Mesh(new CylinderGeometry(0,.12,.34,8),iron);horn.rotation.z=-Math.PI/2;horn.position.set(.37,.86,0);horn.name='tapered-anvil-horn';root.add(horn);box('hammer-handle',-.15,.96,0,.45,.035,.04,wood);box('hammer-head',-.35,.99,0,.12,.1,.14,iron);
 }else if(kind==='workbench'){
  feet();box('heavy-worktop',0,.55,0,1.04,.12,1,wood);box('tool-board',0,.8,-.43,.94,.4,.07,trim);box('lower-tool-shelf',0,.23,0,.9,.06,.85,wood);
  for(let i=0;i<5;i++){const x=(i-2)*.17;box('hanging-hammer-handle',x,.79,-.36,.025,.23,.035,wood);box('hanging-hammer-head',x,.92,-.36,.1,.05,.07,iron);}
  box('bench-vice',.32,.66,.28,.18,.17,.23,iron);cylinder('vice-screw',.32,.65,.43,.02,.16,iron);
 }else if(kind==='cash-register'){
  box('register-base',0,.13,0,1,.25,1,wood);box('register-body',0,.52,-.05,.88,.62,.8,brass);
  box('register-header',0,.9,-.14,.92,.18,.4,brass);box('amount-window',0,.9,.07,.69,.1,.015,iron);
  for(let row=0;row<3;row++)for(let col=0;col<6;col++)cylinder('register-key',-.33+col*.13,.4+row*.045,.38-row*.12,.025,.04,porcelain);
  box('cash-drawer-pull',0,.13,.51,.3,.045,.035,brass);
 }else if(kind==='trophy-stag'){
  box('trophy-shield',0,.5,-.46,.45,.65,.06,trim);
  box('stag-head',0,.5,-.25,.22,.28,.38,wood);
  for(const sx of[-1,1]){
   box('antler-base',sx*.15,.72,-.28,.04,.3,.04,porcelain);
   box('antler-tine',sx*.26,.85,-.25,.18,.03,.03,porcelain);
   box('antler-crown',sx*.22,.96,-.22,.03,.2,.03,porcelain);
  }
 }else if(kind==='dried-herbs'){
  const herbs=new MeshStandardMaterial({color:'#4a5d23',roughness:.95});
  box('herb-twine',0,.9,-.42,.08,.05,.08,trim);
  cylinder('herb-stem-1',-.04,.75,-.4,.012,.3,wood);
  cylinder('herb-stem-2',.04,.75,-.4,.012,.3,wood);
  box('herb-bunch-main',0,.45,-.38,.22,.5,.18,herbs);
  box('herb-bunch-lower',0,.2,-.38,.14,.3,.14,herbs);
  box('herb-accent',0,.38,-.34,.16,.22,.12,fabric);
 }else if(kind==='window-frame'){
  const glass=new MeshStandardMaterial({color:'#7a9ebd',roughness:.1,transparent:true,opacity:.35});
  box('window-sill',0,.04,0,1.05,.08,.2,trim);
  box('window-lintel',0,.96,0,1.05,.08,.2,trim);
  for(const x of[-.46,.46])box('window-jamb',x,.5,0,.08,.84,.16,wood);
  box('window-mullion-v',0,.5,0,.04,.84,.08,trim);
  box('window-transom-h',0,.55,0,.84,.04,.08,trim);
  box('window-glass',0,.5,0,.84,.84,.02,glass);
 }else if(kind==='whirlpool'){
  const water=new MeshStandardMaterial({color:'#2b6cb0',roughness:.15,transparent:true,opacity:.85});
  cylinder('whirlpool-basin',0,.36,0,.35,.72,trim);
  cylinder('whirlpool-water',0,.62,0,.32,.04,water);
  for(const y of[.12,.36,.6]){
   const hoop=new Mesh(new TorusGeometry(.355,.012,5,24),iron);
   hoop.rotation.x=Math.PI/2;hoop.position.y=y;root.add(hoop);
  }
  box('whirlpool-step',0,.12,.32,.4,.24,.14,wood);
  cylinder('water-pipe',0,.75,-.31,.025,.22,brass);
  box('water-spout',0,.82,-.26,.05,.05,.1,brass);
 }else if(kind==='bed-deluxe'){
  for(const x of[-.45,.45])for(const z of[-.35,.35])box('bed-post',x,.55,z,.08,1.1,.08,trim);
  box('headboard',0,.75,-.35,.85,.65,.07,wood);
  box('footboard',0,.42,.35,.85,.45,.07,wood);
  box('bed-frame',0,.25,0,.92,.22,.68,trim);
  box('mattress',0,.4,0,.88,.22,.66,porcelain);
  box('bed-duvet',0,.48,.06,.9,.12,.52,fabric);
  for(const x of[-.22,.22])box('pillow',x,.54,-.22,.32,.1,.18,porcelain);
 }else if(kind==='rug-runner'){
  box('rug-runner-border',0,.05,0,.98,.1,.98,trim);
  box('rug-runner-body',0,.06,0,.95,.12,.95,fabric);
  for(const z of[-.48,.48])box('fringe',0,.06,z,.96,.08,.03,trim);
 }else if(kind==='rug-oval'){
  const rim=cylinder('rug-oval-rim',0,.05,0,.49,.1,trim);
  rim.scale.set(1,1,.65);
  const oval=cylinder('rug-oval-body',0,.06,0,.47,.12,fabric);
  oval.scale.set(1,1,.65);
 }
 return root;
}
