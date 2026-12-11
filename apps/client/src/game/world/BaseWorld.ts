import type { WorldPlacement } from '@rdo-rpg/world-contracts';
import type { Object3D } from 'three';

// Exact identities reviewed against the promoted manifest and authored generators.
// docs/planning/Valentine Map/Valentine Map.md supplies the exterior sectors A-D
// and numbered building/floor sketches. Generated placement IDs are not mapped
// to those numbers without evidence; only known architectural/fixed-dressing IDs
// enter this allowlist. Unknown interiors remain unknown, never "closed".
const fixedPlacements = new Set([
  'source:0b78ffb6a043948f', // val_01_aucbarns_barn2_dec_det.glb
  'source:0d71e87f0dc48e53', // val_01_aucyard_shed_dcl.glb
  'source:1d7a4419399c58d0', // val_01_aucyard_01_fence_det.glb
  'source:371094a16fdc5b5b', // val_01_trainstn_ext.glb
  'source:39f9b118075a70bf', // val_01_aucyard_stables_det.glb
  'source:3c00ce953dfc6a85', // val_fence_non_prop_01.glb
  'source:3d36f17249ef5a21', // val_01_aucyard_stables.glb
  'source:42030fab922b6c61', // val_01_aucbarns_barn3.glb
  'source:453738749a7497c7', // val_01_aucyard_01_archa.glb
  'source:47d3b45035b87651', // val_01_aucyard_p_barn_dec.glb
  'source:527dbcd672d1f1df', // val_05_res_a_dcl.glb
  'source:58974caaa02c4a7d', // val_filler_fences.glb
  'source:6347aaeb265dd106', // val_01_aucyard_chkcoop.glb
  'source:6559b152288c756a', // val_03_doctor_ext_em_hd.glb
  'source:6d944660a55d294b', // val_01_aucyard_stable2.glb
  'source:6f1907a25c9b8012', // val_01_aucbarns_barn2.glb
  'source:735f6ec5898228fc', // val_05_pigpen_a.glb
  'source:73d34ec005966b97', // val_05_res_c.glb
  'source:74a1d93ad5eb3bc0', // val_01_aucyard_shed.glb
  'source:777d5c9eae7269f0', // val_05_res_a.glb
  'source:7ed3bedd7e5b2794', // val_01_trainstation_decal.glb
  'source:85b1c8d53603c18e', // val_p_fenceagate.glb
  'source:8c40e858108995a0', // val_p_fenceagate_h.glb
  'source:9ced2ad81924f27d', // val_01_aucbarns_barn3_dec_det.glb
  'source:9e96f394b6329428', // val_01_aucyard_01_archb.glb
  'source:a0a57f7943ef0429', // val_01_trainstn_fence.glb
  'source:a0cf6881664ac936', // val_06_auction_int.glb
  'source:a643c53723eeab3f', // val_01_shippingstand.glb
  'source:ae28db4e8a8406db', // val_01_aucyard_barn.glb
  'source:bbe9384c62f4d3a9', // val_cattle_rmp_mud.glb
  'source:c097cf344232bcde', // val_06_auction_int_dc.glb
  'source:d0bb16dbc2fa6e0b', // val_gravenames.glb
  'source:d783d29c92cbf3f8', // val_05_res_c_dcl.glb
  'source:e3d0a307f73a0fc4', // val_05_church_ext.glb
  'source:edb1c0331c4cf984', // val_01_aucyard_stable2_dcl.glb
  'source:f8c55e8f4fa43385', // val_05_church_dec.glb
  'valentine:00fe3567ba830271', // val_07_resf_ext.glb
  'valentine:02b94d3957f53059', // val_04_em001.glb
  'valentine:0307eb9c36b9745b', // val_auc_dcl.glb
  'valentine:04260cbfa3ba7ac0', // val_genstore_rope.glb
  'valentine:0a88d738f8b3e039', // val_p_fenceagate_h.glb
  'valentine:14b2bf5cdda53a67', // val_07_pigpen_shad.glb
  'valentine:1babfdfe8cd4375a', // val_trainstn_int_em_hd.glb
  'valentine:1eaa0bce51e3743b', // val_03_saloon_decal_03.glb
  'valentine:22e60322b1713340', // val_p_fenceagate.glb
  'valentine:24c0c78c63cc346a', // val_07_magic_ticketbooth.glb
  'valentine:285038be82adc909', // val_03_stable_ext.glb
  'valentine:2997b4644809fbae', // val_06_pigpen.glb
  'valentine:3262217cf7aeb336', // val_07_resf_vines.glb
  'valentine:34453c0524da760b', // val_07_pigpen.glb
  'valentine:3d7303bdb5f77f77', // val_genstore_ext.glb
  'valentine:434da3e471c89552', // val_06_sign_chadwickfarm.glb
  'valentine:4481729a82f53fdc', // val_05_res_e.glb
  'valentine:47508410ee74f2ff', // val_05_res_d.glb
  'valentine:4a1ac9ae93ce4ad9', // val_03_stables_fence.glb
  'valentine:535b24a39073f3c2', // val_shrffhs_dcl.glb
  'valentine:54699040c3a1d7ca', // val_07_magiclantern_ext.glb
  'valentine:57a3efb964daa498', // val_03_jail_ext.glb
  'valentine:57f7de2949c92791', // val_05_res_e_dcl.glb
  'valentine:5c288eefbfd9e035', // val_04_em003.glb
  'valentine:5e327d90dd967d4a', // val_gallows_dtl.glb
  'valentine:5e7b9af2f4a9c10c', // val_lawoffice_dcl.glb
  'valentine:66d1c61394b1df76', // val_gunsmith_ext.glb
  'valentine:6d4672cf966268e0', // val_bank.glb
  'valentine:6ebd826b625bcb3b', // val_hotel_ext_prch.glb
  'valentine:707dfd297328323e', // val_freightstn.glb
  'valentine:70ead86b8af996e6', // val_lawoffice_ext.glb
  'valentine:714a10d6278bec94', // val_blksmth_int_detail.glb
  'valentine:7cbd24eb143b9ee6', // val_03_saloon_ext.glb
  'valentine:7d6cbda6803aced9', // val_03_footboards_dcl02.glb
  'valentine:81adeccf53707b84', // val_p_fenceagate.glb
  'valentine:84a118125a16e3f6', // val_auchouse_ext.glb
  'valentine:86925af7fd5c6a1b', // val_p_fenceagate.glb
  'valentine:89413ea50e307014', // val_07_resf_dec.glb
  'valentine:89e47fb7ea7888b6', // val_06_stairs_repair01.glb
  'valentine:8be6ce184db77292', // val_03_doctor_decal.glb
  'valentine:9e636eb10a65a17f', // val_bank_dcl01.glb
  'valentine:9f49129d5d8faf42', // val_03_saloon_decal_02.glb
  'valentine:a8570ee4fb300b01', // val_gunsmith_dcl.glb
  'valentine:add70b8f205d699e', // val_07_magiclantern_dec.glb
  'valentine:aef24b04fe24c505', // val_06_auchouseb_ext.glb
  'valentine:b21b3703be44fcab', // val_03_saloon_decal_01.glb
  'valentine:bf867eeb3ba101d0', // val_03_default_jail.glb
  'valentine:c379e40415aba12c', // val_02_em001.glb
  'valentine:c8a08ce89d90d071', // val_03_jail_decal.glb
  'valentine:c8e8401f1349491a', // val_06_aucb_dec.glb
  'valentine:c9f61db168ff21c3', // val_gallows.glb
  'valentine:cb03cea32867a99b', // val_hotel_ext.glb
  'valentine:d39386b4eb21ae1a', // val_shrffhs.glb
  'valentine:d60cb7ca455651c0', // val_02_em003.glb
  'valentine:d7513e7de5414cd0', // val_hotel_prch_dcl.glb
  'valentine:db9ae93094a388bc', // val_butcher_collapsed.glb
  'valentine:db9b9812f3d914d5', // val_blksmth_int.glb
  'valentine:dddcbc4ae5b717d1', // val_05_res_e_veg.glb
  'valentine:de064691074f853e', // val_02_em002.glb
  'valentine:e56dda763cb33ef7', // val_03_doctor_ext.glb
  'valentine:ea95816258ff5ff1', // val_genstore_dcl.glb
  'valentine:eb5b76d87c41f067', // val_ladder_01.glb
  'valentine:ed36103e4b695a6f', // val_04_em002.glb
  'valentine:f02adf080eceead6', // val_saloon2.glb
  'valentine:f0e2149972acaa83', // val_06_em001.glb
  'valentine:f7b2acd772de9604', // val_blksmth_int_dcl.glb
  'valentine:f7c867bf6c8824a0', // val_gunsmith_ladder.glb
  'valentine:f8d73f7e2c82fcca', // val_freight_dcl.glb
  'valentine:fe71a5879b866eab', // val_05_glue_02.glb
  'source:val_01_emrfencegate02x_open:2026-10-24', // val_01_emrfencegate02x_open.glb
  'authored:valentine-dressing-2026-10-21', // valentine-dressing.glb
  'authored:valentine-dressing-collision', // valentine-dressing-collision.glb
  'authored:valentine-backdrop-ground', // valentine-backdrop-ground.glb
  'authored:livery-adaptation:2026-10-24', // livery-adaptation.glb
  'authored:cinema-camp:2026-10-24', // cinema-camp.glb
  'authored:smithy-annex:2026-10-24', // smithy-annex.glb
  'authored:unfinished-house-frame:2026-10-24', // unfinished-house-frame.glb
  'authored:unfinished-house-collision:2026-10-24', // unfinished-house-collision.glb
  'authored:map-building:main-street-map-house', // map-main-street-map-house.glb
  'authored:map-building:northwest-farm-map-shed', // map-northwest-farm-map-shed.glb
  'authored:map-building:doctor-yard-map-shed', // map-doctor-yard-map-shed.glb
  'authored:map-building:store-yard-map-shed', // map-store-yard-map-shed.glb
  'source:audited-auction-gate-open', // val_01_aucgate1m_open.glb
  'authored:valentine-completion', // valentine-completion.glb
  'authored:cemetery-statue-monument', // friedhof-statue.glb
]);

export function isBasePlacement(p: WorldPlacement): boolean {
  return p.layer === 'terrain' || p.layer === 'roadsAndRails' || p.layer === 'boardwalks' || fixedPlacements.has(p.id);
}

// The completion and camp generators batch optional objects into shared placements.
// Remove nodes before raycasts, collision ownership, and scene registration.
export function selectBaseNodes(id: string, instance: Object3D): void {
  const completion = id === 'authored:valentine-completion';
  const camp = id === 'authored:cinema-camp:2026-10-24';
  if (!completion && !camp) return;
  const removed: Object3D[] = [];
  instance.traverse(node => {
    if (!('isMesh' in node)) return;
    const role = node.name;
    const fixed = completion ? /^(fenceCorral|fenceWood)/.test(role)
      : /^cinema-camp-(working-earth-clearing|tent-)/.test(role);
    if (!fixed) removed.push(node);
  });
  removed.forEach(node => node.removeFromParent());
}
