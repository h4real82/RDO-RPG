import {
  ALL_ASSETS_PATH,
  LIBRARY_FOLDER_TREE,
  type AssetFolderNode,
} from '@rdo-rpg/shared';

function esc(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export interface RenderFolderTreeOptions {
  selectedFolder: string;
  expandedFolders: ReadonlySet<string>;
  counts: ReadonlyMap<string, number>;
}

function renderNode(node: AssetFolderNode, depth: number, opts: RenderFolderTreeOptions): string {
  const hasChildren = Array.isArray(node.children) && node.children.length > 0;
  const isExpanded = hasChildren && opts.expandedFolders.has(node.path);
  const isSelected = opts.selectedFolder === node.path;
  const count = opts.counts.get(node.path) ?? 0;
  const indentPx = 10 + depth * 16;

  const row = `
    <div class="rdo-am-tree-row${isSelected ? ' is-active' : ''}" style="padding-left:${indentPx}px">
      ${hasChildren
        ? `<button type="button" class="rdo-am-tree-toggle" data-action="toggle-folder" data-folder-path="${esc(node.path)}" aria-expanded="${isExpanded}" aria-label="${esc(node.label)} auf-/zuklappen">${isExpanded ? '▾' : '▸'}</button>`
        : `<span class="rdo-am-tree-spacer" aria-hidden="true"></span>`
      }
      <button type="button" class="rdo-am-tree-btn" data-action="select-folder" data-folder-path="${esc(node.path)}" ${isSelected ? 'aria-current="true"' : ''}>
        <span class="rdo-am-tree-label">${esc(node.label)}</span>
        <span class="rdo-am-tree-count">${count}</span>
      </button>
    </div>
  `;

  if (!hasChildren || !isExpanded) return row;
  return row + node.children!.map(child => renderNode(child, depth + 1, opts)).join('');
}

export function renderAssetFolderTree(opts: RenderFolderTreeOptions): string {
  const totalCount = opts.counts.get(ALL_ASSETS_PATH) ?? 0;
  const isAllSelected = opts.selectedFolder === ALL_ASSETS_PATH;

  return `
    <aside class="rdo-am-tree" aria-label="Ordnerstruktur der Asset-Bibliothek">
      <div class="rdo-am-panel-title">ORDNERSTRUKTUR</div>
      <nav class="rdo-am-tree-nav">
        <div class="rdo-am-tree-row${isAllSelected ? ' is-active' : ''}" style="padding-left:10px">
          <span class="rdo-am-tree-spacer" aria-hidden="true"></span>
          <button type="button" class="rdo-am-tree-btn" data-action="select-folder" data-folder-path="" ${isAllSelected ? 'aria-current="true"' : ''}>
            <span class="rdo-am-tree-label">Alle Assets</span>
            <span class="rdo-am-tree-count">${totalCount}</span>
          </button>
        </div>
        ${LIBRARY_FOLDER_TREE.map(node => renderNode(node, 0, opts)).join('')}
      </nav>
    </aside>
  `;
}
