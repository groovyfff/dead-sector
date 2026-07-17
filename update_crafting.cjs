const fs = require('fs');
let game = fs.readFileSync('src/game/scenes/GameScene.ts', 'utf8');

game = game.replace(
  /on\('craft:bandage',\(\)=>this\.craftBandage\(\)\),on<\{uid:string\}>\('loot:take',/,
  `on('craft:bandage',()=>this.craftBandage()),on('craft:molotov',()=>this.craftMolotov()),on('craft:stash',()=>this.craftStash()),on('craft:campfire',()=>this.craftCampfire()),on<{uid:string}>('loot:take',`
);

game = game.replace(
  /private craftBandage\(\):void \{if\(this\.inventory\.count\('cloth'\)<2\)\{ui\.toast\('Requires 2× cloth',true\);return;\}if\(!this\.inventory\.hasRoom\('bandage'\)\)\{ui\.toast\('Backpack full',true\);return;\}this\.inventory\.consume\('cloth',2\);this\.inventory\.add\('bandage',1\);ui\.toast\('Bandage crafted'\);audio\.pickup\(\);\}/,
  `private craftBandage():void {if(this.inventory.count('cloth')<2){ui.toast('Requires 2× cloth',true);return;}if(!this.inventory.hasRoom('bandage')){ui.toast('Backpack full',true);return;}this.inventory.consume('cloth',2);this.inventory.add('bandage',1);ui.toast('Bandage crafted');audio.pickup();}
  private craftMolotov():void {if(this.inventory.count('cloth')<1 || this.inventory.count('alcohol')<1){ui.toast('Requires cloth + alcohol',true);return;}if(!this.inventory.hasRoom('molotov')){ui.toast('Backpack full',true);return;}this.inventory.consume('cloth',1);this.inventory.consume('alcohol',1);this.inventory.add('molotov',1);ui.toast('Molotov crafted');audio.pickup();}
  private craftStash():void {if(this.inventory.count('scrap')<4){ui.toast('Requires 4× scrap',true);return;}if(!this.inventory.hasRoom('stash')){ui.toast('Backpack full',true);return;}this.inventory.consume('scrap',4);this.inventory.add('stash',1);ui.toast('Stash Box crafted');audio.pickup();}
  private craftCampfire():void {if(this.inventory.count('wood')<3){ui.toast('Requires 3× wood',true);return;}if(!this.inventory.hasRoom('campfire')){ui.toast('Backpack full',true);return;}this.inventory.consume('wood',3);this.inventory.add('campfire',1);ui.toast('Campfire Kit crafted');audio.pickup();}`
);

fs.writeFileSync('src/game/scenes/GameScene.ts', game);
console.log('Crafting added to GameScene');
