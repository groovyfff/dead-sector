export type Rarity = 'common' | 'uncommon' | 'rare' | 'epic' | 'legendary';
export type ItemCategory = 'weapon' | 'ammo' | 'medicine' | 'food' | 'water' | 'material' | 'tool' | 'key' | 'armor';

export interface ItemDefinition {
  id: string;
  name: string;
  shortName: string;
  description: string;
  category: ItemCategory;
  rarity: Rarity;
  width: number;
  height: number;
  weight: number;
  maxStack: number;
  color: number;
  usable?: boolean;
  stats?: Record<string, string | number>;
}

export interface InventoryItem {
  uid: string;
  defId: string;
  x: number;
  y: number;
  rotated: boolean;
  quantity: number;
  condition: number;
}

export const ITEMS: Record<string, ItemDefinition> = {
  pistol: { id:'pistol', name:'PM-9 Wolf', shortName:'PM-9', description:'A dependable military sidearm. Loud, but almost impossible to jam.', category:'weapon', rarity:'uncommon', width:2, height:2, weight:1.1, maxStack:1, color:0x899389, stats:{ 'Damage':26, 'Caliber':'9×19', 'Magazine':12 } },
  shotgun: { id:'shotgun', name:'K-12 Watchman', shortName:'K-12', description:'A pump-action shotgun built for narrow corridors. Buckshot loses power at range.', category:'weapon', rarity:'rare', width:5, height:2, weight:3.4, maxStack:1, color:0x795f47, stats:{ 'Damage':'8 × 11', 'Caliber':'12/70', 'Magazine':5 } },
  ammo9: { id:'ammo9', name:'9×19 FMJ rounds', shortName:'9×19', description:'Standard pistol ammunition in an oil-stained cardboard box.', category:'ammo', rarity:'common', width:1, height:1, weight:.018, maxStack:60, color:0xb49757, stats:{ 'Penetration':'medium' } },
  shells: { id:'shells', name:'12/70 buckshot', shortName:'12/70', description:'Red hunting shells loaded with buckshot.', category:'ammo', rarity:'uncommon', width:1, height:2, weight:.045, maxStack:20, color:0xa14536 },
  bandage: { id:'bandage', name:'Sterile bandage', shortName:'BANDAGE', description:'Stops bleeding and restores a small amount of health.', category:'medicine', rarity:'common', width:1, height:1, weight:.12, maxStack:4, color:0xd9d5c0, usable:true, stats:{ 'Healing':14, 'Bleeding':'remove' } },
  medkit: { id:'medkit', name:'Field medkit', shortName:'MEDKIT', description:'A sealed emergency kit. Treats wounds and reduces infection.', category:'medicine', rarity:'rare', width:2, height:2, weight:.8, maxStack:1, color:0xb7c6b4, usable:true, stats:{ 'Healing':45, 'Infection':'−12%' } },
  canned: { id:'canned', name:'Reserve canned meat', shortName:'RATIONS', description:'The date is gone, but the can is not swollen. Good enough.', category:'food', rarity:'common', width:1, height:1, weight:.38, maxStack:3, color:0x7f8c5f, usable:true, stats:{ 'Hunger':32, 'Thirst':-4 } },
  water: { id:'water', name:'Filtered water', shortName:'WATER', description:'A plastic bottle filled with clear filtered water.', category:'water', rarity:'common', width:1, height:2, weight:.55, maxStack:2, color:0x6c9097, usable:true, stats:{ 'Thirst':40 } },
  cloth: { id:'cloth', name:'Clean cloth', shortName:'CLOTH', description:'Strips of dense fabric used for bandages and filters.', category:'material', rarity:'common', width:1, height:1, weight:.08, maxStack:8, color:0xa5a28f },
  scrap: { id:'scrap', name:'Mechanical parts', shortName:'PARTS', description:'Gears, wiring and fasteners used for repairs and base upgrades.', category:'material', rarity:'common', width:1, height:1, weight:.28, maxStack:12, color:0x7f857b },
  signal: { id:'signal', name:'Relay component', shortName:'SIGNAL', description:'A shielded module from the old civil defense network. It emits a faint pulse.', category:'tool', rarity:'epic', width:2, height:1, weight:.45, maxStack:6, color:0xb5cb67, stats:{ 'Objective':'0.8 MHz' } },
  gas: { id:'gas', name:'Fuel can', shortName:'FUEL', description:'Roughly eight liters of fuel. Enough to leave the sector.', category:'tool', rarity:'uncommon', width:2, height:3, weight:6.4, maxStack:1, color:0x9d563e },
  carKey: { id:'carKey', name:'Station wagon keys', shortName:'KEYS', description:'The tag has faded, but the vehicle number is still legible.', category:'key', rarity:'rare', width:1, height:1, weight:.03, maxStack:1, color:0xd0b469 },
  repairKit: { id:'repairKit', name:'Repair kit', shortName:'REPAIR KIT', description:'Tools, a spare belt and sealant for emergency vehicle repairs.', category:'tool', rarity:'uncommon', width:2, height:2, weight:2.1, maxStack:1, color:0x8d765f },
  battery: { id:'battery', name:'Industrial battery', shortName:'CELL', description:'A sealed high-drain cell. Restores 40% flashlight charge.', category:'tool', rarity:'common', width:1, height:1, weight:.18, maxStack:4, color:0xc9ae62, usable:true, stats:{ 'Flashlight':'+40%' } },
  vest: { id:'vest', name:'Police body armor', shortName:'ARMOR', description:'A battered soft armor vest. Reduces damage from bites and bullets.', category:'armor', rarity:'rare', width:2, height:3, weight:4.2, maxStack:1, color:0x35434b, stats:{ 'Protection':'24%', 'Condition':'variable' } },
};

export const LOOT_TABLES: Record<string, Array<[string, number]>> = {
  kitchen: [['canned', 30], ['alcohol', 12], ['water', 26], ['cloth', 18], ['bandage', 10], ['scrap', 16], ['battery', 7]],
  medical: [['bandage', 35], ['medkit', 13], ['water', 14], ['cloth', 28], ['signal', 10], ['battery', 6]],
  military: [['ammo9', 32], ['crossbow', 5], ['bolts', 15], ['shells', 17], ['vest', 8], ['repairKit', 12], ['signal', 13], ['bandage', 18], ['battery', 14]],
  stash: [['bandage', 100], ['canned', 100], ['water', 100], ['scrap', 100], ['battery', 14]],
  garage: [['scrap', 33], ['wood', 20], ['gas', 10], ['repairKit', 15], ['carKey', 8], ['cloth', 20], ['signal', 14], ['battery', 18]],
  general: [['scrap', 25], ['cloth', 21], ['canned', 17], ['water', 17], ['ammo9', 12], ['signal', 8], ['battery', 12]],
};

export function weightedLoot(table: keyof typeof LOOT_TABLES, random = Math.random): string {
  const entries = LOOT_TABLES[table];
  let roll = random() * entries.reduce((sum, [, weight]) => sum + weight, 0);
  for (const [id, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return id;
  }
  return entries[0][0];
}
