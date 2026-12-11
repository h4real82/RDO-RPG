// @vitest-environment happy-dom
import{expect,it,vi}from'vitest';import{CinemaPlayer}from'./CinemaPlayer';
it('keeps the chosen film alive on the room screen after closing selection, and releases it on leaving',async()=>{
 const root=document.createElement('div');document.body.append(root);const player=new CinemaPlayer(root);player.setTicket(true);player.setScreenActive(true);
 const dialog=player.open(root),input=dialog.panel.querySelector('input')!;input.value='https://media.example.test/film.webm';
 const start=Array.from(dialog.panel.querySelectorAll('button')).find(b=>b.textContent?.includes('projizieren'))!;start.click();await vi.waitFor(()=>expect(player.currentMovie?.id).toBe('custom-video'));
 const video=root.querySelector('video');expect(video).not.toBeNull();dialog.close();expect(player.currentMovie?.id).toBe('custom-video');
 player.updateProjection([{x:200,y:100},{x:840,y:100},{x:200,y:460}]);expect(root.querySelector('video')).toBe(video);expect(root.querySelector<HTMLElement>('[data-cinema-projection]')?.hidden).toBe(false);
 const again=player.open(root);expect(root.querySelector('video')).toBe(video);again.close();
 player.setScreenActive(false);expect(player.currentMovie).toBeUndefined();expect(root.querySelector('video')).toBeNull();player.dispose();root.remove();
});
