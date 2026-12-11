import { VenueDialog } from './VenueDialog';
import { MazdaVehicleAudio } from './MazdaVehicleAudio';
import './Venues.css';

export type VehicleRole = 'driver' | 'passenger';

export interface RadioStation {
  id: string;
  name: string;
  genre: string;
  freq: string;
}

export const RADIO_STATIONS: RadioStation[] = [
  { id: 'frontier_country', name: 'Frontier Country FM', genre: 'Classic Western & Banjo', freq: '89.4 MHz' },
  { id: 'outlaw_rock', name: 'Outlaw Garage Rock', genre: 'Vintage Rock & Distortion', freq: '94.2 MHz' },
  { id: 'honky_tonk', name: 'Valentine Honky-Tonk', genre: 'Saloon Piano & Fiddle', freq: '102.1 MHz' },
  { id: 'valley_synth', name: 'Cumberland Valley Synth', genre: '80s Synthwave Special', freq: '106.8 MHz' }
];

export interface MazdaVehicleCallbacks {
  onChanged?: () => void;
  onClose?: () => void;
  onGarageDoorToggled?: (isOpen: boolean) => void;
}

/**
 * Fallback garage-door prompt for the doctor-yard shed plus the shared engine
 * audio. It intentionally has no cockpit card any more: entering the barn-find
 * switches to the real 3D first-person cockpit, and the escort stops are only
 * discovered in world space while parked.
 */
export class MazdaVehicleDialog {
  private dialog?: VenueDialog;
  private isGarageDoorOpen = false;
  private readonly _audio = new MazdaVehicleAudio();

  constructor(
    private readonly parent: HTMLElement,
    private readonly callbacks: MazdaVehicleCallbacks = {}
  ) {}

  get isOpen(): boolean {
    return Boolean(this.dialog?.isOpen);
  }

  private readonly garageDoorListeners: ((isOpen: boolean) => void)[] = [];

  get isDoorOpen(): boolean {
    return this.isGarageDoorOpen;
  }

  get audio(): MazdaVehicleAudio {
    return this._audio;
  }

  setGarageDoorListener(listener: (isOpen: boolean) => void): void {
    this.garageDoorListeners.push(listener);
  }

  setGarageDoorOpen(open: boolean): void {
    this.isGarageDoorOpen = open;
    void this._audio.playGarageDoor(open);
    this.callbacks.onGarageDoorToggled?.(open);
    for (const listener of this.garageDoorListeners) {
      try {
        listener(open);
      } catch (err) {
        console.error('[MazdaVehicleDialog] Error in garage door listener:', err);
      }
    }
  }

  close(): void {
    try {
      this._audio.stopEngine();
      this.dialog?.close();
      this.dialog = undefined;
      this.callbacks.onClose?.();
      this.callbacks.onChanged?.();
    } catch (err) {
      console.error('[MazdaVehicleDialog] Error closing dialog:', err);
    }
  }

  /**
   * Opens the garage door prompt. In the running game the runtime toggles the
   * roller door directly, so this stays a defensive fallback only.
   */
  openGarageDoorPrompt(): void {
    try {
      this.dialog?.close();
      const content = document.createElement('div');
      content.className = 'venue-dialog__content';

      const title = document.createElement('h3');
      title.className = 'venue-dialog__title';
      title.textContent = 'Scheunentor (Doctor-Hinterhof)';
      content.appendChild(title);

      const desc = document.createElement('p');
      desc.className = 'venue-dialog__text';

      if (!this.isGarageDoorOpen) {
        desc.textContent =
          'Ein wuchtiges, verriegeltes Rolltor verschließt die kleine Scheune im Hinterhof des Drug Stores. Durch die Lamellen kann man nicht hineinsehen.';
        content.appendChild(desc);

        const openBtn = document.createElement('button');
        openBtn.className = 'venue-dialog__btn venue-dialog__btn--primary';
        openBtn.textContent = 'Garagentor öffnen';
        openBtn.addEventListener('click', () => {
          this.setGarageDoorOpen(true);
          this.openGarageDoorPrompt();
        });
        content.appendChild(openBtn);
      } else {
        desc.innerHTML =
          '<strong>Das Scheunentor steht weit offen!</strong><br/>Im staubigen Dämmerlicht steht ein roter 1990er <strong>Mazda 323F (deutsche Linkslenker-Version)</strong> mit ausgeklappten Scheinwerfern und stark ausgeblichenem, matt-kreidigem Lack.';
        content.appendChild(desc);

        const hint = document.createElement('p');
        hint.className = 'venue-dialog__text';
        hint.textContent =
          'Der Wagen steht startklar. Am Fahrzeug steigst du mit [F] ein und fährst in der Egoperspektive los.';
        content.appendChild(hint);

        const closeDoorBtn = document.createElement('button');
        closeDoorBtn.className = 'venue-dialog__btn venue-dialog__btn--secondary';
        closeDoorBtn.textContent = 'Garagentor schließen';
        closeDoorBtn.addEventListener('click', () => {
          this.setGarageDoorOpen(false);
          this.openGarageDoorPrompt();
        });
        content.appendChild(closeDoorBtn);
      }

      this.dialog = new VenueDialog(this.parent, 'Kleine Scheune (Valentine Hinterhof)', () => {
        this.dialog = undefined;
        this.callbacks.onClose?.();
      });
      this.dialog.content.append(content);
      this.callbacks.onChanged?.();
    } catch (err) {
      console.error('[MazdaVehicleDialog] Error in openGarageDoorPrompt:', err);
    }
  }

  dispose(): void {
    this.close();
    this._audio.dispose();
  }
}
