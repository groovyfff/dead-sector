const fs = require('fs');

let items = fs.readFileSync('src/game/data/items.ts', 'utf8');

// Add new items
if (!items.includes('alcohol')) {
  items = items.replace(
    /vest: \{[^\}]+\},/,
    `vest: { id:'vest', name:'Police body armor', shortName:'ARMOR', description:'A battered soft armor vest. Reduces damage from bites and bullets.', category:'armor', rarity:'rare', width:2, height:3, weight:4.2, maxStack:1, color:0x35434b, stats:{ 'Protection':'24%', 'Condition':'variable' } },
  alcohol: { id:'alcohol', name:'Medical alcohol', shortName:'ALCOHOL', description:'Highly flammable and sterile.', category:'medicine', rarity:'common', width:1, height:1, weight:.1, maxStack:5, color:0xadd8e6 },
  wood: { id:'wood', name:'Wood planks', shortName:'WOOD', description:'Good for boarding up windows or building a fire.', category:'material', rarity:'common', width:1, height:2, weight:1.2, maxStack:4, color:0x8b5a2b },
  molotov: { id:'molotov', name:'Molotov Cocktail', shortName:'MOLOTOV', description:'Throws a fire bomb.', category:'weapon', rarity:'uncommon', width:1, height:1, weight:0.5, maxStack:3, color:0xff4500, usable:true },
  stash: { id:'stash', name:'Stash Box', shortName:'STASH', description:'Place on the ground to store items securely.', category:'tool', rarity:'rare', width:2, height:2, weight:3.0, maxStack:1, color:0x4d3c2a, usable:true },
  campfire: { id:'campfire', name:'Campfire Kit', shortName:'CAMPFIRE', description:'Place to warm up and recover fatigue.', category:'tool', rarity:'common', width:2, height:2, weight:2.0, maxStack:1, color:0xcd853f, usable:true },
  crossbow: { id:'crossbow', name:'Silent Crossbow', shortName:'CROSSBOW', description:'A quiet hunting weapon. High damage, silent.', category:'weapon', rarity:'epic', width:4, height:2, weight:2.5, maxStack:1, color:0x4f6b4e, stats:{ 'Damage':45, 'Caliber':'Bolts', 'Magazine':1 } },
  bolts: { id:'bolts', name:'Crossbow bolts', shortName:'BOLTS', description:'Steel-tipped bolts for crossbow.', category:'ammo', rarity:'uncommon', width:1, height:1, weight:.05, maxStack:20, color:0xaaaaaa }`
  );
}

// Add to LOOT_TABLES
items = items.replace(
  /kitchen: \[([^\]]+)\],/,
  `kitchen: [$1, ['alcohol', 12]],`
);
items = items.replace(
  /garage: \[([^\]]+)\],/,
  `garage: [$1, ['wood', 20]],`
);
items = items.replace(
  /military: \[([^\]]+)\],/,
  `military: [$1, ['crossbow', 5], ['bolts', 15]],`
);

fs.writeFileSync('src/game/data/items.ts', items);
console.log('items.ts updated');
