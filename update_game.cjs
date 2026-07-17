const fs = require('fs');

let game = fs.readFileSync('src/game/scenes/GameScene.ts', 'utf8');

// Properties
if (!game.includes('private evidenceFound')) {
  game = game.replace(
    /private relayComplete=false;/,
    `private relayComplete=false;
  private evidenceFound = false;
  private maraRecruited = false;
  private missionState: 'inactive'|'relayActivated'|'travelling'|'defending'|'helicopterLanding'|'boarding'|'ending'|'completed' = 'inactive';
  private timeRemaining = 0;
  private extractionTarget?: {x:number, y:number};
  private heliBody?: Phaser.GameObjects.Image;
  private heliBlade?: Phaser.GameObjects.Image;
  private heliShadow?: Phaser.GameObjects.Image;
  private heliLight?: Phaser.GameObjects.Rectangle;`
  );
}

// setupRun
if (!game.includes('save?.evidenceFound')) {
  game = game.replace(
    /this\.flashlight=this\.flashlightCharge>0;/,
    `this.flashlight=this.flashlightCharge>0;
    this.evidenceFound = save?.evidenceFound ?? false;
    this.maraRecruited = save?.maraRecruited ?? false;
    this.missionState = (save?.missionState as any) ?? 'inactive';
    this.timeRemaining = save?.timeRemaining ?? 0;
    this.extractionTarget = save?.extractionTarget;
    this.relayComplete = save?.relayActivated ?? false;`
  );
}

if (!game.includes('this.spawnHelicopter(true)')) {
  game = game.replace(
    /this\.nextWeather=this\.time\.now\+25000;this\.setWeather\('OVERCAST'\);/,
    `this.nextWeather=this.time.now+25000;this.setWeather('OVERCAST');
    if (this.missionState !== 'inactive' && this.missionState !== 'completed' && this.extractionTarget) {
       if (this.missionState === 'helicopterLanding' || this.missionState === 'boarding') {
           this.spawnHelicopter(true);
       }
    }
    if (this.maraRecruited && !this.companion) {
        this.companion=this.spawnZombie(this.player.x+45,this.player.y,'slow','companion');
        this.companion.setTexture('npc').setRotation(0).setFlipX(false).setData('health',100).setData('maxHealth',100).setData('damage',14).setData('shadowOffset',19).setTint(0xffffff);
        this.companion.body!.setSize(17,14).setOffset(8,31);
    }`
  );
}

// update
if (!game.includes('this.heliBlade.rotation')) {
  game = game.replace(
    /if\(!this\.activeRun\|\|this\.paused\|\|this\.inventoryOpen\|\|this\.lootOpen\)return;/,
    `if(!this.activeRun||this.paused||this.inventoryOpen||this.lootOpen)return;
    if (this.missionState === 'ending' || this.missionState === 'completed') {
        if (this.heliBlade) this.heliBlade.rotation += delta * 0.02;
        return;
    }
    if (this.heliBlade) this.heliBlade.rotation += delta * 0.02;`
  );
}

// updateSurvival
if (!game.includes('this.missionState === \'travelling\'')) {
  game = game.replace(
    /if\(this\.vitals\.health<=0\)this\.die\(\);}/,
    `if(this.vitals.health<=0)this.die();
    if (this.missionState === 'travelling' || this.missionState === 'defending') {
       this.timeRemaining = Math.max(0, this.timeRemaining - delta / 1000);
       if (this.missionState === 'travelling') {
          const dist = Phaser.Math.Distance.Between(this.player.x, this.player.y, this.extractionTarget!.x, this.extractionTarget!.y);
          if (dist < 120) {
             this.missionState = 'defending';
             this.timeRemaining = 45;
             ui.toast('Secure the extraction zone!');
          } else if (this.timeRemaining <= 0) {
             ui.toast('You missed the extraction window.', true);
             this.die();
          }
       } else if (this.missionState === 'defending') {
          if (Math.random() < 0.045 * (delta / 16)) {
             const angle = Math.random() * Math.PI * 2;
             this.spawnZombie(this.extractionTarget!.x + Math.cos(angle) * 400, this.extractionTarget!.y + Math.sin(angle) * 400, Math.random() > 0.8 ? 'mutant' : 'fast', this.currentChunk);
          }
          if (this.timeRemaining <= 0) {
             this.missionState = 'helicopterLanding';
             this.spawnHelicopter(false);
          }
       }
    }
  }`
  );
}

