import { describe, expect, it } from 'vitest';
import { Group, Mesh, BoxGeometry, MeshBasicMaterial } from 'three';
import type { WorldPlacement } from '@rdo-rpg/world-contracts';
import { isBasePlacement, selectBaseNodes } from './BaseWorld';

const placement=(id:string,layer:WorldPlacement['layer']):WorldPlacement=>({
  id,layer,asset:'models/valentine/scene.glb',position:{x:0,y:0,z:0},rotation:{x:0,y:0,z:0},
  scale:{x:1,y:1,z:1},chunkId:'0:0',lod:0,
});

describe('base-only Valentine placement policy',()=>{
  it('keeps terrain, roads, boardwalks and reviewed fixed architecture only',()=>{
    expect(isBasePlacement(placement('arbitrary-terrain','terrain'))).toBe(true);
    expect(isBasePlacement(placement('arbitrary-road','roadsAndRails'))).toBe(true);
    expect(isBasePlacement(placement('arbitrary-boardwalk','boardwalks'))).toBe(true);
    expect(isBasePlacement(placement('source:371094a16fdc5b5b','buildings'))).toBe(true);
    expect(isBasePlacement(placement('unreviewed-object','buildings'))).toBe(false);
  });

  it('filters optional nodes from shared authored exterior bundles before registration',()=>{
    const asset=new Group();
    const fixed=new Mesh(new BoxGeometry(),new MeshBasicMaterial());fixed.name='fenceCorral-west';
    const optional=new Mesh(new BoxGeometry(),new MeshBasicMaterial());optional.name='market-crate';
    asset.add(fixed,optional);
    selectBaseNodes('authored:valentine-completion',asset);
    expect(asset.children).toEqual([fixed]);
  });
});
