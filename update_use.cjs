const fs = require('fs');

let game = fs.readFileSync('src/game/scenes/GameScene.ts', 'utf8');

// Update useItem
game = game.replace(
  /case'battery':if\(this\.flashlightCharge>=100\)\{ui\.toast\('Flashlight is already fully charged'\);return;\}this\.flashlightCharge=Math\.min\(100,this\.flashlightCharge\+40\);break;default:return;\}/,
  `case'battery':if(this.flashlightCharge>=100){ui.toast('Flashlight is already fully charged');return;}this.flashlightCharge=Math.min(100,this.flashlightCharge+40);break;
  case'molotov':
    this.throwMolotov();
    break;
  case'stash':
    this.buildStash();
    break;
  case'campfire':
    this.buildCampfire();
    break;
  default:return;}`
);

// Add throwMolotov, buildStash, buildCampfire
game = game.replace(
  /private dropItem\(uid:string\):void \{/,
  `private buildStash():void {
    const objId = crypto.randomUUID();
    this.builtObjects.push({id: objId, kind: 'stash', x: this.player.x, y: this.player.y + 30});
    this.world.interactions.push({ id: objId, kind: 'container', x: this.player.x, y: this.player.y + 30, label: 'Stash Box', lootTable: 'stash' });
    this.add.rectangle(this.player.x, this.player.y + 30, 24, 16, 0x4d3c2a).setDepth(WORLD_DEPTH_BASE+this.player.y+30);
    this.save();
  }
  private buildCampfire():void {
    const objId = crypto.randomUUID();
    this.builtObjects.push({id: objId, kind: 'campfire', x: this.player.x, y: this.player.y + 30});
    this.add.circle(this.player.x, this.player.y + 30, 8, 0xcd853f).setDepth(WORLD_DEPTH_BASE+this.player.y+30);
    this.add.circle(this.player.x, this.player.y + 30, 4, 0xffaa00).setDepth(WORLD_DEPTH_BASE+this.player.y+31);
    this.add.pointlight(this.player.x, this.player.y + 30, 0xff7700, 120, 0.5, 0.05);
    this.save();
  }
  private throwMolotov():void {
     const pointer = this.input.activePointer;
     const angle = Phaser.Math.Angle.Between(innerWidth/2, innerHeight/2, pointer.x, pointer.y);
     const targetX = this.player.x + Math.cos(angle) * 150;
     const targetY = this.player.y + Math.sin(angle) * 150;
     const mol = this.add.circle(this.player.x, this.player.y, 4, 0xff4500).setDepth(999999);
     this.tweens.add({
        targets: mol, x: targetX, y: targetY, duration: 600, ease: 'Linear',
        onComplete: () => {
           mol.destroy();
           this.cameras.main.shake(200, 0.01);
           audio.shot(); // or explosion
           const fire = this.add.circle(targetX, targetY, 80, 0xff4500, 0.4).setDepth(WORLD_DEPTH_BASE+targetY);
           this.time.delayedCall(3000, () => fire.destroy());
           // Damage zombies
           for (const z of this.zombies.getChildren()) {
               if (z.active && Phaser.Math.Distance.Between(z.x, z.y, targetX, targetY) < 80) {
                   (z as any).setData('health', 0);
                   this.killZombie(z as any);
               }
           }
        }
     });
  }
  private dropItem(uid:string):void {`
);

// We must also load the stash into world.interactions during setupRun!
game = game.replace(
  /this\.builtObjects = save\?\.world\.builtObjects \?\? \[\];/,
  `this.builtObjects = save?.world.builtObjects ?? [];
    for (const obj of this.builtObjects) {
        if (obj.kind === 'stash') {
            this.world.interactions.push({ id: obj.id, kind: 'container', x: obj.x, y: obj.y, label: 'Stash Box', lootTable: 'stash' });
            this.add.rectangle(obj.x, obj.y, 24, 16, 0x4d3c2a).setDepth(WORLD_DEPTH_BASE+obj.y);
        }
    }`
);

fs.writeFileSync('src/game/scenes/GameScene.ts', game);
console.log('GameScene update_use.cjs done');
