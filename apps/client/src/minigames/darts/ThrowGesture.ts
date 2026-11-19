export function chargePower(seconds:number){const t=((Math.max(0,seconds)%2.5)+2.5)%2.5;return 10+90*(t<1.1?(t/1.1)**2:(1-(t-1.1)/1.4)**2);}
export class ThrowGesture{
 private target:{x:number;y:number}|null=null;private elapsed=0;
 get charging(){return this.target!==null;}
 get power(){return this.charging?chargePower(this.elapsed):10;}
 step(dt:number){if(this.charging&&Number.isFinite(dt))this.elapsed+=Math.max(0,dt);}
 click(point:{x:number;y:number}){if(!this.target){this.target={...point};this.elapsed=0;return null;}const result={...this.target,power:this.power};this.reset();return result;}
 reset(){this.target=null;this.elapsed=0;}
}
