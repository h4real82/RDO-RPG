import { describe, expect, it, vi } from 'vitest';

import { InteractionRuntime } from './InteractionRuntime';

describe('InteractionRuntime', () => {
  it('leaves modified, composing, consumed and repeated F to their owner', () => {
    const open=vi.fn(),close=vi.fn();
    const runtime=new InteractionRuntime({getActivePoi:()=>({id:'unknown',category:'unknown'}),menu:{open,close}});
    for(const flags of [{ctrlKey:true},{metaKey:true},{altKey:true},{isComposing:true},{defaultPrevented:true},{repeat:true}]) {
      runtime.handleKey({key:'f',preventDefault:vi.fn(),...flags} as unknown as KeyboardEvent);
    }
    expect(open).not.toHaveBeenCalled();expect(close).not.toHaveBeenCalled();
  });
  it('does not swallow consumed Escape from a higher input layer', () => {
    const close=vi.fn();
    new InteractionRuntime({getActivePoi:()=>undefined,menu:{open:vi.fn(),close}})
      .handleKey({key:'Escape',defaultPrevented:true,preventDefault:vi.fn()} as unknown as KeyboardEvent);
    expect(close).not.toHaveBeenCalled();
  });
  it('preserves native Tab navigation inside interaction dialogs', () => {
    const preventDefault=vi.fn();
    new InteractionRuntime({getActivePoi:()=>undefined,menu:undefined})
      .handleKey({key:'Tab',preventDefault} as unknown as KeyboardEvent);
    expect(preventDefault).not.toHaveBeenCalled();
  });
  it('accepts F, Tab and Escape without an active POI or DOM menu', () => {
    const runtime = new InteractionRuntime({ getActivePoi: () => undefined, menu: undefined });

    expect(() => runtime.handleKey({ key: 'f' } as KeyboardEvent)).not.toThrow();
    expect(() => runtime.handleKey({ key: 'Tab' } as KeyboardEvent)).not.toThrow();
    expect(() => runtime.handleKey({ key: 'Escape' } as KeyboardEvent)).not.toThrow();
  });

  it('uses the nearby exit only when no other interaction owns F', () => {
    const poi = { id: 'desk', category: 'building-action' };
    const getActivePoi = vi.fn().mockReturnValueOnce(poi).mockReturnValue(undefined);
    const onInteract = vi.fn();
    const onUnclaimedInteract = vi.fn();
    const runtime = new InteractionRuntime({ getActivePoi, onInteract, onUnclaimedInteract, menu: undefined });

    runtime.handleKey({ key: 'f' } as KeyboardEvent);
    expect(onInteract).toHaveBeenCalledWith(poi);
    expect(onUnclaimedInteract).not.toHaveBeenCalled();

    runtime.handleKey({ key: 'F', repeat: true } as KeyboardEvent);
    expect(onUnclaimedInteract).not.toHaveBeenCalled();
    runtime.handleKey({ key: 'F' } as KeyboardEvent);
    expect(onUnclaimedInteract).toHaveBeenCalledTimes(1);
  });

  it('prioritizes a reachable exit over a building action and keeps HUD priority aligned', () => {
    const poi = { id: 'bank-clerk', category: 'building-action' };
    const onInteract = vi.fn();
    const onExit = vi.fn();
    const isExitPriority = vi.fn().mockReturnValue(true);
    const runtime = new InteractionRuntime({
      getActivePoi: () => poi,
      isExitPriority,
      onExit,
      onInteract,
      menu: undefined,
    });

    runtime.handleKey({ key: 'f' } as KeyboardEvent);
    expect(isExitPriority).toHaveBeenCalledOnce();
    expect(onExit).toHaveBeenCalledOnce();
    expect(onInteract).not.toHaveBeenCalled();

    isExitPriority.mockReturnValue(false);
    runtime.handleKey({ key: 'f' } as KeyboardEvent);
    expect(onInteract).toHaveBeenCalledWith(poi);
    expect(onExit).toHaveBeenCalledOnce();
  });

  it('opens a closable fallback for an unknown POI category', () => {
    const open = vi.fn();
    const close = vi.fn();
    const runtime = new InteractionRuntime({
      getActivePoi: () => ({ id: 'bank', category: 'unknown' }),
      menu: { open, close },
    });

    runtime.handleKey({ key: 'f', preventDefault: vi.fn() } as unknown as KeyboardEvent);
    runtime.handleKey({ key: 'Escape', preventDefault: vi.fn() } as unknown as KeyboardEvent);

    expect(open).toHaveBeenCalledWith('Interaktion für „bank“ ist noch nicht verfügbar.');
    expect(close).toHaveBeenCalledTimes(1);
  });
});