// interact
game = game.replace(
  /const item=this\.nearest;if\(item\.kind==='container'\)this\.search\(item\);else if\(item\.kind==='relay'\)this\.useRelay\(\);else if\(item\.kind==='npc'\)this\.talkNpc\(\);else if\(item\.kind==='vehicle'\)this\.useVehicle\(item\);/,
  `const item=this.nearest;if(item.id==='heli')this.boardHeli();else if(item.kind==='container')this.search(item);else if(item.kind==='relay')this.useRelay();else if(item.kind==='npc')this.talkNpc();else if(item.kind==='vehicle')this.useVehicle(item);`
);

// search
if (!game.includes('purgeDossier')) {
  game = game.replace(
    /const items:LootViewItem\[]=Array\.from\(\{length:Phaser\.Math\.Between\(2,4\)\},\(\)=>\{const defId=weightedLoot\(item\.lootTable\?\?'general'\);return\{uid:crypto\.randomUUID\(\),defId,amount:defId==='ammo9'\?Phaser\.Math\.Between\(6,14\):1\};\}\);/,
    `const items:LootViewItem[]=Array.from({length:Phaser.Math.Between(2,4)},()=>{const defId=weightedLoot(item.lootTable??'general');return{uid:crypto.randomUUID(),defId,amount:defId==='ammo9'?Phaser.Math.Between(6,14):1};});
    if (!this.evidenceFound && !this.searched.has('dossier_spawned') && (item.lootTable === 'military' || item.lootTable === 'medical')) {
       items.push({ uid: crypto.randomUUID(), defId: 'purgeDossier', amount: 1 });
       this.searched.add('dossier_spawned');
    }`
  );
}

