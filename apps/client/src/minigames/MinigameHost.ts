import type {GameResolver,LocalGame,Venue} from './types';
/** Local lifecycle only. Online authority/join/reconnect is a separate adapter. */
export class MinigameHost {
  /** Root class that lets the venue paper expand to the whole window for games. */
  private static readonly FULLSCREEN_CLASS='rdo-minigame-active';
  private phase:'idle'|'loading'|'active'|'leaving'|'error'='idle';
  private generation=0;private disposed=false;private game?:LocalGame;
  private session?: { gameId: string; variantId: string; venue: Venue };
  constructor(private readonly parent:HTMLElement,private readonly registry:GameResolver,private readonly onError:(message:string)=>void){}
  get state(){
    if(this.phase==='active' && !this.game?.isOpen){
      this.phase='idle';
      this.setFullscreen(false);
    }
    return this.phase;
  }
  get isOpen():boolean{return this.state==='loading' || this.state==='active';}
  get activeSession() { return this.state === 'active' ? this.session : undefined; }
  /** Every game must run in the full window instead of the narrow venue sheet. */
  private setFullscreen(on:boolean):void{
    try{document.documentElement.classList.toggle(MinigameHost.FULLSCREEN_CLASS,on);}
    catch(error){console.error('[MinigameHost] Could not toggle the fullscreen game layout.',error);}
  }
  async open(gameId:string,variantId:string,venue:Venue):Promise<void>{
    if(this.disposed || !this.parent?.isConnected || this.isOpen)return;
    this.close();const generation=++this.generation;this.phase='loading';
    try {
      const resolved=this.registry.resolve(gameId,variantId),module=await resolved.load();
      if(this.disposed || generation!==this.generation || !this.parent.isConnected)return;
      this.game=module.create(this.parent,resolved.variant,venue);this.game.open();
      if(!this.game.isOpen)throw new Error('Das Spiel konnte nicht geöffnet werden.');
      this.setFullscreen(true);
      this.session = { gameId, variantId, venue };
      this.phase='active';
    } catch(error){
      if(this.disposed || generation!==this.generation)return;
      this.game?.dispose();this.game=undefined;this.setFullscreen(false);this.phase='error';
      this.onError(error instanceof Error?error.message:'Das Spiel ist derzeit nicht verfügbar.');
    }
  }
  close():void{++this.generation;this.phase='leaving';try{this.game?.dispose();}finally{this.game=undefined;this.session=undefined;this.phase='idle';this.setFullscreen(false);}}
  dispose():void{this.disposed=true;this.close();}
}
