export class EditorHelpOverlay {
  private element: HTMLElement | null = null;
  private isOpenState = false;

  get isOpen(): boolean {
    return this.isOpenState;
  }

  toggle(container: HTMLElement = document.body): void {
    if (this.isOpen) {
      this.close();
    } else {
      this.open(container);
    }
  }

  open(container: HTMLElement = document.body): void {
    if (this.isOpen) return;

    const overlay = document.createElement('div');
    overlay.className = 'rdo-editor-help-overlay';
    overlay.setAttribute('role', 'dialog');
    overlay.setAttribute('aria-label', 'Editor Tastenbelegung & Hilfe');

    overlay.innerHTML = `
      <div class="rdo-editor-help-dialog">
        <header class="rdo-editor-help-header">
          <h2>Tastenbelegung & Steuerung</h2>
          <button type="button" class="rdo-editor-help-close" aria-label="Schließen">&times;</button>
        </header>
        <div class="rdo-editor-help-body">
          <section class="rdo-editor-help-section">
            <h3>Kamerasteuerung</h3>
            <dl>
              <div><dt>W, A, S, D</dt><dd>Kameraansicht verschieben (Pan)</dd></div>
              <div><dt>Q / E</dt><dd>Ansicht um 45° drehen</dd></div>
              <div><dt>Rechte Maustaste (ziehen)</dt><dd>Freie Kamera-Rotation (Orbit)</dd></div>
              <div><dt>Mausrad</dt><dd>Cursoranker-Zoom (auf Mauszeiger)</dd></div>
            </dl>
          </section>
          <section class="rdo-editor-help-section">
            <h3>Objektbearbeitung</h3>
            <dl>
              <div><dt>Linksklick (ziehen)</dt><dd>Objekt über Bodenebene bewegen</dd></div>
              <div><dt>Blauer Gizmo-Ring</dt><dd>Objekt drehen (15°-Schritte)</dd></div>
              <div><dt>Grüner Gizmo-Pfeil</dt><dd>Höhe verändern (Elevation)</dd></div>
              <div><dt>Gelbe Gizmo-Ecken</dt><dd>Möbelstück skalieren</dd></div>
              <div><dt>Rechtsklick</dt><dd>Kontextmenü (Duplizieren, Drehen, Boden)</dd></div>
              <div><dt>Entf / Backspace</dt><dd>Ausgewähltes Objekt löschen</dd></div>
            </dl>
          </section>
          <section class="rdo-editor-help-section">
            <h3>Allgemein</h3>
            <dl>
              <div><dt>Strg + Z / Strg + Y</dt><dd>Rückgängig / Wiederholen</dd></div>
              <div><dt>Escape</dt><dd>Drag abbrechen / Menü schließen / Auswahl aufheben</dd></div>
              <div><dt>? oder H</dt><dd>Dieses Hilfemenü ein-/ausblenden</dd></div>
            </dl>
          </section>
        </div>
      </div>
    `;

    const closeBtn = overlay.querySelector<HTMLButtonElement>('.rdo-editor-help-close');
    closeBtn?.addEventListener('click', () => this.close());

    overlay.addEventListener('click', event => {
      if (event.target === overlay) this.close();
    });

    container.append(overlay);
    this.element = overlay;
    this.isOpenState = true;
  }

  close(): void {
    if (this.element) {
      this.element.remove();
      this.element = null;
    }
    this.isOpenState = false;
  }
}
