const fs = require('fs');
let game = fs.readFileSync('src/game/scenes/GameScene.ts', 'utf8');

const useReplacement = `
  private getAmmoType(weaponId:string):string {
     if(weaponId === 'shotgun') return 'shells';
     if(weaponId === 'crossbow') return 'bolts';
     return 'ammo9';
  }
  private equipWeapon(uid:string):void {
     const item = this.inventory.get(uid);
     if (!item) return;
     const newId = item.defId;
     if (this.weaponDefId === newId) return;
     
     // Dump current reserve back to inventory
     const oldAmmo = this.getAmmoType(this.weaponDefId);
     if (this.weapon.reserve > 0) {
         this.inventory.add(oldAmmo, this.weapon.reserve);
     }
     
     this.weaponDefId = newId;
     this.weaponName = ITEMS[newId].name;
     this.weapon.mag = 0; // Dump mag as well? Let's just say mag is lost or stays 0.
     this.weapon.capacity = newId === 'shotgun' ? 5 : (newId === 'crossbow' ? 1 : 12);
     this.weapon.reloadTime = newId === 'shotgun' ? 2200 : (newId === 'crossbow' ? 1800 : 1450);
     
     // Pull new reserve from inventory
     const newAmmo = this.getAmmoType(newId);
     this.weapon.reserve = this.inventory.count(newAmmo);
     this.inventory.consume(newAmmo, this.weapon.reserve);
     
     ui.toast('Equipped ' + this.weaponName);
     audio.pickup();
  }
  private useItem(uid:string):void {`;

game = game.replace(/private useItem\(uid:string\):void \{/, useReplacement);

game = game.replace(
  /case'molotov':/,
  `case'pistol': case'shotgun': case'crossbow': this.equipWeapon(uid); return;
  case'molotov':`
);

// We need to add weaponDefId to GameScene properties.
game = game.replace(
  /private weaponName = 'PM-9 WOLF';/,
  `private weaponName = 'PM-9 WOLF'; private weaponDefId = 'pistol';`
);

// We need to load weaponDefId in setupRun! SaveService doesn't have it, so we fallback to pistol.
game = game.replace(
  /this\.weapon=\{mag:save\?\.weapon\.mag\?\?12,reserve:save\?\.weapon\.reserve\?\?36,capacity:12,reloading:false,reloadStart:0,reloadTime:1450,nextShot:0\};/,
  `this.weaponDefId = save?.weapon.id ?? 'pistol';
    this.weaponName = ITEMS[this.weaponDefId].name;
    const capacity = this.weaponDefId === 'shotgun' ? 5 : (this.weaponDefId === 'crossbow' ? 1 : 12);
    const reloadTime = this.weaponDefId === 'shotgun' ? 2200 : (this.weaponDefId === 'crossbow' ? 1800 : 1450);
    this.weapon={mag:save?.weapon.mag??12,reserve:save?.weapon.reserve??36,capacity,reloading:false,reloadStart:0,reloadTime,nextShot:0};`
);

// And Save it
game = game.replace(
  /weapon:\{mag:this\.weapon\.mag,reserve:this\.weapon\.reserve\}/,
  `weapon:{id:this.weaponDefId, mag:this.weapon.mag,reserve:this.weapon.reserve}`
);

fs.writeFileSync('src/game/scenes/GameScene.ts', game);
console.log('Equip logic added');
