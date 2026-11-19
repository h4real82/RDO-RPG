import { describe, expect, it } from 'vitest';
import { evaluateEditorPermission } from '../src/editor/roles.js';

describe('Editor Role Matrix & Permission Evaluation Contract', () => {
  it('server_admin has global override permission for all actions and resources', () => {
    expect(evaluateEditorPermission({ role: 'server_admin', action: 'read' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'server_admin', action: 'geometry:modify' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'server_admin', action: 'publish' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'server_admin', action: 'applications:manage' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'server_admin', action: 'revert' })).toBe(true);
  });

  it('guest can only read and preview', () => {
    expect(evaluateEditorPermission({ role: 'guest', action: 'read' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'guest', action: 'preview' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'guest', action: 'draft:edit' })).toBe(false);
    expect(evaluateEditorPermission({ role: 'guest', action: 'placements:modify' })).toBe(false);
    expect(evaluateEditorPermission({ role: 'guest', action: 'geometry:modify' })).toBe(false);
    expect(evaluateEditorPermission({ role: 'guest', action: 'submit' })).toBe(false);
    expect(evaluateEditorPermission({ role: 'guest', action: 'publish' })).toBe(false);
  });

  it('decorator can edit drafts and placements, but CANNOT modify geometry or publish', () => {
    const context = {
      role: 'decorator' as const,
      userOwnedTargets: ['valentine:hotel:upper'],
      currentTargetId: 'valentine:hotel:upper',
    };

    expect(evaluateEditorPermission({ ...context, action: 'draft:edit' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'placements:modify' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'submit' })).toBe(true);

    // Forbidden for decorator:
    expect(evaluateEditorPermission({ ...context, action: 'geometry:modify' })).toBe(false);
    expect(evaluateEditorPermission({ ...context, action: 'approve' })).toBe(false);
    expect(evaluateEditorPermission({ ...context, action: 'publish' })).toBe(false);
    expect(evaluateEditorPermission({ ...context, action: 'revert' })).toBe(false);
  });

  it('decorator cannot edit outside assigned targets', () => {
    const unassignedContext = {
      role: 'decorator' as const,
      userOwnedTargets: ['valentine:hotel:upper'],
      currentTargetId: 'valentine:saloon:ground',
    };

    expect(evaluateEditorPermission({ ...unassignedContext, action: 'draft:edit' })).toBe(false);
    expect(evaluateEditorPermission({ ...unassignedContext, action: 'placements:modify' })).toBe(false);
  });

  it('modeler can modify geometry, placements and submit drafts within assigned targets', () => {
    const context = {
      role: 'modeler' as const,
      userOwnedTargets: ['valentine:hotel:upper'],
      currentTargetId: 'valentine:hotel:upper',
    };

    expect(evaluateEditorPermission({ ...context, action: 'geometry:modify' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'placements:modify' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'submit' })).toBe(true);

    // Modelers cannot self-approve or publish
    expect(evaluateEditorPermission({ ...context, action: 'approve' })).toBe(false);
    expect(evaluateEditorPermission({ ...context, action: 'publish' })).toBe(false);
  });

  it('owner can approve, publish and revert for their assigned targets', () => {
    const context = {
      role: 'owner' as const,
      userOwnedTargets: ['valentine:hotel:upper'],
      currentTargetId: 'valentine:hotel:upper',
    };

    expect(evaluateEditorPermission({ ...context, action: 'approve' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'publish' })).toBe(true);
    expect(evaluateEditorPermission({ ...context, action: 'revert' })).toBe(true);
  });

  it('application_admin can exclusively manage applications', () => {
    expect(evaluateEditorPermission({ role: 'application_admin', action: 'applications:manage' })).toBe(true);
    expect(evaluateEditorPermission({ role: 'application_admin', action: 'draft:edit' })).toBe(false);
    expect(evaluateEditorPermission({ role: 'application_admin', action: 'publish' })).toBe(false);
  });
});
