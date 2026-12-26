import type { AdminAssetRecord } from './admin.js';

export interface AssetFolderNode {
  path: string;
  label: string;
  children?: AssetFolderNode[];
}

export const ALL_ASSETS_PATH = '';
export const UPLOADED_FOLDER_PATH = 'Neu hochgeladen';
export const LEGACY_FOLDER_PATH = 'Altbestand / Unsortiert';

/**
 * Canonical library folder hierarchy matching `review/library/`
 * and `gameplayProperties.sourceRelativePath` in `ag-valentine-assets.json`.
 */
export const LIBRARY_FOLDER_TREE: AssetFolderNode[] = [
  {
    path: '3D Modelle',
    label: '3D Modelle',
    children: [
      {
        path: '3D Modelle/Außenbereich',
        label: 'Außenbereich',
        children: [
          { path: '3D Modelle/Außenbereich/Dekoration', label: 'Dekoration' },
          { path: '3D Modelle/Außenbereich/Objekte', label: 'Objekte' },
          { path: '3D Modelle/Außenbereich/Umgebung', label: 'Umgebung' },
        ],
      },
      { path: '3D Modelle/Fahrzeuge', label: 'Fahrzeuge' },
      {
        path: '3D Modelle/Innenbereich',
        label: 'Innenbereich',
        children: [
          { path: '3D Modelle/Innenbereich/Dekoration', label: 'Dekoration' },
          { path: '3D Modelle/Innenbereich/Möbel', label: 'Möbel' },
          { path: '3D Modelle/Innenbereich/Objekte', label: 'Objekte' },
        ],
      },
      {
        path: '3D Modelle/Lebewesen',
        label: 'Lebewesen',
        children: [
          { path: '3D Modelle/Lebewesen/Andere', label: 'Andere' },
          { path: '3D Modelle/Lebewesen/Menschlich', label: 'Menschlich' },
          { path: '3D Modelle/Lebewesen/Tiere', label: 'Tiere' },
        ],
      },
      {
        path: '3D Modelle/Verbrauchsgegenstände',
        label: 'Verbrauchsgegenstände',
        children: [
          { path: '3D Modelle/Verbrauchsgegenstände/Hilfsmittel', label: 'Hilfsmittel' },
          { path: '3D Modelle/Verbrauchsgegenstände/Lebensmittel', label: 'Lebensmittel' },
          { path: '3D Modelle/Verbrauchsgegenstände/Medizin', label: 'Medizin' },
          { path: '3D Modelle/Verbrauchsgegenstände/Munition', label: 'Munition' },
        ],
      },
      {
        path: '3D Modelle/Waffen',
        label: 'Waffen',
        children: [
          { path: '3D Modelle/Waffen/Handwaffen', label: 'Handwaffen' },
          { path: '3D Modelle/Waffen/Hauptwaffen', label: 'Hauptwaffen' },
          { path: '3D Modelle/Waffen/Zweitwaffen', label: 'Zweitwaffen' },
        ],
      },
    ],
  },
  {
    path: 'Strukturen',
    label: 'Strukturen',
    children: [
      { path: 'Strukturen/Materialien', label: 'Materialien' },
      { path: 'Strukturen/Texturen', label: 'Texturen' },
    ],
  },
  { path: UPLOADED_FOLDER_PATH, label: UPLOADED_FOLDER_PATH },
];

function collectLeafAndBranchPaths(nodes: AssetFolderNode[], out: { path: string; label: string }[]): void {
  for (const node of nodes) {
    if (!node.children || node.children.length === 0) {
      out.push({ path: node.path, label: node.path.replace(/\//g, ' / ') });
    } else {
      collectLeafAndBranchPaths(node.children, out);
    }
  }
}

export const ASSIGNABLE_ASSET_FOLDERS: { path: string; label: string }[] = (() => {
  const list: { path: string; label: string }[] = [];
  collectLeafAndBranchPaths(LIBRARY_FOLDER_TREE, list);
  return list;
})();

const KNOWN_ASSIGNABLE_PATHS = new Set(ASSIGNABLE_ASSET_FOLDERS.map(f => f.path));

export function normalizeFolderPath(raw: string): string {
  return raw.replace(/\\/g, '/').replace(/^\/+|\/+$/g, '').trim();
}

/**
 * Resolves the canonical library folder path for any asset record.
 * Precedence:
 *  1. Explicit `gameplayProperties.folderPath`
 *  2. `gameplayProperties.sourceRelativePath` (directory part; maps `meshy-7.1/*` human models to Menschlich)
 *  3. `gameplayProperties.uploadSource === 'online_asset_manager'` -> `Neu hochgeladen`
 *  4. Fallback -> `Altbestand / Unsortiert`
 */
export function resolveAssetFolderPath(asset: Pick<AdminAssetRecord, 'slug' | 'assetType' | 'gameplayProperties'>): string {
  const gp = asset.gameplayProperties ?? {};

  if (typeof gp.folderPath === 'string' && gp.folderPath.trim()) {
    const normalized = normalizeFolderPath(gp.folderPath);
    if (KNOWN_ASSIGNABLE_PATHS.has(normalized)) return normalized;
  }

  if (typeof gp.sourceRelativePath === 'string' && gp.sourceRelativePath.trim()) {
    const rel = normalizeFolderPath(gp.sourceRelativePath);
    const parts = rel.split('/');
    parts.pop(); // drop file name
    const dir = parts.join('/');
    if (dir === 'meshy-7.1' && asset.slug?.includes('human')) {
      return '3D Modelle/Lebewesen/Menschlich';
    }
    if (KNOWN_ASSIGNABLE_PATHS.has(dir)) {
      return dir;
    }
  }

  if (gp.uploadSource === 'online_asset_manager') {
    return UPLOADED_FOLDER_PATH;
  }

  return LEGACY_FOLDER_PATH;
}

/**
 * Checks whether an asset belongs to a folder path (including descendants).
 */
export function assetMatchesFolder(
  asset: Pick<AdminAssetRecord, 'slug' | 'assetType' | 'gameplayProperties'>,
  selectedFolder: string
): boolean {
  if (!selectedFolder) return true;
  const folder = resolveAssetFolderPath(asset);
  return folder === selectedFolder || folder.startsWith(`${selectedFolder}/`);
}

/**
 * Computes recursive asset counts for every folder path in the tree.
 * Key `''` stores the total asset count.
 */
export function buildFolderTreeCounts(
  assets: readonly Pick<AdminAssetRecord, 'slug' | 'assetType' | 'gameplayProperties'>[]
): Map<string, number> {
  const counts = new Map<string, number>();
  counts.set(ALL_ASSETS_PATH, assets.length);

  for (const asset of assets) {
    const folder = resolveAssetFolderPath(asset);
    const parts = folder.split('/');
    for (let i = 1; i <= parts.length; i++) {
      const prefix = parts.slice(0, i).join('/');
      counts.set(prefix, (counts.get(prefix) ?? 0) + 1);
    }
  }
  return counts;
}
