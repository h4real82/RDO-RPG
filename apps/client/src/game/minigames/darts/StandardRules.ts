export const SECTORS=[20,1,18,4,13,6,10,15,2,17,3,19,7,16,8,11,14,9,12,5];
export const RADII={bull:6.35/170,outerBull:15.9/170,tripleInner:99/170,tripleOuter:107/170,doubleInner:162/170,outer:1};
/** Coordinates: right +X, up +Y; boundaries belong to the ring on their inside. */
export function scorePoint(x:number,y:number){const r=Math.hypot(x,y);if(!Number.isFinite(r)||r>1)return{points:0,label:'Daneben'};if(r<=RADII.bull)return{points:50,label:'Bull'};if(r<=RADII.outerBull)return{points:25,label:'Outer Bull'};const a=(Math.atan2(x,y)+Math.PI/20+Math.PI*2)%(Math.PI*2),n=SECTORS[Math.floor(a/(Math.PI/10))];const m=r>RADII.doubleInner?2:r>RADII.tripleInner&&r<=RADII.tripleOuter?3:1;return{points:n*m,label:`${m===3?'Triple':m===2?'Double':'Single'} ${n}`};}
export class Leg301{
 remaining:number[];active=0;darts=0;start=301;visitOver=false;winner:number|null=null;bust=false;
 constructor(readonly names:string[]){if(names.length<1||names.length>4)throw new Error('Ein bis vier Teilnehmer erforderlich');this.remaining=names.map(()=>301);}
 begin(){this.start=this.remaining[this.active];this.darts=0;this.visitOver=false;this.bust=false;}
 hit(points:number){if(this.visitOver||this.winner!==null||!Number.isInteger(points)||points<0||points>60)return false;this.darts++;const rest=this.remaining[this.active]-points;if(rest<0){this.remaining[this.active]=this.start;this.bust=true;this.visitOver=true;}else{this.remaining[this.active]=rest;if(rest===0){this.winner=this.active;this.visitOver=true;}else this.visitOver=this.darts===3;}return true;}
 next(){if(!this.visitOver||this.winner!==null)return;this.active=(this.active+1)%this.names.length;this.begin();}
}
