interface CrazySdk {
  init():Promise<void>;
  game:{gameplayStart():void;gameplayStop():void;loadingStart?():void;loadingStop?():void;happytime?():void};
  ad:{requestAd(type:'midgame'|'rewarded'):Promise<void>};
}

declare global { interface Window { CrazyGames?:{SDK:CrazySdk}; } }

/** SDK boundary: game code never talks to a host platform directly. */
export class CrazyGamesBridge {
  private gameplayActive = false;
  private mutedByAd = false;
  onPauseRequested?: () => void;
  onMuteChanged?: (muted:boolean) => void;
  private initialized=false;

  async initialize():Promise<void>{
    const sdk=window.CrazyGames?.SDK;if(!sdk)return;
    try{await sdk.init();this.initialized=true;}catch(error){console.warn('CrazyGames SDK initialization failed; continuing in standalone mode.',error);}
  }

  gameplayStart(): void { this.gameplayActive = true; if(this.initialized)window.CrazyGames?.SDK.game.gameplayStart(); }
  gameplayStop(): void { this.gameplayActive = false; if(this.initialized)window.CrazyGames?.SDK.game.gameplayStop(); }

  async requestMidgameAd(): Promise<void> {
    this.onPauseRequested?.();
    this.mutedByAd = true; this.onMuteChanged?.(true);
    try{if(this.initialized)await window.CrazyGames!.SDK.ad.requestAd('midgame');}
    finally{this.mutedByAd = false; this.onMuteChanged?.(false);}
  }

  get isGameplayActive(): boolean { return this.gameplayActive; }
}

export const platformBridge = new CrazyGamesBridge();
