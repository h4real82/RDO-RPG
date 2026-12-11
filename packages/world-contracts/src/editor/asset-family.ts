export type EditorAssetApproval = 'draft' | 'approved';
export type EditorAssetEnvironment = 'indoor' | 'outdoor' | 'unknown';

export interface EditorAssetLod {
  id: string;
  level: number | null;
  url: string | null;
  status: EditorAssetApproval;
  verified: boolean;
  sha256?: string;
  size?: number;
}

export interface EditorAssetFamily {
  id: string;
  name: string;
  category: string;
  environment: EditorAssetEnvironment;
  status: EditorAssetApproval;
  revision: string;
  url: string | null;
  productionUrl: string | null;
  thumbnailUrl?: string;
  releaseReady: boolean;
  issue?: string;
  lods: EditorAssetLod[];
}
