import { SkatGame } from './SkatGame';

export default function launchSkat(container: HTMLElement, options?: { onExit?: () => void }) {
  const game = new SkatGame(container, options?.onExit);
  return {
    dispose: () => game.dispose()
  };
}

