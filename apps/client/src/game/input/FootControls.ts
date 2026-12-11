export const FOOT_KEYS = {
  forward: 'w',
  left: 'a',
  backward: 's',
  right: 'd',
  run: 'Shift',
  rotateLeft: 'q',
  rotateRight: 'e',
  zoomIn: '+',
  zoomInAlternate: '=',
  zoomOut: '-',
  resetView: '0',
  resetViewAlternate: 'Home',
  interact: 'f',
  callMount: 'h',
  menu: 'Escape',
} as const;

export function keyLabel(key: string): string {
  if (key === 'Home') return 'Pos1';
  if (key === '-') return '−';
  return key.length === 1 ? key.toUpperCase() : key;
}

export function footControlGuide(): { keys: string; description: string }[] {
  const key = FOOT_KEYS;
  return [
    {
      keys: [key.forward, key.left, key.backward, key.right].map(keyLabel).join(' '),
      description: 'Relativ zur Kamera laufen. Vorwärts führt zum oberen Bildrand.',
    },
    {
      keys: keyLabel(key.run),
      description: 'Gedrückt halten, um draußen zu rennen. Innen, an Eingängen und Treppen gehst du.',
    },
    {
      keys: `${keyLabel(key.rotateLeft)} / ${keyLabel(key.rotateRight)} · Rechte oder mittlere Maustaste ziehen`,
      description: 'Kamera um deine Figur drehen.',
    },
    {
      keys: `Mausrad / ${keyLabel(key.zoomIn)} / ${keyLabel(key.zoomOut)}`,
      description: 'Kamera heran- oder herauszoomen.',
    },
    {
      keys: `${keyLabel(key.resetView)} / ${keyLabel(key.resetViewAlternate)}`,
      description: 'Kameradrehung und Zoom zurücksetzen.',
    },
    {
      keys: 'Linksklick / Rechtsklick',
      description: 'Zu einem erreichbaren Bodenpunkt laufen oder Aktionen in der Nähe öffnen.',
    },
    {
      keys: keyLabel(key.interact),
      description: 'Mit Figuren, Gegenständen und Spielorten interagieren. Am eigenen Pferd auf- oder absteigen.',
    },
    {
      keys: keyLabel(key.callMount),
      description: 'Das eigene Pferd im Freien zu dir rufen.',
    },
    {
      keys: keyLabel(key.menu),
      description: 'Menü öffnen, schließen oder zur vorherigen Ansicht zurückkehren.',
    },
  ];
}
