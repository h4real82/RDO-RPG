export type AssetUploadFileKind = 'model' | 'texture';
export type AssetUploadEnvironment = 'indoor' | 'outdoor' | 'unknown';
export type AssetUploadCollisionKind = 'box' | 'cylinder' | 'convex_hull' | 'character_capsule' | 'none';

export interface AssetUploadDuplicateMatch {
  source: 'admin_db' | 'ag_catalog' | 'glb_inventory';
  id: string;
  name: string;
  path?: string;
}

export interface AssetUploadAnalysisReport {
  uploadId: string;
  originalFileName: string;
  assetType: AssetUploadFileKind;
  sha256: string;
  fileSizeBytes: number;
  suggestedSlug: string;
  suggestedName: string;
  suggestedCategory: string;
  suggestedEnvironment: AssetUploadEnvironment;
  suggestedCollisionKind: AssetUploadCollisionKind;
  duplicateMatches: AssetUploadDuplicateMatch[];
  triangleCount: number;
  vertexCount: number;
  textureCount: number;
  imageCount: number;
  materialCount: number;
  hasUV: boolean;
  hasNormal: boolean;
  hasSkin: boolean;
  jointCount: number;
  animationClips: string[];
  hasCollisionNode: boolean;
  compression: {
    draco: boolean;
    meshopt: boolean;
    ktx2: boolean;
    webp: boolean;
  };
  boundingBox: {
    min: [number, number, number];
    max: [number, number, number];
    size: [number, number, number];
  } | null;
  minY: number | null;
  isGrounded: boolean;
  whitePlaceholderDetected: boolean;
  gltfErrors: string[];
  gltfWarnings: string[];
  blockingReasons: string[];
  readyForDraft: boolean;
  analyzedAt: string;
}

export interface AssetUploadCommitRequest {
  uploadId: string;
  slug: string;
  name: string;
  category: string;
  folderPath?: string;
  environment?: AssetUploadEnvironment;
  collisionKind?: AssetUploadCollisionKind;
  tags?: string[];
}

export interface AssetUploadCommitResponse {
  ok: true;
  uploadId: string;
  id: string;
  slug: string;
  url: string;
  sha256: string;
  status: 'draft';
  fileSizeBytes: number;
}
