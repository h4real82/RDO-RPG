import { z } from 'zod';
import { vector3Schema } from './coordinates.js';

export const floorPolygonSchema = z.object({
  id: z.string().min(1),
  footprint: z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3),
  floorHoles: z.array(z.array(z.tuple([z.number().finite(), z.number().finite()])).min(3)).default([]),
  floorY: z.number().finite(),
  materialId: z.string().min(1).default('wood-planks-default'),
  classification: z.literal('authored-gameplay'),
}).strict();

export type FloorPolygon = z.infer<typeof floorPolygonSchema>;

export const wallOpeningSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['door', 'window', 'arch']),
  offset: z.number().finite().nonnegative(),
  width: z.number().finite().positive(),
  sill: z.number().finite().nonnegative(),
  height: z.number().finite().positive(),
}).strict();

export type WallOpening = z.infer<typeof wallOpeningSchema>;

export const wallSegmentSchema = z.object({
  id: z.string().min(1),
  start: z.tuple([z.number().finite(), z.number().finite()]),
  end: z.tuple([z.number().finite(), z.number().finite()]),
  thickness: z.number().finite().positive().default(0.15),
  height: z.number().finite().positive().default(2.65),
  openings: z.array(wallOpeningSchema).default([]),
  wallFade: z.boolean().default(true),
  classification: z.literal('authored-gameplay'),
}).strict();

export type WallSegment = z.infer<typeof wallSegmentSchema>;

export const connectorStairSchema = z.object({
  id: z.string().min(1),
  type: z.enum(['stair', 'ramp', 'threshold', 'connector']),
  from: vector3Schema,
  to: vector3Schema,
  width: z.number().finite().positive(),
  targetFloorId: z.string().min(1),
  targetTargetId: z.string().optional(),
  classification: z.literal('authored-gameplay'),
}).strict();

export type ConnectorStair = z.infer<typeof connectorStairSchema>;

export const collisionHullSchema = z.object({
  kind: z.enum(['mesh', 'box', 'convex', 'none']),
  walkable: z.boolean().default(false),
  blocksMovement: z.boolean().default(true),
  blocksCamera: z.boolean().default(false),
  meshAssetUrl: z.string().optional(),
}).strict();

export type CollisionHull = z.infer<typeof collisionHullSchema>;

export const visualMaterialSchema = z.object({
  textureUrl: z.string().optional(),
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  repeat: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  offset: z.tuple([z.number().finite(), z.number().finite()]).optional(),
  wallFade: z.boolean().default(false),
  keepOpaque: z.boolean().default(false),
}).strict();

export type VisualMaterial = z.infer<typeof visualMaterialSchema>;
