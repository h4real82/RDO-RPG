import { z } from 'zod';

export const editorRoleSchema = z.enum([
  'guest',
  'decorator',
  'modeler',
  'application_admin',
  'owner',
  'server_admin',
]);

export type EditorRole = z.infer<typeof editorRoleSchema>;

export const editorActionSchema = z.enum([
  'read',
  'preview',
  'draft:edit',
  'placements:modify',
  'geometry:modify',
  'submit',
  'approve',
  'publish',
  'revert',
  'applications:manage',
]);

export type EditorAction = z.infer<typeof editorActionSchema>;

export const editorResourceTypeSchema = z.enum([
  'target',
  'draft',
  'placement',
  'geometry',
  'application',
]);

export type EditorResourceType = z.infer<typeof editorResourceTypeSchema>;

export interface EvaluateEditorPermissionParams {
  role: EditorRole;
  action: EditorAction;
  resource?: EditorResourceType;
  userOwnedTargets?: string[];
  currentTargetId?: string;
}

/**
 * Evaluates whether an editor role has permission to execute an action on a target/resource.
 * Implements the authorization matrix defined in M0 specification section 3.2.
 */
export function evaluateEditorPermission({
  role,
  action,
  userOwnedTargets,
  currentTargetId,
}: EvaluateEditorPermissionParams): boolean {
  // Global superuser override
  if (role === 'server_admin') {
    return true;
  }

  // Read and preview are globally permitted for all authenticated and guest roles
  if (action === 'read' || action === 'preview') {
    return true;
  }

  // Guests cannot perform any mutating or submitting actions
  if (role === 'guest') {
    return false;
  }

  // Application admins only manage applications
  if (role === 'application_admin') {
    return action === 'applications:manage';
  }

  // Managing applications is reserved for application_admin and server_admin
  if (action === 'applications:manage') {
    return false;
  }

  // Helper to check target ownership / scoping when both are provided
  const isTargetScoped = (): boolean => {
    if (!currentTargetId) return true;
    if (!userOwnedTargets) return true;
    return userOwnedTargets.includes(currentTargetId);
  };

  // Decorator role
  if (role === 'decorator') {
    // Decorators can never modify geometry (walls, floors, stairs)
    if (action === 'geometry:modify') {
      return false;
    }
    // Decorators cannot approve, publish, or revert drafts
    if (action === 'approve' || action === 'publish' || action === 'revert') {
      return false;
    }
    // Allowed actions for decorator: draft:edit, placements:modify, submit (scoped)
    if (action === 'draft:edit' || action === 'placements:modify' || action === 'submit') {
      return isTargetScoped();
    }
    return false;
  }

  // Modeler role
  if (role === 'modeler') {
    // Modelers cannot approve, publish, or revert drafts
    if (action === 'approve' || action === 'publish' || action === 'revert') {
      return false;
    }
    // Allowed actions for modeler: draft:edit, placements:modify, geometry:modify, submit (scoped)
    if (
      action === 'draft:edit' ||
      action === 'placements:modify' ||
      action === 'geometry:modify' ||
      action === 'submit'
    ) {
      return isTargetScoped();
    }
    return false;
  }

  // Owner role
  if (role === 'owner') {
    // Owners have full scoped permissions over their owned targets
    if (
      action === 'draft:edit' ||
      action === 'placements:modify' ||
      action === 'geometry:modify' ||
      action === 'submit' ||
      action === 'approve' ||
      action === 'publish' ||
      action === 'revert'
    ) {
      return isTargetScoped();
    }
    return false;
  }

  return false;
}
