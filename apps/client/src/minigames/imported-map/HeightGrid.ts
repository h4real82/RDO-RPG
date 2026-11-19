export interface HeightGrid {origin:{x:number;z:number};step:number;columns:number;rows:number;heights:number[];grassWeights?:number[]}
export function gridHeight(grid:HeightGrid,x:number,z:number):number|undefined{
 const u=(x-grid.origin.x)/grid.step,v=(z-grid.origin.z)/grid.step,i=Math.floor(u),j=Math.floor(v);
 if(i<0||j<0||i>=grid.columns-1||j>=grid.rows-1)return undefined;
 const a=grid.heights[j*grid.columns+i],b=grid.heights[j*grid.columns+i+1],c=grid.heights[(j+1)*grid.columns+i],d=grid.heights[(j+1)*grid.columns+i+1];
 if(![a,b,c,d].every(Number.isFinite))return undefined;
 const fx=u-i,fz=v-j;return (a*(1-fx)+b*fx)*(1-fz)+(c*(1-fx)+d*fx)*fz;
}
