export interface InputStackCallbacks {
  isDragActive?: () => boolean;
  cancelDrag?: () => void;
  isOverlayOpen?: () => boolean;
  closeOverlay?: () => void;
  isObjectSelected?: () => boolean;
  deselectObject?: () => void;
  exitEditor?: () => void;
  onUndo?: () => void;
  onRedo?: () => void;
  onDeleteSelected?: () => void;
  onToggleHelp?: () => void;
  onPan?: (dx: number, dz: number) => void;
  onRotateStep?: (direction: 'left' | 'right') => void;
  onToggleRotateMode?: () => void;
  onFocusSelected?: () => void;
}

export class EditorInputStack {
  private canvasFocused = false;
  private callbacks: InputStackCallbacks;

  constructor(callbacks: InputStackCallbacks = {}) {
    this.callbacks = callbacks;
  }

  setCanvasFocused(focused: boolean): void {
    this.canvasFocused = focused;
  }

  isCanvasFocused(): boolean {
    return this.canvasFocused;
  }

  /**
   * Prüft, ob das Event aus einem Formulareingabefeld stammt (Input Guard).
   */
  isFormInputElement(target: unknown): boolean {
    if (!target || typeof target !== 'object') return false;
    const tag = (target as { tagName?: string }).tagName?.toLowerCase();
    const isContentEditable = Boolean((target as { isContentEditable?: boolean }).isContentEditable);
    return tag === 'input' || tag === 'textarea' || tag === 'select' || isContentEditable;
  }

  /**
   * Behandelt Keydown-Events unter Beachtung des LIFO-Stacks und des Input Guards.
   * Gibt true zurück, wenn das Event konsumiert wurde (preventDefault).
   */
  handleKeyDown(event: KeyboardEvent): boolean {
    // Wenn in Formularfeld getippt wird: Alles ignorieren!
    if (this.isFormInputElement(event.target)) {
      return false;
    }

    // Escape-Taste: Gestaffelter LIFO-Stack
    if (event.key === 'Escape') {
      return this.handleEscape();
    }

    // Undo / Redo
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'z') {
      if (event.shiftKey) {
        this.callbacks.onRedo?.();
      } else {
        this.callbacks.onUndo?.();
      }
      return true;
    }
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'y') {
      this.callbacks.onRedo?.();
      return true;
    }

    // Hilfe Overlay ('?' oder 'h')
    if (event.key === '?' || event.key.toLowerCase() === 'h') {
      this.callbacks.onToggleHelp?.();
      return true;
    }

    // Löschen
    if (event.key === 'Delete' || event.key === 'Backspace') {
      this.callbacks.onDeleteSelected?.();
      return true;
    }

    // Kamerasteuerung nur wenn Canvas fokussiert ist
    if (this.canvasFocused) {
      const key = event.key.toLowerCase();
      if (key === 'w') {
        this.callbacks.onPan?.(0, -1);
        return true;
      }
      if (key === 's') {
        this.callbacks.onPan?.(0, 1);
        return true;
      }
      if (key === 'a') {
        this.callbacks.onPan?.(-1, 0);
        return true;
      }
      if (key === 'd') {
        this.callbacks.onPan?.(1, 0);
        return true;
      }
      if (key === 'q') {
        this.callbacks.onRotateStep?.('left');
        return true;
      }
      if (key === 'e') {
        this.callbacks.onRotateStep?.('right');
        return true;
      }
      if (key === 'r') {
        this.callbacks.onToggleRotateMode?.();
        return true;
      }
      if (key === 'f') {
        this.callbacks.onFocusSelected?.();
        return true;
      }
    }

    return false;
  }

  /**
   * LIFO-Abarbeitung der Escape-Taste:
   * Stufe 1: Aktiver Drag -> Abbruch
   * Stufe 2: Overlay/Menü offen -> Schließen
   * Stufe 3: Objekt selektiert -> Deselect
   * Stufe 4: Alles neutral -> Editor verlassen
   */
  handleEscape(): boolean {
    // Stufe 1: Drag aktiv
    if (this.callbacks.isDragActive?.()) {
      this.callbacks.cancelDrag?.();
      return true;
    }

    // Stufe 2: Overlay / Kontextmenü offen
    if (this.callbacks.isOverlayOpen?.()) {
      this.callbacks.closeOverlay?.();
      return true;
    }

    // Stufe 3: Objekt selektiert
    if (this.callbacks.isObjectSelected?.()) {
      this.callbacks.deselectObject?.();
      return true;
    }

    // Stufe 4: Neutraler Zustand -> Exit
    if (this.callbacks.exitEditor) {
      this.callbacks.exitEditor();
      return true;
    }

    return false;
  }
}
