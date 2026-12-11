import { FOOT_KEYS } from '../input/FootControls';

export interface ActivePoi {
  id: string;
  category: string;
}

export interface InteractionMenu {
  open(message: string): void;
  close(): void;
}

export interface InteractionRuntimeOptions {
  getActivePoi(): ActivePoi | undefined;
  /** True when F is currently bound to a reachable indoor exit. */
  isExitPriority?: () => boolean;
  onExit?: () => void;
  menu: InteractionMenu | undefined;
  onInteract?: (poi: ActivePoi) => void;
  onUnclaimedInteract?: () => void;
}

export class InteractionRuntime {
  constructor(private readonly options: InteractionRuntimeOptions) {}

  handleKey(event: KeyboardEvent): void {
    try {
      if (!event || typeof event.key!=='string' || event.defaultPrevented || event.isComposing
        || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.repeat && event.key.toLowerCase()===FOOT_KEYS.interact) return;
      if (event.key === FOOT_KEYS.menu) {
        event.preventDefault?.();
        this.options.menu?.close();
        return;
      }
      if (event.key === 'Tab') {
        return;
      }
      if (event.key.toLowerCase() !== FOOT_KEYS.interact) return;
      event.preventDefault?.();
      if (this.options.isExitPriority?.()) {
        this.options.onExit?.();
        return;
      }
      const poi = this.options.getActivePoi();
      if (!poi) {
        this.options.onUnclaimedInteract?.();
        return;
      }
      if (this.options.onInteract) { this.options.onInteract(poi); return; }
      this.options.menu?.open(`Interaktion für „${poi.id}“ ist noch nicht verfügbar.`);
    } catch (error) {
      console.error('Could not process interaction input.', error);
    }
  }
}
