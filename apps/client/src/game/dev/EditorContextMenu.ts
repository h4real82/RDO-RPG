export interface ContextMenuItem {
  id: string;
  label: string;
  disabled?: boolean;
  children?: ContextMenuItem[];
  run?: () => void;
}

export class EditorContextMenu {
  private element: HTMLElement | null = null;
  private subMenuElement: HTMLElement | null = null;
  private clickListener: ((event: MouseEvent) => void) | null = null;
  private isOpenState = false;

  get isOpen(): boolean {
    return this.isOpenState;
  }

  open(clientX: number, clientY: number, items: ContextMenuItem[]): void {
    this.close();

    const menu = document.createElement('div');
    menu.className = 'rdo-editor-context-menu';
    menu.setAttribute('role', 'menu');

    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rdo-editor-context-item';
      button.setAttribute('role', 'menuitem');
      button.textContent = item.children && item.children.length > 0 ? `${item.label} ▸` : item.label;

      if (item.disabled) {
        button.disabled = true;
      } else if (item.children && item.children.length > 0) {
        // Submenu Handler
        button.addEventListener('mouseenter', () => {
          this.openSubMenu(button, item.children!);
        });
        button.addEventListener('click', event => {
          event.stopPropagation();
          this.openSubMenu(button, item.children!);
        });
      } else {
        button.addEventListener('mouseenter', () => {
          this.closeSubMenu();
        });
        button.addEventListener('click', event => {
          event.stopPropagation();
          this.close();
          try {
            item.run?.();
          } catch (error) {
            console.error('Fehler bei Kontextmenü-Aktion:', error);
          }
        });
      }
      menu.append(button);
    }

    document.body.append(menu);
    this.element = menu;
    this.isOpenState = true;

    // Positionierung mit Bildschirmrand-Prüfung
    requestAnimationFrame(() => {
      if (!menu.isConnected) return;
      const rect = menu.getBoundingClientRect();
      const maxX = window.innerWidth - rect.width - 8;
      const maxY = window.innerHeight - rect.height - 8;
      menu.style.left = `${Math.max(8, Math.min(clientX, maxX))}px`;
      menu.style.top = `${Math.max(8, Math.min(clientY, maxY))}px`;
    });

    // Klick außerhalb schließt das Menü
    this.clickListener = (event: MouseEvent) => {
      if (
        this.element &&
        !this.element.contains(event.target as Node) &&
        (!this.subMenuElement || !this.subMenuElement.contains(event.target as Node))
      ) {
        this.close();
      }
    };
    window.addEventListener('pointerdown', this.clickListener, { capture: true });
  }

  private openSubMenu(anchorButton: HTMLElement, items: ContextMenuItem[]): void {
    this.closeSubMenu();

    const subMenu = document.createElement('div');
    subMenu.className = 'rdo-editor-context-menu rdo-editor-context-submenu';
    subMenu.setAttribute('role', 'menu');

    for (const item of items) {
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'rdo-editor-context-item';
      button.setAttribute('role', 'menuitem');
      button.textContent = item.label;

      if (item.disabled) {
        button.disabled = true;
      } else {
        button.addEventListener('click', event => {
          event.stopPropagation();
          this.close();
          try {
            item.run?.();
          } catch (error) {
            console.error('Fehler bei Kontextmenü-Aktion:', error);
          }
        });
      }
      subMenu.append(button);
    }

    document.body.append(subMenu);
    this.subMenuElement = subMenu;

    requestAnimationFrame(() => {
      if (!subMenu.isConnected || !anchorButton.isConnected) return;
      const anchorRect = anchorButton.getBoundingClientRect();
      const subRect = subMenu.getBoundingClientRect();

      let left = anchorRect.right + 2;
      if (left + subRect.width > window.innerWidth - 8) {
        left = anchorRect.left - subRect.width - 2;
      }
      const top = Math.min(anchorRect.top, window.innerHeight - subRect.height - 8);

      subMenu.style.left = `${Math.max(8, left)}px`;
      subMenu.style.top = `${Math.max(8, top)}px`;
    });
  }

  private closeSubMenu(): void {
    if (this.subMenuElement) {
      this.subMenuElement.remove();
      this.subMenuElement = null;
    }
  }

  close(): void {
    this.closeSubMenu();
    if (this.clickListener) {
      window.removeEventListener('pointerdown', this.clickListener, { capture: true });
      this.clickListener = null;
    }
    if (this.element) {
      this.element.remove();
      this.element = null;
    }
    this.isOpenState = false;
  }
}
