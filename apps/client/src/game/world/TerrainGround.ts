import { Box3, Group, Matrix3, Mesh, Raycaster, Vector3, type Object3D } from 'three';
import { isPhysicalSourceMesh } from './SourceMeshRoles';

/** Samples actual source triangles. Structural floors are bounded by step height;
 * roof surfaces and missing terrain never become an invented walking plane. */
export class TerrainGround {
  private readonly tiles = new Map<Group, { bounds: Box3; meshes: Mesh[]; kind: 'terrain' | 'structure' }>();
  private readonly ray = new Raycaster(new Vector3(), new Vector3(0, -1, 0));
  private readonly normalMatrix = new Matrix3();
  private readonly normal = new Vector3();
  private cached?: { x: number; z: number; referenceY?: number; height: number | undefined };
  readonly maxStep = 0.45;
  readonly maxDrop = 1.5;
  private pickFilter:(group:Group)=>boolean=()=>true;
  private sourceMask?:(x:number,z:number)=>boolean;
  setAuthoredSourceMask(mask:(x:number,z:number)=>boolean):void{this.sourceMask=mask;this.cached=undefined;}

  setPickFilter(filter:(group:Group)=>boolean):void {this.pickFilter=filter;}

  add(tile: Group, kind: 'terrain' | 'structure' = 'terrain'): void {
    tile.updateWorldMatrix(true, true);
    const meshes: Mesh[] = [];
    const bounds = new Box3();
    const collect=(object:Object3D):void=>{
      if (object instanceof Mesh && (kind === 'terrain' || isPhysicalSourceMesh(object))) {
        meshes.push(object);
        bounds.union(new Box3().setFromObject(object));
      }
    };
    // Authored support deliberately includes invisible collision ramps and
    // inactive floors. Imported LOD selection still follows visible source nodes.
    if(tile.userData.provenance==='authored-gameplay')tile.traverse(collect);
    else tile.traverseVisible(collect);
    this.tiles.set(tile, { bounds, meshes, kind });
    this.cached = undefined;
  }

  remove(tile: Group): void {
    this.tiles.delete(tile);
    this.cached = undefined;
  }

