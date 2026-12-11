// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { EditorInputStack } from './EditorInputStack';

describe('EditorInputStack', () => {
  it('blockiert Shortcuts strikt, wenn ein Formularelement fokussiert ist', () => {
    const onPan = vi.fn();
    const stack = new EditorInputStack({ onPan });
    stack.setCanvasFocused(true);

    const inputElement = document.createElement('input');
    const event = new KeyboardEvent('keydown', { key: 'w' });
    Object.defineProperty(event, 'target', { value: inputElement, writable: false });

    const handled = stack.handleKeyDown(event);
    expect(handled).toBe(false);
    expect(onPan).not.toHaveBeenCalled();
  });

  it('führt WASD nur aus, wenn Canvas fokussiert ist', () => {
    const onPan = vi.fn();
    const stack = new EditorInputStack({ onPan });

    const canvas = document.createElement('canvas');
    const eventW = new KeyboardEvent('keydown', { key: 'w' });
    Object.defineProperty(eventW, 'target', { value: canvas, writable: false });

    // Noch nicht fokussiert
    stack.setCanvasFocused(false);
    expect(stack.handleKeyDown(eventW)).toBe(false);
    expect(onPan).not.toHaveBeenCalled();

    // Nun fokussiert
    stack.setCanvasFocused(true);
    expect(stack.handleKeyDown(eventW)).toBe(true);
    expect(onPan).toHaveBeenCalledWith(0, -1);
  });

  it('arbeitet den gestaffelten LIFO-Escape-Stack streng von oben nach unten ab', () => {
    let dragActive = true;
    let overlayOpen = true;
    let objectSelected = true;
    const cancelDrag = vi.fn(() => { dragActive = false; });
    const closeOverlay = vi.fn(() => { overlayOpen = false; });
    const deselectObject = vi.fn(() => { objectSelected = false; });
    const exitEditor = vi.fn();

    const stack = new EditorInputStack({
      isDragActive: () => dragActive,
      cancelDrag,
      isOverlayOpen: () => overlayOpen,
      closeOverlay,
      isObjectSelected: () => objectSelected,
      deselectObject,
      exitEditor
    });

    // 1. Drücken von Escape -> Stufe 1: Cancel Drag
    expect(stack.handleEscape()).toBe(true);
    expect(cancelDrag).toHaveBeenCalledTimes(1);
    expect(closeOverlay).not.toHaveBeenCalled();
    expect(deselectObject).not.toHaveBeenCalled();
    expect(exitEditor).not.toHaveBeenCalled();

    // 2. Drücken von Escape -> Stufe 2: Close Overlay
    expect(stack.handleEscape()).toBe(true);
    expect(closeOverlay).toHaveBeenCalledTimes(1);
    expect(deselectObject).not.toHaveBeenCalled();
    expect(exitEditor).not.toHaveBeenCalled();

    // 3. Drücken von Escape -> Stufe 3: Deselect Object
    expect(stack.handleEscape()).toBe(true);
    expect(deselectObject).toHaveBeenCalledTimes(1);
    expect(exitEditor).not.toHaveBeenCalled();

    // 4. Drücken von Escape -> Stufe 4: Exit Editor
    expect(stack.handleEscape()).toBe(true);
    expect(exitEditor).toHaveBeenCalledTimes(1);
  });
});
