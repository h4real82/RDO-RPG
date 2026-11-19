/** Authored feel parameters, not measured properties of the reference game. */
export function throwProfile(value:number){const power=Math.max(10,Math.min(100,Number.isFinite(value)?value:60)),p=(power-10)/90;return{power,windup:.14+p*.18,flight:.62-p*.40,pull:14+p*100,follow:22+p*115,scale:.68+p*.42,ready:4+p*95,drop:.28*(1-p)**2,arc:.06+(1-p)*.23};}
