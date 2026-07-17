import type { InventoryItem } from '../data/items';

export interface SaveData {
  version: 1;
  seed: number;
  player: { x:number; y:number; health:number; hunger:number; thirst:number; fatigue:number; bleeding:number; infection:number };
  inventory: InventoryItem[];
  world: { time:number; day:number; searched:string[]; relayParts:number; builtObjects?:{id:string,kind:string,x:number,y:number}[]; droppedItems?:{defId:string, amount:number, x:number, y:number}[] };
  stats: { kills:number; shots:number; startedAt:number };
  weapon: { id?: string; mag:number; reserve:number };
  equipment?: { flashlightCharge:number };
  evidenceFound?: boolean;
  maraRecruited?: boolean;
  missionState?: string;
  timeRemaining?: number;
  extractionTarget?: { x:number; y:number };
  relayActivated?: boolean;
}

const KEY = 'black-static-save-v1';

export class SaveService {
  static load(): SaveData | null {
    try {
      const raw = localStorage.getItem(KEY);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as SaveData;
      return parsed.version === 1 ? parsed : null;
    } catch (error) {
      console.warn('Local save is unavailable (private mode or storage policy).', error);
      return null;
    }
  }

  static save(data: SaveData): boolean {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (error) { console.warn('Could not write local save.', error); return false; }
  }

  static clear(): void { try { localStorage.removeItem(KEY); } catch { /* storage can be unavailable */ } }
  static exists(): boolean { return this.load() !== null; }
}
