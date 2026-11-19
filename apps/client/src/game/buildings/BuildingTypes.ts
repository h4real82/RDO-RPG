export interface Position {x:number;y:number;z:number}
export interface RoomStair {id:string;from:Position;to:Position;width:number;toFloorId:string}
export interface RoomAppearance {
 textures?:Record<string,{url:string;repeat?:[number,number];offset?:[number,number];gain?:number}>;
 models?:{id?:string;url:string;replaces:string[];position:Position;size:Position;yaw?:number;uniformScale?:boolean;keepOpaque?:boolean;
  /** Optional material tint so one rigged character can read as several people. */
  tint?:string;
  /** Clip name to loop; defaults to the first clip in the file. */
  animation?:string;
  /** An authored floor-local route between position and end, driven by the Walking clip. */
  patrol?:{end:{x:number;z:number};speed:number;clipSpeed:number;serviceActionId?:string};}[];
}
export interface RoomWindow {
  id: string;
  wall: 'west-wall' | 'east-wall' | 'rear-wall';
  center: number;
  width: number;
  sill: number;
  height: number;
}

export interface RoomLayout {
  windows?: RoomWindow[];
  /** Authored outline in the same unrotated world frame as x/z, not a source MLO claim. */
  footprint?:{x:number;z:number}[];
  floorHoles?:{x:number;z:number}[][];
  exteriorEntrance?:boolean;
  /** Show the furnished ground floor through openings in the source shell. */
  exteriorInterior?:boolean;
  openPerimeter?:boolean;
  wallHeight?:number;
  /** Physical walkable connector, owned by this floor; positions use the layout frame. */
  stairs?:RoomStair[];
  appearance?:RoomAppearance;
  yaw?:number;
  porch?: {
    x: number; z: number; width: number; depth: number;
    solidDeck?: boolean;
    stairs: { id: string; from: Position; to: Position; width: number; role?: 'threshold' | 'connector' }[];
    extensions?: { id: string; x: number; y: number; z: number; width: number; depth: number }[];
  };
  furnishingStyle?:'saloon';
  key:string; placementId:string; frontDirection:1|-1; x:number;z:number;width:number;depth:number;
  fixtures?:{kind?:string;yaw?:number;id:string;position:Position;size:Position;color:string;collision:boolean;keepOpaque?:boolean;wallFade?:boolean;wallMounted?:boolean;roomId?:string;catalogId?:string;functions?:unknown[];interactionZone?:{type?:string;radius?:number;yaw?:number;enabled?:boolean}}[];
  wallTargets?:{id:string;position:Position;radius:number;yaw:number}[];
  wallSegments?:{id:string;start:[number,number];end:[number,number];height?:number;thickness?:number}[];
  floorY:number;front:number;doorX:number;doorWidth:number;rampStart:number;rampLow:number;
}
export interface FloorDefinition {id:string;label:string;layout:RoomLayout}
/** Discoverable escort stop, authored in room-frame coordinates and rotated by the registry. */
export interface BuildingEscortGuest {name:string;seat:'passenger'|'back-left'|'back-middle'|'back-right';style?:'dress'|'prisoner'}
export interface BuildingVehicleEscort {
  classification?:'authored-gameplay';
  invite:string;
  stop:Position;
  radius:number;
  exit:Position;
  curb:Position;
  honks:number;
  privateDurationMs:number;
  guests:BuildingEscortGuest[];
}
export interface BuildingAction {
  kind?: 'game' | 'music' | 'drinks' | 'bank' | 'cinema' | 'theater' | 'memorial' | 'trophy' | 'station' | 'station_master' | 'station_info' | 'station_planning_board' | 'sit' | 'talk' | 'inspect' | 'read' | 'trade' | 'service' | string;
  label?: string;
  camera?: { visibleHeight: number; yaw?: number; pitch?: number };
  /** Approach the named table from any free side of its footprint. */
  interactionFixture?: string;
  artworkSlot?: 'smithfields-saloon-wall-a' | 'smithfields-saloon-wall-b' | 'hotel-lobby-wall' | 'hotel-upper-wall' | 'hotel-upper-lounge-wall';
  approach?:{position:Position;radius:number};id:string;gameId?:string;variantId?:string;floorId?:string;position?:Position;interactionPosition?:Position;radius?:number}
export interface BuildingDefinition {
  id:string;name:string;sourcePlacementIds:string[];
  originalAccess:{status:'confirmed-open'|'confirmed-closed'|'unknown';evidenceRefs:unknown[]};
  interiorPolicy:'recognizable-adaptation'|'blank-wood'|'provisional-wood';recognitionFeatures:string[];
  floors:FloorDefinition[];actions:BuildingAction[];
  vehicleEscort?:BuildingVehicleEscort;
}
