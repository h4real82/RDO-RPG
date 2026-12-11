/** Displayed and scored point are identical; release captures this point once. */
export function aimAt(aim:{x:number;y:number},seconds:number){return{x:aim.x+Math.sin(seconds*2.3)*.105+Math.sin(seconds*5.1)*.025,y:aim.y+Math.cos(seconds*1.9)*.085+Math.sin(seconds*4.7)*.025};}