  inspectSupport(x:number,z:number):{owner:string;mesh:string;height:number;kind:string;normalY:number}[]{
    const result:{owner:string;mesh:string;height:number;kind:string;normalY:number}[]=[];
    for(const[group,{bounds,meshes,kind}]of this.tiles){if(x<bounds.min.x||x>bounds.max.x||z<bounds.min.z||z>bounds.max.z)continue;
      this.ray.ray.origin.set(x,bounds.max.y+1,z);this.ray.far=bounds.max.y-bounds.min.y+2;
      for(const hit of this.ray.intersectObjects(meshes,false)){if(!hit.face)continue;this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);this.normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix).normalize();if(this.normal.y<.65)continue;result.push({owner:String(group.userData.sourceAsset??''),mesh:hit.object.name,height:hit.point.y,kind,normalY:this.normal.y});}
    }return result;
  }

  /** Only real upward-facing support triangles can receive a click destination. */
  pick(ray: Raycaster, referenceY: number, reachable?: (point: Vector3, surface: Object3D) => boolean,
    allowHiddenExteriorAccess = false): Vector3 | undefined {
    const visible=(object:Object3D, group:Group, allowedGroup:boolean):boolean=>{
      // Exterior collision ramps deliberately replace uneven source stairs.
      // They must receive walking clicks even when their duplicate surface is
      // hidden. Outdoors the caller can also allow these explicit supports
      // when the authored room is hidden. Interior floors remain excluded.
      const access=object.userData.physicsOnly===true && object.userData.exteriorAccess===true
        && object.parent?.userData.provenance==='authored-gameplay';
      const allowHiddenGroup = allowHiddenExteriorAccess && access && object.parent === group;
      if (!allowedGroup && !allowHiddenGroup) return false;
      for(let current:Object3D|null=object;current;current=current.parent)
        if(!current.visible && !(current===object && access) && !(current===group && allowHiddenGroup))return false;
      return true;
    };
    const meshes = Array.from(this.tiles.entries()).flatMap(([group,tile])=>{
      const allowedGroup = this.pickFilter(group);
      if (!allowedGroup && (!allowHiddenExteriorAccess || group.userData.provenance !== 'authored-gameplay')) return [];
      return tile.meshes.filter(mesh=>visible(mesh,group,allowedGroup));
    });
    for (const hit of ray.intersectObjects(meshes, false)) {
      if (!hit.face || (!reachable && hit.point.y > referenceY + this.maxStep)) continue;
      this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);
      this.normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix).normalize();
      if (this.normal.y >= 0.65 && (!reachable || reachable(hit.point, hit.object))) return hit.point.clone();
    }
    return undefined;
  }

  heightAt(x: number, z: number, referenceY?: number): number | undefined {
    if (![x, z].every(Number.isFinite) || (referenceY !== undefined && !Number.isFinite(referenceY))) return undefined;
    if (this.cached?.x === x && this.cached.z === z && this.cached.referenceY === referenceY) return this.cached.height;
    let height=this.sampleHeight(x,z,referenceY);
    if(height===undefined){
      // Float32 terrain edges can leave a hairline opening in a centre ray.
      // Both sides of the 2cm foot span must have real, almost level support;
      // never extrapolate from one ledge or bridge a larger gap/cliff.
      const west=this.sampleHeight(x-.01,z,referenceY),east=this.sampleHeight(x+.01,z,referenceY);
      if(west!==undefined&&east!==undefined&&Math.abs(west-east)<=.05)height=(west+east)/2;
      else{const north=this.sampleHeight(x,z-.01,referenceY),south=this.sampleHeight(x,z+.01,referenceY);if(north!==undefined&&south!==undefined&&Math.abs(north-south)<=.05)height=(north+south)/2;}
    }
    this.cached = { x, z, referenceY, height };
    return height;
  }

  /** Preserve the currently supporting authored room across a movement segment.
   * Adjacent boardwalks may overlap in XZ while belonging to different heights. */
  heightAlong(from:{x:number;y:number;z:number},to:{x:number;z:number}):number|undefined{
    let owner:Group|undefined,best=.08,bestPriority=-1;
    for(const[group,{bounds,meshes,kind}]of this.tiles){
      if(kind!=='structure'||group.userData.provenance!=='authored-gameplay'||from.x<bounds.min.x||from.x>bounds.max.x||from.z<bounds.min.z||from.z>bounds.max.z)continue;
      this.ray.ray.origin.set(from.x,from.y+.08,from.z);this.ray.far=.16;
      for(const hit of this.ray.intersectObjects(meshes,false)){
        if(!hit.face)continue;this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);this.normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix).normalize();if(this.normal.y<.65)continue;
        const distance=Math.abs(hit.point.y-from.y),priority=Number(hit.object.userData.supportPriority??0);if(distance<best-1e-5||Math.abs(distance-best)<=1e-5&&priority>bestPriority){best=distance;bestPriority=priority;owner=group;}
      }
    }
    return this.sampleHeight(to.x,to.z,from.y,owner)??this.heightAt(to.x,to.z,from.y);
  }

  private sampleHeight(x:number,z:number,referenceY?:number,preferred?:Group):number|undefined {
    let height: number | undefined,ownedHeight:number|undefined,preferredHeight:number|undefined,ownedDistance=Infinity;const owned=this.sourceMask?.(x,z);
    for (const [group,{ bounds, meshes, kind }] of this.tiles) {
      if (kind === 'structure' && referenceY === undefined) continue;
      if(kind==='structure'&&owned&&String(group.userData.sourceAsset??'').startsWith('models/valentine/'))continue;
      if (x < bounds.min.x || x > bounds.max.x || z < bounds.min.z || z > bounds.max.z) continue;
      const ceiling = referenceY === undefined ? bounds.max.y + 1 : referenceY + this.maxStep + 1e-5;
      const bottom = referenceY === undefined ? bounds.min.y - 1 : referenceY - this.maxDrop;
      if (bounds.min.y > ceiling || bounds.max.y < bottom) continue;
      this.ray.ray.origin.set(x, ceiling, z);
      this.ray.far = ceiling - bottom;
      for (const hit of this.ray.intersectObjects(meshes, false)) {
        if (!hit.face) continue;
        this.normalMatrix.getNormalMatrix(hit.object.matrixWorld);
        this.normal.copy(hit.face.normal).applyMatrix3(this.normalMatrix).normalize();
        // Source upward faces only: undersides and vertical walls are not floors.
        if (this.normal.y < 0.65) continue;
        const authored=kind==='structure'&&group.userData.provenance==='authored-gameplay';
        if(owned&&authored){
          const distance=Math.abs(hit.point.y-referenceY!);
          if(group===preferred)preferredHeight=hit.point.y;
          if(distance<ownedDistance){ownedHeight=hit.point.y;ownedDistance=distance;}
        }
        if (height === undefined || hit.point.y > height) height = hit.point.y;
        break;
      }
    }
    return preferredHeight??ownedHeight??height;
  }
}