// transferLoot
if (!game.includes('this.evidenceFound = true')) {
  game = game.replace(
    /private transferLoot\(item:LootViewItem\):boolean \{if\(item\.defId==='ammo9'\)/,
    `private transferLoot(item:LootViewItem):boolean {
    if (item.defId === 'purgeDossier') this.evidenceFound = true;
    if(item.defId==='ammo9')`
  );
}

// useRelay
if (!game.includes('this.missionState = \'travelling\'')) {
  game = game.replace(
    /private useRelay\(\):void \{const parts=this\.inventory\.count\('signal'\);if\(parts<6\)\{ui\.toast\(\`\$\{6-parts\} more signal parts required\`,true\);return;\}this\.inventory\.consume\('signal',6\);this\.relayComplete=true;this\.vitals\.health=Math\.min\(100,this\.vitals\.health\+30\);ui\.toast\('Relay powered\. Evacuation signal transmitted\.'\);this\.cameras\.main\.flash\(500,190,215,110\);this\.save\(\);\}/,
    `private useRelay():void {
    if (this.missionState !== 'inactive') { ui.toast('Relay is already activated.'); return; }
    const parts=this.inventory.count('signal');
    if(parts<6){ui.toast(\`\$\{6-parts\} more signal parts required\`,true);return;}
    this.inventory.consume('signal',6);
    this.relayComplete=true;
    this.vitals.health=Math.min(100,this.vitals.health+30);
    this.cameras.main.flash(500,190,215,110);
    
    this.missionState = 'travelling';
    this.timeRemaining = 180;
    const angle = Phaser.Math.Between(0, 360) * Math.PI / 180;
    const dist = Phaser.Math.Between(2100, 2700);
    this.extractionTarget = { x: this.player.x + Math.cos(angle) * dist, y: this.player.y + Math.sin(angle) * dist };
    ui.toast('[RADIO] "Signal received. Extraction team en route. Head to coordinates."', true);
    this.save();
  }`
  );
}

// talkNpc
if (!game.includes('this.maraRecruited = true')) {
  game = game.replace(
    /this\.companion\.body!\.setSize\(17,14\)\.setOffset\(8,31\);ui\.toast\('Mara joined you'\);/,
    `this.companion.body!.setSize(17,14).setOffset(8,31);this.maraRecruited=true;ui.toast('Mara joined you');`
  );
}

// updateMinimap
if (!game.includes('dots.push({ x: this.extractionTarget.x')) {
  game = game.replace(
    /else if\(item\.kind==='vehicle'\)dots\.push\(\{x:item\.x,y:item\.y,kind:'vehicle'\}\);/,
    `else if(item.kind==='vehicle')dots.push({x:item.x,y:item.y,kind:'vehicle'});
    if (this.extractionTarget && (this.missionState === 'travelling' || this.missionState === 'defending')) {
        dots.push({ x: this.extractionTarget.x, y: this.extractionTarget.y, kind: 'relay' });
    }`
  );
}

// save
if (!game.includes('evidenceFound: this.evidenceFound')) {
  game = game.replace(
    /equipment:\{flashlightCharge:this\.flashlightCharge\}\}\);/,
    `equipment:{flashlightCharge:this.flashlightCharge}, evidenceFound: this.evidenceFound, maraRecruited: this.maraRecruited, missionState: this.missionState, timeRemaining: this.timeRemaining, extractionTarget: this.extractionTarget, relayActivated: this.relayComplete});`
  );
}

// updateHud
if (!game.includes('let objTitle')) {
  game = game.replace(
    /ui\.updateHud\(\{\.\.\.this\.vitals,ammoMag:this\.weapon\.mag,ammoReserve:this\.weapon\.reserve,time:this\.worldTime,day:this\.day,weather:this\.weather,relayParts:this\.inventory\.count\('signal'\),weaponName:'PM-9 WOLF',flashlightCharge:this\.flashlightCharge,flashlightOn:this\.flashlight,effects:\[this\.vitals\.fatigue>65\?'FATIGUED':'',this\.scanUntil>this\.time\.now\?'ECHO SCAN':'',this\.driving\?'IN VEHICLE':''\]\.filter\(Boolean\),location:this\.locationName\(\)\}\);/,
    `let objTitle = 'Power the relay';
    let objCopy = \`PARTS \$\{this.inventory.count('signal')\}/6\`;
    let objFill = Math.min(100,this.inventory.count('signal')/6*100);
    
    if (this.missionState === 'travelling') {
        objTitle = 'REACH THE EXTRACTION ZONE';
        const dist = this.extractionTarget ? Math.round(Phaser.Math.Distance.Between(this.player.x, this.player.y, this.extractionTarget.x, this.extractionTarget.y) / 10) : 0;
        objCopy = \`DIST: \$\{dist\}M · TIME: \$\{Math.ceil(this.timeRemaining)\}S\`;
        objFill = Math.max(0, this.timeRemaining / 180 * 100);
    } else if (this.missionState === 'defending') {
        objTitle = 'DEFEND THE ZONE';
        objCopy = \`ETA: \$\{Math.ceil(this.timeRemaining)\}S\`;
        objFill = Math.max(0, this.timeRemaining / 45 * 100);
    } else if (this.missionState === 'helicopterLanding' || this.missionState === 'boarding') {
        objTitle = 'BOARD THE HELICOPTER';
        objCopy = 'EXTRACTION READY';
        objFill = 100;
    }
    
    ui.updateHud({...this.vitals,ammoMag:this.weapon.mag,ammoReserve:this.weapon.reserve,time:this.worldTime,day:this.day,weather:this.weather,relayParts:this.inventory.count('signal'),weaponName:'PM-9 WOLF',flashlightCharge:this.flashlightCharge,flashlightOn:this.flashlight,effects:[this.vitals.fatigue>65?'FATIGUED':'',this.scanUntil>this.time.now?'ECHO SCAN':'',this.driving?'IN VEHICLE':''].filter(Boolean),location:this.locationName(), objectiveTitle: objTitle, objectiveCopy: objCopy, objectiveFill: objFill});`
  );
}

// Add helicopter methods at the end of the class
if (!game.includes('private spawnHelicopter')) {
  game = game.replace(
    /}\s*$/,
    `
  private spawnHelicopter(immediate: boolean): void {
    const ex = this.extractionTarget!.x;
    const ey = this.extractionTarget!.y;
    
    this.heliShadow = this.add.image(ex, ey - 100, 'heli-body').setTint(0x000000).setAlpha(0.5).setDepth(WORLD_DEPTH_BASE + ey - 2);
    this.heliBody = this.add.image(ex, immediate ? ey : ey - 400, 'heli-body').setDepth(WORLD_DEPTH_BASE + ey + 50);
    this.heliBlade = this.add.image(ex, immediate ? ey : ey - 400, 'heli-blade').setDepth(WORLD_DEPTH_BASE + ey + 51);
    this.heliLight = this.add.rectangle(ex + 66, immediate ? ey : ey - 400, 4, 4, 0x8c2828).setDepth(WORLD_DEPTH_BASE + ey + 52);
    
    const finish = () => {
       this.missionState = 'boarding';
       this.world.interactions.push({ id: 'heli', kind: 'vehicle', x: ex, y: ey, label: 'Board Helicopter', object: this.heliBody! });
       for (let i = 0; i < 20; i++) {
          const dust = this.add.circle(ex + Phaser.Math.Between(-80, 80), ey + Phaser.Math.Between(-40, 40), Phaser.Math.Between(4, 12), 0x888888, 0.5).setDepth(WORLD_DEPTH_BASE + ey + 53);
          this.tweens.add({ targets: dust, y: dust.y - Phaser.Math.Between(20, 60), alpha: 0, scale: 2, duration: Phaser.Math.Between(1000, 2000), onComplete: () => dust.destroy() });
       }
    };
    
    if (immediate) {
       this.heliShadow.alpha = 0.5;
       finish();
    } else {
       this.tweens.add({
          targets: [this.heliBody, this.heliBlade, this.heliLight],
          y: ey,
          duration: 6000,
          ease: 'Sine.easeOut',
          onUpdate: () => {
             this.heliLight!.y = this.heliBody!.y; 
             this.heliShadow!.alpha = 0.5 * (1 - (ey - this.heliBody!.y) / 400);
          },
          onComplete: finish
       });
    }
    this.tweens.add({ targets: this.heliLight, alpha: 0, duration: 500, yoyo: true, repeat: -1 });
    audio.startHeli();
  }

  private boardHeli(): void {
    this.missionState = 'ending';
    this.player.setVisible(false);
    this.playerWeapon.setVisible(false);
    this.playerShadow.setVisible(false);
    this.interactionHighlight.setVisible(false);
    if (this.companion) this.companion.setVisible(false);
    ui.toast('Boarding...');
    
    const goodEnding = this.maraRecruited && this.companion && Phaser.Math.Distance.Between(this.companion.x, this.companion.y, this.extractionTarget!.x, this.extractionTarget!.y) < 300 && this.evidenceFound;
    this.time.delayedCall(1500, () => this.playEndingCutscene(goodEnding));
  }

  private playEndingCutscene(good: boolean): void {
     this.physics.world.isPaused = true;
     document.getElementById('hud')?.classList.remove('hud--active');
     
     if (good) {
         const ex = this.extractionTarget!.x;
         const ey = this.extractionTarget!.y;
         const s1 = this.add.image(ex - 40, ey + 20, 'zombie-military').setTint(0x000000).setDepth(WORLD_DEPTH_BASE + ey + 60);
         const s2 = this.add.image(ex + 40, ey + 20, 'zombie-military').setTint(0x000000).setDepth(WORLD_DEPTH_BASE + ey + 60).setFlipX(true);
         const msg = this.add.text(ex, ey + 80, 'Mara: "They are not here to save us!"', { fontFamily: '"Press Start 2P"', fontSize: '6px', color: '#fff' }).setOrigin(0.5).setDepth(999999);
         
         this.time.delayedCall(3000, () => {
             msg.setText('Mara: "Take them down!"');
             this.time.delayedCall(500, () => { audio.shot(); this.cameras.main.flash(50, 255,255,255); s1.setAngle(90); });
             this.time.delayedCall(900, () => { audio.shot(); this.cameras.main.flash(50, 255,255,255); s2.setAngle(-90); });
             this.time.delayedCall(2500, () => {
                 msg.destroy();
                 this.tweens.add({ targets: [this.heliBody!, this.heliBlade!, this.heliLight!, this.heliShadow!], y: ey - 500, duration: 4000, ease: 'Sine.easeIn' });
                 this.time.delayedCall(3000, () => {
                     this.cameras.main.fadeOut(1500, 0, 0, 0);
                     this.time.delayedCall(2000, () => this.showEndingScreen('THE SIGNAL ESCAPED', 'Sector 07 will not be forgotten.'));
                 });
             });
         });
     } else {
         this.cameras.main.fadeOut(2000, 0, 0, 0);
         audio.stopHeli();
         this.time.delayedCall(2500, () => {
            const ex = this.cameras.main.worldView.centerX;
            const ey = this.cameras.main.worldView.centerY;
            const msg1 = this.add.text(ex, ey, '“Package secured. Clean the witness.”', { fontFamily: '"Press Start 2P"', fontSize: '8px', color: '#c8cbb8' }).setOrigin(0.5).setDepth(999999).setScrollFactor(0);
            this.time.delayedCall(3500, () => {
               msg1.destroy();
               audio.shot();
               this.time.delayedCall(1500, () => {
                  this.showEndingScreen('WITNESS REMOVED', 'The truth died inside Sector 07.');
               });
            });
         });
     }
  }

  private showEndingScreen(title: string, desc: string): void {
     this.missionState = 'completed';
     SaveService.clear();
     localStorage.setItem('dead-sector-ending', title);
     ui.showEnding(title, desc, this.stats.kills, this.day);
  }
}
`
  );
}

fs.writeFileSync('src/game/scenes/GameScene.ts', game);
console.log('GameScene.ts updated');
