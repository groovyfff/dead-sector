import { ITEMS, type InventoryItem } from '../data/items';

export class InventorySystem extends EventTarget {
  readonly columns = 8;
  readonly rows = 6;
  items: InventoryItem[] = [];

  constructor(initial?: InventoryItem[]) {
    super();
    if (initial) this.items = initial.map(item => ({ ...item }));
  }

  add(defId: string, quantity = 1, condition = 100): boolean {
    const def = ITEMS[defId];
    if (!def) return false;
    for (const stack of this.items.filter(item => item.defId === defId && item.quantity < def.maxStack)) {
      const moved = Math.min(quantity, def.maxStack - stack.quantity);
      stack.quantity += moved;
      quantity -= moved;
      if (quantity <= 0) { this.changed(); return true; }
    }
    while (quantity > 0) {
      const count = Math.min(quantity, def.maxStack);
      const position = this.findSpace(def.width, def.height);
      if (!position) { this.changed(); return false; }
      this.items.push({ uid: crypto.randomUUID(), defId, x: position.x, y: position.y, rotated:false, quantity:count, condition });
      quantity -= count;
    }
    this.changed();
    return true;
  }

  move(uid: string, x: number, y: number): boolean {
    const item = this.get(uid);
    if (!item) return false;
    const { width, height } = this.size(item);
    if (!this.fits(x, y, width, height, uid)) return false;
    item.x = x; item.y = y; this.changed(); return true;
  }

  rotate(uid: string): boolean {
    const item = this.get(uid);
    if (!item) return false;
    const def = ITEMS[item.defId];
    if (!this.fits(item.x, item.y, def.height, def.width, uid)) return false;
    item.rotated = !item.rotated; this.changed(); return true;
  }

  remove(uid: string, quantity = Infinity): InventoryItem | null {
    const item = this.get(uid);
    if (!item) return null;
    const removed = { ...item, quantity: Math.min(quantity, item.quantity) };
    item.quantity -= removed.quantity;
    if (item.quantity <= 0) this.items = this.items.filter(candidate => candidate.uid !== uid);
    this.changed();
    return removed;
  }

  consume(defId: string, quantity: number): boolean {
    if (this.count(defId) < quantity) return false;
    for (const item of [...this.items].filter(candidate => candidate.defId === defId)) {
      const used = Math.min(quantity, item.quantity);
      this.remove(item.uid, used); quantity -= used;
      if (quantity <= 0) break;
    }
    return true;
  }

  count(defId: string): number { return this.items.filter(item => item.defId === defId).reduce((sum, item) => sum + item.quantity, 0); }
  get(uid: string): InventoryItem | undefined { return this.items.find(item => item.uid === uid); }
  weight(): number { return this.items.reduce((sum, item) => sum + ITEMS[item.defId].weight * item.quantity, 0); }
  size(item: InventoryItem): { width:number; height:number } { const def=ITEMS[item.defId]; return item.rotated ? {width:def.height,height:def.width} : {width:def.width,height:def.height}; }

  private findSpace(width: number, height: number): {x:number;y:number}|null {
    for (let y=0; y<=this.rows-height; y++) for (let x=0; x<=this.columns-width; x++) if (this.fits(x,y,width,height)) return {x,y};
    return null;
  }

  private fits(x:number,y:number,width:number,height:number,ignoreUid?:string): boolean {
    if (x<0 || y<0 || x+width>this.columns || y+height>this.rows) return false;
    return !this.items.some(item => {
      if (item.uid===ignoreUid) return false;
      const size=this.size(item);
      return x < item.x+size.width && x+width > item.x && y < item.y+size.height && y+height > item.y;
    });
  }

  private changed(): void { this.dispatchEvent(new Event('change')); }
}
