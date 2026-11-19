import { describe, expect, it } from 'vitest';
import { Raycaster, Vector3 } from 'three';
import { EditorWallGizmo } from './EditorWallGizmo';
import type { WallSegmentData } from './EditorPolygonHelper';

describe('EditorWallGizmo', () => {
  const sampleSegments: WallSegmentData[] = [
    {
      id: 'wall-1',
      start: [0, 0],
      end: [5, 0],
      thickness: 0.15,
      height: 2.65
    },
    {
      id: 'wall-2',
      start: [5, 0],
      end: [5, 5],
      thickness: 0.15,
      height: 2.65
    }
  ];

  it('builds connected vertex nodes and moves connected segments together', () => {
    const gizmo = new EditorWallGizmo();
    gizmo.setSegments(sampleSegments, 120.6);

    const vertex = gizmo.getSelectedVertex() ?? Array.from((gizmo as any).vertices.values())[1];
    expect(vertex).toBeTruthy();
    // Vertex at (5, 0) is connected to both wall-1 and wall-2
    const sharedVertex = Array.from((gizmo as any).vertices.values()).find((v: any) => v.x === 5 && v.z === 0);
    expect(sharedVertex).toBeTruthy();
    expect((sharedVertex as any).connectedSegments.length).toBe(2);

    // Simulate drag of vertex (5, 0) to (6, 1)
    const raycaster = new Raycaster();
    raycaster.ray.origin.set(6, 125, 1);
    raycaster.ray.direction.set(0, -1, 0);

    const dragState = gizmo.startDragVertex((sharedVertex as any).id, raycaster);
    expect(dragState).toBeTruthy();

    const result = gizmo.updateDragVertex(dragState!, raycaster, true);
    expect(result).toBeTruthy();
    expect(result?.x).toBe(6);
    expect(result?.z).toBe(1);

    // Check that both segments now end/start at (6, 1)
    const segments = gizmo.getSegments();
    const seg1 = segments.find(s => s.id === 'wall-1')!;
    const seg2 = segments.find(s => s.id === 'wall-2')!;
    expect(seg1.end).toEqual([6, 1]);
    expect(seg2.start).toEqual([6, 1]);

    gizmo.endDrag();
    gizmo.dispose();
  });

  it('splits a segment into two parts and inserts a new vertex', () => {
    const gizmo = new EditorWallGizmo();
    gizmo.setSegments(sampleSegments, 120.6);

    const success = gizmo.splitSegment('wall-1', [2.5, 0]);
    expect(success).toBe(true);

    const segments = gizmo.getSegments();
    expect(segments.length).toBe(3);
    expect(segments.some(s => s.id.includes('part1'))).toBe(true);
    expect(segments.some(s => s.id.includes('part2'))).toBe(true);

    gizmo.dispose();
  });

  it('removes a vertex and fuses adjacent wall segments', () => {
    const gizmo = new EditorWallGizmo();
    gizmo.setSegments(sampleSegments, 120.6);

    const sharedVertex = Array.from((gizmo as any).vertices.values()).find((v: any) => v.x === 5 && v.z === 0);
    expect(sharedVertex).toBeTruthy();

    const success = gizmo.removeVertex((sharedVertex as any).id);
    expect(success).toBe(true);

    const segments = gizmo.getSegments();
    expect(segments.length).toBe(1);
    expect(segments[0].start).toEqual([0, 0]);
    expect(segments[0].end).toEqual([5, 5]);

    gizmo.dispose();
  });
});
