import Phaser from 'phaser';
import { ITEMS, weightedLoot } from '../data/items';
import { emit, on } from '../events';
import { platformBridge } from '../platform/CrazyGamesBridge';
import { audio } from '../systems/AudioSystem';
import { InventorySystem } from '../systems/InventorySystem';

import { SaveService, type SaveData } from '../systems/SaveService';
import { WORLD_DEPTH_BASE, WorldSystem, type WorldInteraction } from '../world/WorldSystem';
import { ui, type LootViewItem } from '../../ui/UIController';

interface Vitals { health:number;hunger:number;thirst:number;fatigue:number;bleeding:number;infection:number; }
interface Noise {x:number;y:number;radius:number;expires:number;}
interface RunStats {kills:number;shots:number;startedAt:number;}
interface ActiveLoot {source:WorldInteraction;items:LootViewItem[];}

type Zombie=Phaser.Physics.Arcade.Sprite;

export class GameScene extends Phaser.Scene {
  private activeRun=false;
  private player!:Phaser.Physics.Arcade.Sprite;
  private playerShadow!:Phaser.GameObjects.Image;
  private playerWeapon!:Phaser.GameObjects.Image;
  private aimAngle=0;
  private interactionHighlight!:Phaser.GameObjects.Graphics;
  private world!:WorldSystem;
  private zombies!:Phaser.Physics.Arcade.Group;
  private bullets!:Phaser.Physics.Arcade.Group;
  private pickups!:Phaser.Physics.Arcade.Group;
  private inventory!:InventorySystem;
  private keys!:Record<string,Phaser.Input.Keyboard.Key>;
  private cursors!:Phaser.Types.Input.Keyboard.CursorKeys;
  private vitals:Vitals={health:100,hunger:88,thirst:84,fatigue:0,bleeding:0,infection:0};
  private stats:RunStats={kills:0,shots:0,startedAt:Date.now()};
  private weapon={mag:12,reserve:36,capacity:12,reloading:false,reloadStart:0,reloadTime:1450,nextShot:0};
  private worldTime=18.7;
  private day=1;
  private seed=0;
  private searched=new Set<string>();
  private noises:Noise[]=[];
  private nearest:WorldInteraction|null=null;
  private inventoryOpen=false;
  private lootOpen=false;
  private activeLoot?:ActiveLoot;
  private paused=false;
  private flashlight=true;
  private flashlightCharge=100;
  private scanUntil=0;
  private nextScan=0;
  private nextStep=0;
  private nextHud=0;
  private nextSave=0;
  private weather:'OVERCAST'|'RAIN'|'FOG'='OVERCAST';
  private nextWeather=0;
  private darkness!:Phaser.GameObjects.Rectangle;
  private flashlightGlow!:Phaser.GameObjects.Image;
  private flashlightCutout!:Phaser.GameObjects.Image;
  private fog!:Phaser.GameObjects.Particles.ParticleEmitter;
  private vehicle?:Phaser.Physics.Arcade.Image;
  private driving=false;
  private companion?:Zombie;
  private relayComplete=false;
  private evidenceFound = false;
  private maraRecruited = false;
  private builtObjects: {id:string, kind:string, x:number, y:number}[] = [];
  private missionState: 'inactive'|'relayActivated'|'travelling'|'defending'|'helicopterLanding'|'boarding'|'ending'|'completed' = 'inactive';
  private timeRemaining = 0;
  private extractionTarget?: {x:number, y:number};
  private heliBody?: Phaser.GameObjects.Image;
  private heliBlade?: Phaser.GameObjects.Image;
  private heliShadow?: Phaser.GameObjects.Image;
  private heliLight?: Phaser.GameObjects.Rectangle;


  constructor(){super('game');}

  create(data?:{start?:{continue:boolean;seed?:number}}):void {
    const offStart=on<{continue:boolean}>('run:start',detail=>this.scene.restart({start:detail}));
    this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>{offStart();});
    if(!data?.start)return;
    this.activeRun=true;if(!data.start.continue)SaveService.clear();this.setupRun(data.start.continue?SaveService.load():null,data.start.seed);
    this.registerEvents();ui.showGame();platformBridge.gameplayStart();audio.unlock();
  }

  update(time:number,delta:number):void {
    if(!this.activeRun||this.paused||this.inventoryOpen||this.lootOpen)return;
    if (this.missionState === 'ending' || this.missionState === 'completed') {
        if (this.heliBlade) this.heliBlade.rotation += delta * 0.02;
        return;
    }
    if (this.heliBlade) this.heliBlade.rotation += delta * 0.02;
    this.world.update(this.player.x,this.player.y);
    this.updatePlayer(time,delta);this.updateBullets(time);this.updateZombies(time,delta);this.updateSurvival(delta);this.updateAtmosphere(time,delta);this.updateInteraction();

    if(time>this.nextHud){this.nextHud=time+100;this.updateHud();this.updateMinimap();}
    if(time>this.nextSave){this.nextSave=time+15000;this.save();}
  }



  private setupRun(save:SaveData|null,seedOverride?:number):void {
    this.seed=seedOverride??save?.seed??(crypto.getRandomValues(new Uint32Array(1))[0]&0x7fffffff);this.searched=new Set(save?.world.searched??[]);this.worldTime=save?.world.time??18.7;this.day=save?.world.day??1;this.stats=save?.stats??{kills:0,shots:0,startedAt:Date.now()};
    this.vitals=save?.player?{health:save.player.health,hunger:save.player.hunger,thirst:save.player.thirst,fatigue:save.player.fatigue,bleeding:save.player.bleeding,infection:save.player.infection}:{health:100,hunger:88,thirst:84,fatigue:0,bleeding:0,infection:0};
    this.weaponDefId = save?.weapon.id ?? 'pistol';
    this.weaponName = ITEMS[this.weaponDefId].name;
    const capacity = this.weaponDefId === 'shotgun' ? 5 : (this.weaponDefId === 'crossbow' ? 1 : 12);
    const reloadTime = this.weaponDefId === 'shotgun' ? 2200 : (this.weaponDefId === 'crossbow' ? 1800 : 1450);
    this.weapon={mag:save?.weapon.mag??12,reserve:save?.weapon.reserve??36,capacity,reloading:false,reloadStart:0,reloadTime,nextShot:0};
    this.flashlightCharge=Phaser.Math.Clamp(save?.equipment?.flashlightCharge??100,0,100);this.flashlight=this.flashlightCharge>0;
    this.evidenceFound = save?.evidenceFound ?? false;
    this.maraRecruited = save?.maraRecruited ?? false;
    this.missionState = (save?.missionState as any) ?? 'inactive';
    this.timeRemaining = save?.timeRemaining ?? 0;
    this.extractionTarget = save?.extractionTarget;
    this.relayComplete = save?.relayActivated ?? false;
    this.inventory=new InventorySystem(save?.inventory);if(!save){this.inventory.add('pistol');this.inventory.add('ammo9',36);this.inventory.add('bandage',2);this.inventory.add('water');this.inventory.add('cloth',2);}
    ui.bindInventory(this.inventory);
    this.physics.world.setBounds(-9600,-9600,19200,19200);
    this.zombies=this.physics.add.group({maxSize:120});this.bullets=this.physics.add.group({maxSize:96});this.pickups=this.physics.add.group({maxSize:80});
    const startX=save?.player.x??510,startY=save?.player.y??520;
    this.playerShadow=this.add.image(startX,startY+18,'shadow').setDepth(WORLD_DEPTH_BASE+startY-2).setScale(.78);
    this.player=this.physics.add.sprite(startX,startY,'player').setDepth(WORLD_DEPTH_BASE+startY).setCollideWorldBounds(true);this.player.body!.setSize(17,15).setOffset(8,30);this.player.setMaxVelocity(150);
    this.playerWeapon=this.add.image(startX+10,startY-2,'player-weapon').setOrigin(.28,.5).setDepth(WORLD_DEPTH_BASE+startY+5);
    this.world=new WorldSystem(this,this.seed,this.searched,(x,y,type,chunk)=>this.spawnZombie(x,y,type,chunk));this.world.update(this.player.x,this.player.y);
    this.events.on('chunk:unload',(chunkKey:string)=>{for(const object of this.zombies.getChildren()){const zombie=object as Zombie;if(zombie.active&&zombie!==this.companion&&zombie.getData('chunk')===chunkKey){(zombie.getData('shadow') as Phaser.GameObjects.Image|undefined)?.setVisible(false);zombie.setActive(false).setVisible(false).setVelocity(0);zombie.body!.enable=false;}}});
    this.physics.add.collider(this.player,this.world.obstacles);this.physics.add.collider(this.zombies,this.world.obstacles);this.physics.add.collider(this.zombies,this.zombies);this.physics.add.overlap(this.bullets,this.zombies,(bullet,zombie)=>this.bulletHit(bullet as Phaser.Physics.Arcade.Image,zombie as Zombie));this.physics.add.overlap(this.player,this.pickups,(_player,pickup)=>this.collectPickup(pickup as Phaser.Physics.Arcade.Image));
    this.cameras.main.startFollow(this.player,true,.12,.12);this.cameras.main.setZoom(innerWidth>=960&&innerHeight>=520?2:1.5);this.cameras.main.setBackgroundColor(0x121414);this.input.setDefaultCursor('crosshair');
    const resizeCamera=(gameSize:Phaser.Structs.Size)=>this.cameras.main.setZoom(gameSize.width>=960&&gameSize.height>=520?2:1.5);
    this.scale.on(Phaser.Scale.Events.RESIZE,resizeCamera);this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>this.scale.off(Phaser.Scale.Events.RESIZE,resizeCamera));
    this.interactionHighlight=this.add.graphics().setDepth(WORLD_DEPTH_BASE+30000);
    this.darkness=this.add.rectangle(0,0,4000,2400,0x020303,.2).setScrollFactor(0).setDepth(WORLD_DEPTH_BASE+50000);if(!this.textures.exists('flashlight-soft')){const texture=this.textures.createCanvas('flashlight-soft',680,420)!,light=texture.context,gradient=light.createRadialGradient(54,210,8,54,210,610);gradient.addColorStop(0,'rgba(255,255,255,.98)');gradient.addColorStop(.18,'rgba(255,255,255,.9)');gradient.addColorStop(.58,'rgba(255,255,255,.5)');gradient.addColorStop(.84,'rgba(255,255,255,.17)');gradient.addColorStop(1,'rgba(255,255,255,0)');light.save();light.filter='blur(16px)';light.fillStyle=gradient;light.beginPath();light.moveTo(38,210);light.quadraticCurveTo(300,45,652,76);light.lineTo(652,344);light.quadraticCurveTo(300,375,38,210);light.fill();light.restore();texture.refresh();}this.flashlightCutout=new Phaser.GameObjects.Image(this,innerWidth/2,innerHeight/2,'flashlight-soft').setOrigin(54/680,.5).setScrollFactor(0);const darknessMask=this.flashlightCutout.createBitmapMask();darknessMask.invertAlpha=true;this.darkness.setMask(darknessMask);this.flashlightGlow=this.add.image(innerWidth/2,innerHeight/2,'flashlight-soft').setOrigin(54/680,.5).setScrollFactor(0).setDepth(WORLD_DEPTH_BASE+50001).setBlendMode(Phaser.BlendModes.ADD).setTint(0xded9bd).setAlpha(.09);
    const fogTexture=this.textures.createCanvas('fog-dot',90,46)!;const ctx=fogTexture.context;ctx.fillStyle='rgba(184,195,177,.2)';ctx.beginPath();ctx.ellipse(45,23,42,18,0,0,Math.PI*2);ctx.fill();fogTexture.refresh();this.fog=this.add.particles(0,0,'fog-dot',{x:{min:0,max:innerWidth},y:{min:0,max:innerHeight},lifespan:9000,speedX:{min:8,max:18},scale:{start:.5,end:1.4},alpha:{start:0,end:.13},frequency:720,quantity:1}).setScrollFactor(0).setDepth(WORLD_DEPTH_BASE+50002);
    this.keys=this.input.keyboard!.addKeys('W,A,S,D,R,E,Q,F,SHIFT,TAB,ESC') as Record<string,Phaser.Input.Keyboard.Key>;this.cursors=this.input.keyboard!.createCursorKeys();this.input.keyboard!.addCapture(['TAB','SPACE']);
    this.input.keyboard!.on('keydown-TAB',(event:KeyboardEvent)=>{event.preventDefault();emit('inventory:toggle');});this.keys.E.on('down',()=>this.lootOpen?this.closeLoot():this.interact());this.keys.Q.on('down',()=>this.scan());this.keys.F.on('down',()=>{if(!this.flashlight&&this.flashlightCharge<=0){ui.toast('Flashlight battery empty',true);return;}this.flashlight=!this.flashlight;ui.toast(this.flashlight?'Flashlight on':'Flashlight off');});this.keys.R.on('down',()=>this.reload());this.keys.ESC.on('down',()=>emit('pause:toggle'));
    this.input.on('pointerdown',(pointer:Phaser.Input.Pointer)=>{if(pointer.leftButtonDown())this.fire(this.time.now,pointer);});
    this.nextWeather=this.time.now+25000;this.setWeather('OVERCAST');
    if (this.missionState !== 'inactive' && this.missionState !== 'completed' && this.extractionTarget) {
       if (this.missionState === 'helicopterLanding' || this.missionState === 'boarding') {
           this.spawnHelicopter(true);
       }
    }
    if (this.maraRecruited && !this.companion) {
        this.companion=this.spawnZombie(this.player.x+45,this.player.y,'slow','companion');
        this.companion.setTexture('npc').setRotation(0).setFlipX(false).setData('health',100).setData('maxHealth',100).setData('damage',14).setData('shadowOffset',19).setTint(0xffffff);
        this.companion.body!.setSize(17,14).setOffset(8,31);
    }
    this.builtObjects = save?.world.builtObjects ?? [];
    for (const obj of this.builtObjects) {
        if (obj.kind === 'stash') {
            this.world.interactions.push({ id: obj.id, kind: 'container', x: obj.x, y: obj.y, label: 'Stash Box', lootTable: 'stash' });
            this.add.rectangle(obj.x, obj.y, 24, 16, 0x4d3c2a).setDepth(WORLD_DEPTH_BASE+obj.y);
        }
    }
    for (const obj of this.builtObjects) {
        if (obj.kind === 'campfire') {
            this.add.circle(obj.x, obj.y, 8, 0xcd853f).setDepth(WORLD_DEPTH_BASE+obj.y);
            this.add.circle(obj.x, obj.y, 4, 0xffaa00).setDepth(WORLD_DEPTH_BASE+obj.y+1); // Fire glow
            this.add.pointlight(obj.x, obj.y, 0xff7700, 120, 0.5, 0.05);
        }
    }
    if (save?.world.droppedItems) {
        for (const item of save.world.droppedItems) {
            this.spawnPickup(item.x, item.y, item.defId, item.amount);
        }
    }
  }

  private registerEvents():void {
    const cleanups=[
      on('pause:toggle',()=>this.togglePause()),on('inventory:toggle',()=>this.toggleInventory()),on<{uid:string;x:number;y:number}>('inventory:move',d=>{if(!this.inventory.move(d.uid,d.x,d.y))ui.toast('No room here',true);}),
      on<{uid:string}>('inventory:rotate',d=>{if(!this.inventory.rotate(d.uid))ui.toast('Not enough room',true);}),on<{uid:string}>('inventory:use',d=>this.useItem(d.uid)),on<{uid:string}>('inventory:drop',d=>this.dropItem(d.uid)),on('craft:bandage',()=>this.craftBandage()),on('craft:molotov',()=>this.craftMolotov()),on('craft:stash',()=>this.craftStash()),on('craft:campfire',()=>this.craftCampfire()),on<{uid:string}>('loot:take',d=>this.takeLoot(d.uid)),on('loot:take-all',()=>this.takeAllLoot()),on('loot:close',()=>this.closeLoot()),on('run:quit',()=>this.quit())
    ];this.events.once(Phaser.Scenes.Events.SHUTDOWN,()=>cleanups.forEach(clean=>clean()));
    platformBridge.onPauseRequested=()=>{if(!this.paused)this.togglePause();};platformBridge.onMuteChanged=muted=>audio.setMuted(muted);
  }

  private updatePlayer(time:number,delta:number):void {
    if(this.driving&&this.vehicle){this.updateVehicle(delta);return;}
    const left=this.keys.A.isDown||this.cursors.left.isDown,right=this.keys.D.isDown||this.cursors.right.isDown,up=this.keys.W.isDown||this.cursors.up.isDown,down=this.keys.S.isDown||this.cursors.down.isDown;let dx=Number(right)-Number(left),dy=Number(down)-Number(up);const moving=dx!==0||dy!==0;
    if(moving){const length=Math.hypot(dx,dy);dx/=length;dy/=length;const running=this.keys.SHIFT.isDown&&this.vitals.fatigue<94,speed=running?150:105;this.player.setVelocity(dx*speed,dy*speed);this.vitals.fatigue=Math.min(100,this.vitals.fatigue+(running?.009:-.012)*delta);if(time>this.nextStep){this.nextStep=time+(running?330:460);audio.step();this.addNoise(this.player.x,this.player.y,running?180:75,350);}}else{this.player.setVelocity(0);this.vitals.fatigue=Math.max(0,this.vitals.fatigue-.02*delta);}
    const pointer=this.input.activePointer,worldPoint=this.cameras.main.getWorldPoint(pointer.x,pointer.y);this.aimAngle=Phaser.Math.Angle.Between(this.player.x,this.player.y,worldPoint.x,worldPoint.y);const aimingLeft=Math.cos(this.aimAngle)<0;this.player.setRotation(0).setFlipX(aimingLeft);this.playerWeapon.setPosition(this.player.x,this.player.y-2).setRotation(this.aimAngle).setFlipY(aimingLeft);
    this.player.setDepth(WORLD_DEPTH_BASE+this.player.y+4);this.playerWeapon.setDepth(WORLD_DEPTH_BASE+this.player.y+6);this.playerShadow.setPosition(this.player.x,this.player.y+18).setDepth(WORLD_DEPTH_BASE+this.player.y-2);
    if(pointer.isDown&&pointer.leftButtonDown())this.fire(time,pointer);
  }

  private fire(time:number,pointer:Phaser.Input.Pointer):void {
    if(this.weapon.reloading||time<this.weapon.nextShot||this.driving||this.paused||this.inventoryOpen||this.lootOpen)return;if(this.weapon.mag<=0){this.weapon.nextShot=time+250;ui.toast('Magazine empty',true);audio.hit();return;}this.weapon.mag--;this.stats.shots++;
    const target=this.cameras.main.getWorldPoint(pointer.x,pointer.y);
    const base=Phaser.Math.Angle.Between(this.player.x,this.player.y,target.x,target.y);
    const wType = this.weaponDefId;
    this.weapon.nextShot=time+(wType==='shotgun'?900:wType==='crossbow'?1200:210);
    const pellets = wType === 'shotgun' ? 8 : 1;
    const spreadMax = wType === 'shotgun' ? 12 : (wType === 'crossbow' ? 0.5 : 2.2);
    const dmgMin = wType === 'shotgun' ? 8 : (wType === 'crossbow' ? 45 : 22);
    const dmgMax = wType === 'shotgun' ? 11 : (wType === 'crossbow' ? 55 : 29);
    const noise = wType === 'shotgun' ? 1200 : (wType === 'crossbow' ? 50 : 720);
    for (let i=0; i<pellets; i++) {
        const spread=Phaser.Math.DegToRad(spreadMax+this.vitals.fatigue*.035);
        const angle=base+Phaser.Math.FloatBetween(-spread,spread);
        const bullet=this.bullets.get(this.player.x+Math.cos(angle)*22,this.player.y+Math.sin(angle)*22,'bullet') as Phaser.Physics.Arcade.Image;
        if(!bullet) continue;
        bullet.setActive(true).setVisible(true).setRotation(angle).setDepth(WORLD_DEPTH_BASE+this.player.y+30);
        bullet.body!.enable=true;bullet.setVelocity(Math.cos(angle)*860,Math.sin(angle)*860);
        bullet.setData('expires',time+(wType==='shotgun'?250:720));
        bullet.setData('damage',Phaser.Math.Between(dmgMin,dmgMax));
        bullet.setData('previousX',bullet.x);bullet.setData('previousY',bullet.y);
    }
    this.player.setVelocity(this.player.body!.velocity.x-Math.cos(base)*18,this.player.body!.velocity.y-Math.sin(base)*18);
    this.cameras.main.shake(wType==='shotgun'?100:45, wType==='shotgun'?0.005:0.0022);
    if(wType!=='crossbow') audio.shot(); else audio.hit();
    this.addNoise(this.player.x,this.player.y,noise,1600);
    if(wType!=='crossbow'){
        const flash=this.add.circle(this.player.x+Math.cos(base)*24,this.player.y+Math.sin(base)*24,wType==='shotgun'?12:7,0xb8b8ad,.9).setDepth(WORLD_DEPTH_BASE+this.player.y+31);
        this.tweens.add({targets:flash,alpha:0,scale:2,duration:55,onComplete:()=>flash.destroy()});
    }
  }

  private reload():void {if(this.weapon.reloading||this.weapon.mag>=this.weapon.capacity||this.weapon.reserve<=0)return;this.weapon.reloading=true;this.weapon.reloadStart=this.time.now;ui.toast('Reloading');this.time.delayedCall(this.weapon.reloadTime,()=>{if(!this.activeRun)return;const need=this.weapon.capacity-this.weapon.mag,moved=Math.min(need,this.weapon.reserve);this.weapon.mag+=moved;this.weapon.reserve-=moved;this.weapon.reloading=false;ui.setReload(null);});}

  private updateBullets(time:number):void {for(const object of this.bullets.getChildren()){const bullet=object as Phaser.Physics.Arcade.Image;if(!bullet.active)continue;if(time>bullet.getData('expires')){this.recycleBullet(bullet);continue;}const previousX=bullet.getData('previousX') as number,previousY=bullet.getData('previousY') as number,line=new Phaser.Geom.Line(previousX,previousY,bullet.x,bullet.y);let hit:Zombie|null=null,nearest=Number.POSITIVE_INFINITY;for(const target of this.zombies.getChildren()){const zombie=target as Zombie;if(!zombie.active||zombie===this.companion)continue;const bounds=zombie.getBounds(),box=new Phaser.Geom.Rectangle(bounds.x+bounds.width*.14,bounds.y+bounds.height*.07,bounds.width*.72,bounds.height*.88);if(!Phaser.Geom.Intersects.LineToRectangle(line,box)&&!box.contains(bullet.x,bullet.y))continue;const distance=Phaser.Math.Distance.Squared(previousX,previousY,zombie.x,zombie.y);if(distance<nearest){nearest=distance;hit=zombie;}}if(hit)this.bulletHit(bullet,hit);else{bullet.setData('previousX',bullet.x);bullet.setData('previousY',bullet.y);}}if(this.weapon.reloading)ui.setReload(Math.min(1,(time-this.weapon.reloadStart)/this.weapon.reloadTime));}
  private recycleBullet(bullet:Phaser.Physics.Arcade.Image):void {bullet.setActive(false).setVisible(false).setVelocity(0);bullet.body!.enable=false;}

  private spawnZombie(x:number,y:number,type:string,chunk:string):Zombie {
    const config={
      slow:{hp:72,speed:30,damage:8,texture:'zombie-slow',bodyW:18,bodyH:14,bodyX:8,bodyY:30,shadowY:18,shadowScale:.85},
      fast:{hp:48,speed:55,damage:6,texture:'zombie-fast',bodyW:16,bodyH:13,bodyX:8,bodyY:28,shadowY:17,shadowScale:.8},
      brute:{hp:190,speed:24,damage:17,texture:'zombie-brute',bodyW:28,bodyH:18,bodyX:8,bodyY:34,shadowY:22,shadowScale:1.1},
      military:{hp:108,speed:36,damage:10,texture:'zombie-military',bodyW:20,bodyH:15,bodyX:8,bodyY:32,shadowY:19,shadowScale:.9},
      infected:{hp:84,speed:42,damage:7,texture:'zombie-infected',bodyW:20,bodyH:15,bodyX:8,bodyY:32,shadowY:19,shadowScale:.9},
      mutant:{hp:260,speed:31,damage:22,texture:'zombie-mutant',bodyW:30,bodyH:20,bodyX:8,bodyY:36,shadowY:24,shadowScale:1.25}
    }[type]??{hp:72,speed:30,damage:8,texture:'zombie-slow',bodyW:18,bodyH:14,bodyX:8,bodyY:30,shadowY:18,shadowScale:.85};
    const zombie=this.zombies.get(x,y,config.texture) as Zombie;
    zombie.setTexture(config.texture).setRotation(0).setFlipX(false).clearTint().setActive(true).setVisible(true).setDepth(WORLD_DEPTH_BASE+y);
    zombie.body!.enable=true;zombie.body!.setSize(config.bodyW,config.bodyH).setOffset(config.bodyX,config.bodyY);
    let shadow=zombie.getData('shadow') as Phaser.GameObjects.Image|undefined;
    if(!shadow)shadow=this.add.image(x,y+config.shadowY,'shadow');
    shadow.setPosition(x,y+config.shadowY).setScale(config.shadowScale).setVisible(true).setDepth(WORLD_DEPTH_BASE+y-2);
    zombie.setData({type,health:config.hp,maxHealth:config.hp,speed:config.speed,damage:config.damage,alerted:false,targetX:x,targetY:y,nextThink:0,nextAttack:0,nextGroan:0,chunk,wander:Math.random()*Math.PI*2,shadow,shadowOffset:config.shadowY});return zombie;
  }

  private updateZombies(time:number,delta:number):void {
    this.noises=this.noises.filter(noise=>noise.expires>time);for(const object of this.zombies.getChildren()){const zombie=object as Zombie;if(!zombie.active)continue;zombie.setDepth(WORLD_DEPTH_BASE+zombie.y+4);const shadow=zombie.getData('shadow') as Phaser.GameObjects.Image|undefined;shadow?.setPosition(zombie.x,zombie.y+(zombie.getData('shadowOffset') as number??18)).setDepth(WORLD_DEPTH_BASE+zombie.y-2);if(this.companion&&zombie===this.companion){this.updateCompanion(zombie,time,delta);continue;}const dist=Phaser.Math.Distance.Between(zombie.x,zombie.y,this.player.x,this.player.y);let alerted=zombie.getData('alerted') as boolean;if(dist<220&&!this.driving)alerted=true;for(const noise of this.noises){if(Phaser.Math.Distance.Between(zombie.x,zombie.y,noise.x,noise.y)<noise.radius){alerted=true;zombie.setData('targetX',noise.x);zombie.setData('targetY',noise.y);}}
      if(alerted){const wasAlerted=zombie.getData('alerted') as boolean;zombie.setData('alerted',true);if(!wasAlerted)this.alertPack(zombie);if(time>zombie.getData('nextGroan')&&dist<430){zombie.setData('nextGroan',time+Phaser.Math.Between(3500,8000));audio.zombie(Phaser.Math.Clamp(1-dist/470,.12,1),Phaser.Math.Clamp((zombie.x-this.player.x)/360,-1,1));}if(dist<560||this.driving){zombie.setData('targetX',this.player.x);zombie.setData('targetY',this.player.y);}if(dist<(zombie.getData('type')==='mutant'?43:36)){zombie.setVelocity(0);if(time>zombie.getData('nextAttack')){zombie.setData('nextAttack',time+850);this.damagePlayer(zombie.getData('damage'),zombie.getData('type'));}}else{const angle=Phaser.Math.Angle.Between(zombie.x,zombie.y,zombie.getData('targetX'),zombie.getData('targetY'));zombie.setVelocity(Math.cos(angle)*zombie.getData('speed'),Math.sin(angle)*zombie.getData('speed')).setRotation(0).setFlipX(Math.cos(angle)<0);}}
      else{if(time>zombie.getData('nextThink')){zombie.setData('nextThink',time+Phaser.Math.Between(1400,3200));zombie.setData('wander',(zombie.getData('wander') as number)+Phaser.Math.FloatBetween(-1.5,1.5));}const angle=zombie.getData('wander') as number;zombie.setVelocity(Math.cos(angle)*10,Math.sin(angle)*10).setRotation(0).setFlipX(Math.cos(angle)<0);}
      if(zombie.body!.blocked.left||zombie.body!.blocked.right||zombie.body!.blocked.up||zombie.body!.blocked.down)zombie.setData('wander',(zombie.getData('wander') as number)+Phaser.Math.FloatBetween(1,2.3));
    }
  }

  private bulletHit(bullet:Phaser.Physics.Arcade.Image,zombie:Zombie):void {if(!bullet.active||!zombie.active||zombie===this.companion)return;const roll=Math.random(),zone=roll>.84?'HEAD':roll>.28?'TORSO':'LIMB',factor=zone==='HEAD'?2.35:zone==='LIMB'?.62:1,damage=Math.round((bullet.getData('damage') as number)*factor);zombie.setData('health',(zombie.getData('health') as number)-damage);zombie.setData('alerted',true);this.recycleBullet(bullet);this.blood(zombie.x,zombie.y,zone==='HEAD'?1.4:.8);this.floatingText(zombie.x,zombie.y-20,`${zone} ${damage}`,zone==='HEAD'?'#e7ca79':'#d8d9ce');audio.hit();if(zombie.getData('health')<=0)this.killZombie(zombie);}
  private killZombie(zombie:Zombie):void {this.stats.kills++;this.add.image(zombie.x,zombie.y,'blood').setAlpha(.75).setAngle(Phaser.Math.Between(0,3)*90).setDepth(WORLD_DEPTH_BASE+zombie.y-2);if(Math.random()<.34)this.spawnPickup(zombie.x,zombie.y,Math.random()>.55?'ammo9':Math.random()>.45?'cloth':'bandage');(zombie.getData('shadow') as Phaser.GameObjects.Image|undefined)?.setVisible(false);zombie.setActive(false).setVisible(false).setVelocity(0);zombie.body!.enable=false;}
  private damagePlayer(amount:number,type='slow'):void {const armor=this.inventory.count('vest')>0?.76:1;const damage=amount*armor;this.vitals.health-=damage;if(Math.random()<(type==='mutant'?.48:.28))this.vitals.bleeding=Math.min(5,this.vitals.bleeding+1);if(Math.random()<(type==='infected'?.42:.13))this.vitals.infection=Math.min(100,this.vitals.infection+Phaser.Math.FloatBetween(type==='infected'?5:1.5,type==='infected'?11:4));audio.bite(type==='mutant'?1.25:1);this.cameras.main.shake(130,.008);this.cameras.main.flash(80,120,20,15,false);ui.toast(`Bite −${Math.ceil(damage)} HP`,true);if(this.vitals.health<=0)this.die();
  }

  private updateSurvival(delta:number):void {const minutes=delta/60000;this.worldTime+=minutes*1.5;if(this.worldTime>=24){this.worldTime-=24;this.day++;ui.toast(`Day ${this.day} has begun`);}this.vitals.hunger=Math.max(0,this.vitals.hunger-minutes*1.65);this.vitals.thirst=Math.max(0,this.vitals.thirst-minutes*2.35);if(this.vitals.bleeding>0)this.vitals.health-=this.vitals.bleeding*minutes*2.5;if(this.vitals.hunger<=0||this.vitals.thirst<=0)this.vitals.health-=minutes*8;if(this.vitals.infection>70)this.vitals.health-=minutes*(this.vitals.infection-70)*.12;
    // Fatigue and Campfire logic
    this.vitals.fatigue = Math.min(100, this.vitals.fatigue + minutes * 3);
    const nearFire = this.builtObjects.some(o => o.kind === 'campfire' && Phaser.Math.Distance.Between(this.player.x, this.player.y, o.x, o.y) < 100);
    if (nearFire) this.vitals.fatigue = Math.max(0, this.vitals.fatigue - minutes * 20);
    if (this.vitals.fatigue > 90) this.vitals.health -= minutes * 2;
    // Random SOS event
    if (Math.random() < minutes * 0.05 && !this.world.interactions.some(i => i.id === 'sos_event')) {
       const angle = Math.random() * Math.PI * 2;
       const sx = this.player.x + Math.cos(angle) * 1200;
       const sy = this.player.y + Math.sin(angle) * 1200;
       this.world.interactions.push({ id: 'sos_event', kind: 'npc', x: sx, y: sy, label: 'Survivor SOS' });
       ui.toast('[RADIO] "Mayday! We are surrounded! Coordinates attached!"', true);
       audio.scan();
    }
    if(this.vitals.health<=0)this.die();
    if (this.missionState === 'travelling' || this.missionState === 'defending') {
       this.timeRemaining = Math.max(0, this.timeRemaining - delta / 1000);
       if (this.missionState === 'travelling') {
          if (Math.random() < 0.02 * (delta / 16)) {
             const angle = Math.random() * Math.PI * 2;
             this.spawnZombie(this.player.x + Math.cos(angle) * 450, this.player.y + Math.sin(angle) * 450, Math.random() > 0.6 ? 'fast' : 'mutant', '');
          }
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
             this.spawnZombie(this.extractionTarget!.x + Math.cos(angle) * 400, this.extractionTarget!.y + Math.sin(angle) * 400, Math.random() > 0.8 ? 'mutant' : 'fast', '');
          }
          if (this.timeRemaining <= 0) {
             this.missionState = 'helicopterLanding';
             this.spawnHelicopter(false);
          }
       }
    }
  }

  private updateAtmosphere(time:number,delta:number):void {const centerX=innerWidth/2,centerY=innerHeight/2,solar=Math.max(0,Math.sin((this.worldTime-6)/12*Math.PI)),daylight=solar*solar*(3-2*solar),weatherDim=this.weather==='FOG'?.12:this.weather==='RAIN'?.08:.04,night=1-daylight,darknessAlpha=Phaser.Math.Clamp(Phaser.Math.Linear(.968,.34,daylight)+weatherDim*daylight,.3,.97),r=Math.round(2+28*daylight),g=Math.round(3+29*daylight),b=Math.round(3+20*daylight);this.darkness.setFillStyle(Phaser.Display.Color.GetColor(r,g,b),darknessAlpha);if(this.flashlight){this.flashlightCharge=Math.max(0,this.flashlightCharge-delta/4800);if(this.flashlightCharge<=0){this.flashlight=false;ui.toast('Flashlight battery depleted',true);}}if(this.flashlight){const pointer=this.input.activePointer,angle=Phaser.Math.Angle.Between(centerX,centerY,pointer.x,pointer.y),lowCharge=Phaser.Math.Clamp(this.flashlightCharge/15,0,1),flicker=.985+Math.sin(time*.011)*.012-(1-lowCharge)*Math.max(0,Math.sin(time*.047))*.08,beam=.22+night*.78;this.flashlightCutout.setPosition(centerX,centerY).setRotation(angle).setScale(flicker).setAlpha(beam);this.flashlightGlow.setPosition(centerX,centerY).setRotation(angle).setScale(flicker).setAlpha(.018+night*.072).setVisible(true);}else{this.flashlightCutout.setScale(.001);this.flashlightGlow.setVisible(false);}
    if(time>this.nextWeather){this.nextWeather=time+Phaser.Math.Between(28000,52000);this.setWeather(Phaser.Utils.Array.GetRandom(['OVERCAST','RAIN','FOG'] as const));}
    this.fog.setAlpha((this.weather==='FOG'?.48:this.weather==='RAIN'?.14:.06)*(.35+daylight*.65));
  }
  private setWeather(weather:typeof this.weather):void {this.weather=weather;ui.setRain(weather==='RAIN');}

  private updateInteraction():void {if(this.vehicle){const vehicleEntry=this.world.interactions.find(entry=>entry.object===this.vehicle);if(vehicleEntry){vehicleEntry.x=this.vehicle.x;vehicleEntry.y=this.vehicle.y;}}this.nearest=this.world.nearestInteraction(this.player.x,this.player.y,this.driving?105:74);ui.setInteraction(this.nearest?.label??null);this.interactionHighlight.clear();if(this.nearest){const size=this.nearest.kind==='vehicle'?64:this.nearest.kind==='relay'?42:28;this.interactionHighlight.lineStyle(2,0xb7bab8,.9).strokeRect(this.nearest.x-size,this.nearest.y-size,this.nearest.kind==='vehicle'?size*2:size*2,this.nearest.kind==='vehicle'?size*1.05:size*2);this.interactionHighlight.fillStyle(0xb7bab8,.86).fillRect(this.nearest.x-2,this.nearest.y-size-8,4,5);}}
  private interact():void {if(!this.nearest)return;const item=this.nearest;if(item.id==='heli')this.boardHeli();else if(item.kind==='container')this.search(item);else if(item.kind==='relay')this.useRelay();else if(item.kind==='npc')this.talkNpc();else if(item.kind==='vehicle')this.useVehicle(item);}
  private search(item:WorldInteraction):void {if(this.searched.has(item.id)){ui.toast('Empty');return;}this.world.markSearched(item.id);const items:LootViewItem[]=Array.from({length:Phaser.Math.Between(2,4)},()=>{const defId=weightedLoot(item.lootTable??'general');return{uid:crypto.randomUUID(),defId,amount:defId==='ammo9'?Phaser.Math.Between(6,14):1};});
    if (!this.evidenceFound && !this.searched.has('dossier_spawned') && (item.lootTable === 'military' || item.lootTable === 'medical')) {
       items.push({ uid: crypto.randomUUID(), defId: 'purgeDossier', amount: 1 });
       this.searched.add('dossier_spawned');
    }this.activeLoot={source:item,items};this.lootOpen=true;this.player.setVelocity(0);this.physics.world.isPaused=true;this.interactionHighlight.setVisible(false);ui.setInteraction(null);ui.showLoot(items,this.lootTitle(item.lootTable));audio.pickup();this.addNoise(item.x,item.y,90,400);}
  private lootTitle(table?:string):string {return({medical:'Medical cabinet',military:'Security cache',kitchen:'Pantry',garage:'Tool case'} as Record<string,string>)[table??'']??'Field container';}
  private transferLoot(item:LootViewItem):boolean {
    if (item.defId === 'purgeDossier') this.evidenceFound = true;
    if(item.defId==='ammo9'){this.weapon.reserve+=item.amount;return true;}return this.inventory.add(item.defId,item.amount);}
  private takeLoot(uid:string):void {if(!this.activeLoot)return;const item=this.activeLoot.items.find(entry=>entry.uid===uid);if(!item)return;if(!this.transferLoot(item)){ui.toast('Backpack full',true);return;}this.activeLoot.items=this.activeLoot.items.filter(entry=>entry.uid!==uid);ui.updateLoot(this.activeLoot.items);ui.toast(`${ITEMS[item.defId].name} +${item.amount}`);audio.pickup();}
  private takeAllLoot():void {if(!this.activeLoot)return;let moved=0;for(const item of [...this.activeLoot.items]){if(!this.transferLoot(item))continue;this.activeLoot.items=this.activeLoot.items.filter(entry=>entry.uid!==item.uid);moved++;}ui.updateLoot(this.activeLoot.items);if(moved)audio.pickup();if(this.activeLoot.items.length)ui.toast('Backpack full',true);}
  private closeLoot():void {if(!this.lootOpen)return;const loot=this.activeLoot;if(loot){loot.items.forEach((item,index)=>this.spawnPickup(loot.source.x+((index%3)-1)*16,loot.source.y+Math.floor(index/3)*15,item.defId,item.amount));}this.activeLoot=undefined;this.lootOpen=false;ui.hideLoot();this.physics.world.isPaused=false;this.interactionHighlight.setVisible(true);}
  private spawnPickup(x:number,y:number,defId:string,amount?:number):void {const pickup=this.pickups.get(x,y,'pickup') as Phaser.Physics.Arcade.Image;if(!pickup)return;pickup.setActive(true).setVisible(true).setDepth(WORLD_DEPTH_BASE+y+2).setData('defId',defId).setData('amount',amount??null).setTint(ITEMS[defId].color);pickup.body!.enable=true;pickup.setVelocity(Phaser.Math.Between(-25,25),Phaser.Math.Between(-25,25));pickup.setDrag(70);}
  private collectPickup(pickup:Phaser.Physics.Arcade.Image):void {const id=pickup.getData('defId') as string,stored=pickup.getData('amount') as number|null,amount=stored??(id==='ammo9'?Phaser.Math.Between(5,12):1);if(id==='ammo9'){this.weapon.reserve+=amount;ui.toast(`9×19 +${amount}`);}else if(this.inventory.add(id,amount)){ui.toast(`${ITEMS[id].name} +${amount}`);}else{ui.toast('Backpack full',true);return;}audio.pickup();pickup.setActive(false).setVisible(false).setVelocity(0);pickup.body!.enable=false;}

  private scan():void {const time=this.time.now;if(time<this.nextScan){ui.toast(`Scanner charging: ${Math.ceil((this.nextScan-time)/1000)}s`,true);return;}this.nextScan=time+12000;this.scanUntil=time+2600;audio.scan();this.addNoise(this.player.x,this.player.y,1050,2300);const ring=this.add.circle(this.player.x,this.player.y,20,0x8b8e88,.08).setStrokeStyle(3,0xb8bbb4,.8).setDepth(WORLD_DEPTH_BASE+30000);this.tweens.add({targets:ring,scale:28,alpha:0,duration:1200,ease:'Cubic.Out',onComplete:()=>ring.destroy()});for(const item of this.world.interactions){if(item.kind==='container'&&!this.searched.has(item.id)&&Phaser.Math.Distance.Between(this.player.x,this.player.y,item.x,item.y)<680){const image=item.object as Phaser.GameObjects.Image;image.setTint(0xbfc2ba);this.time.delayedCall(2500,()=>image.active&&image.clearTint());}}ui.toast('Pulse transmitted');}
  private addNoise(x:number,y:number,radius:number,duration:number):void {this.noises.push({x,y,radius,expires:this.time.now+duration});}

  private useRelay():void {
    if (this.missionState !== 'inactive') { ui.toast('Relay is already activated.'); return; }
    const parts=this.inventory.count('signal');
    if(parts<6){ui.toast(`${6-parts} more signal parts required`,true);return;}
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
  }
  private talkNpc():void {
    if(!this.nearest)return;
    if(this.nearest.id === 'sos_event') {
       const nearbyZombies = this.zombies.getChildren().filter(z => z.active && Phaser.Math.Distance.Between((z as any).x, (z as any).y, this.nearest!.x, this.nearest!.y) < 600);
       if (nearbyZombies.length > 0) {
           ui.toast('Survivor: "Help! Kill these things first!"', true);
       } else {
           ui.toast('Survivor: "Thanks for saving me. Take this."');
           this.spawnPickup(this.player.x, this.player.y, 'medkit');
           this.spawnPickup(this.player.x, this.player.y, 'crossbow');
           this.spawnPickup(this.player.x, this.player.y, 'bolts', 10);
           this.world.interactions = this.world.interactions.filter(i => i.id !== 'sos_event');
       }
       return;
    }
    if(!this.companion){if(this.inventory.count('scrap')>=2){this.inventory.consume('scrap',2);this.companion=this.spawnZombie(this.player.x+45,this.player.y,'slow','companion');this.companion.setTexture('npc').setRotation(0).setFlipX(false).setData('health',100).setData('maxHealth',100).setData('damage',14).setData('shadowOffset',19).setTint(0xffffff);this.companion.body!.setSize(17,14).setOffset(8,31);this.maraRecruited=true;ui.toast('Mara joined you');}else ui.toast('Mara: bring me 2 mechanical parts and I will come with you.');}else if(this.weapon.reserve<18){this.weapon.reserve+=12;ui.toast('Mara gave you 12 rounds');}else ui.toast('Mara: stay close. Noise brings all of them.');}
  private updateCompanion(npc:Zombie,time:number,_delta:number):void {let target:Zombie|null=null,best=320;for(const object of this.zombies.getChildren()){const zombie=object as Zombie;if(!zombie.active||zombie===npc)continue;const d=Phaser.Math.Distance.Between(npc.x,npc.y,zombie.x,zombie.y);if(d<best){best=d;target=zombie;}}if(target&&time>npc.getData('nextAttack')){npc.setData('nextAttack',time+740);target.setData('health',(target.getData('health') as number)-14);this.blood(target.x,target.y,.5);if(target.getData('health')<=0)this.killZombie(target);}const dist=Phaser.Math.Distance.Between(npc.x,npc.y,this.player.x,this.player.y);if(dist>58){const angle=Phaser.Math.Angle.Between(npc.x,npc.y,this.player.x,this.player.y);npc.setVelocity(Math.cos(angle)*50,Math.sin(angle)*50).setRotation(0).setFlipX(Math.cos(angle)<0);}else npc.setVelocity(0).setRotation(0);}

  private useVehicle(item:WorldInteraction):void {this.vehicle=item.object as Phaser.Physics.Arcade.Image;if(this.driving){this.driving=false;this.player.setVisible(true).setPosition(this.vehicle.x,this.vehicle.y+52);this.playerWeapon.setVisible(true);this.playerShadow.setVisible(true);this.vehicle.setVelocity(0);item.label='Enter station wagon';ui.toast('You left the vehicle');return;}const missing=[];if(!this.inventory.count('carKey'))missing.push('keys');if(!this.inventory.count('gas'))missing.push('fuel');if(!this.inventory.count('repairKit'))missing.push('repair kit');if(missing.length){ui.toast(`Required: ${missing.join(', ')}`,true);return;}this.inventory.consume('gas',1);this.inventory.consume('repairKit',1);this.world.makePersistent(item);this.driving=true;this.player.setVisible(false);this.playerWeapon.setVisible(false);this.playerShadow.setVisible(false);(this.vehicle.body as Phaser.Physics.Arcade.Body).setImmovable(false);if(!this.vehicle.getData('collider')){this.physics.add.collider(this.vehicle,this.world.obstacles);this.vehicle.setData('collider',true);}item.label='Exit vehicle';ui.toast('The engine starts. Press E to exit.');this.addNoise(this.vehicle.x,this.vehicle.y,850,2500);}
  private updateVehicle(_delta:number):void {if(!this.vehicle)return;const forward=Number(this.keys.W.isDown)-Number(this.keys.S.isDown),turn=Number(this.keys.D.isDown)-Number(this.keys.A.isDown);this.vehicle.rotation+=turn*.036*(forward>=0?1:-1);const speed=forward*310;this.vehicle.setVelocity(Math.cos(this.vehicle.rotation)*speed,Math.sin(this.vehicle.rotation)*speed);this.player.setPosition(this.vehicle.x,this.vehicle.y);this.aimAngle=this.vehicle.rotation;this.addNoise(this.vehicle.x,this.vehicle.y,640,300);}

  private alertPack(source:Zombie):void {for(const object of this.zombies.getChildren()){const zombie=object as Zombie;if(!zombie.active||zombie===source||zombie===this.companion)continue;if(Phaser.Math.Distance.Between(source.x,source.y,zombie.x,zombie.y)<190){zombie.setData('alerted',true);zombie.setData('targetX',this.player.x);zombie.setData('targetY',this.player.y);}}}

  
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
  private useItem(uid:string):void {const item=this.inventory.get(uid);if(!item)return;switch(item.defId){case'bandage':this.vitals.health=Math.min(100,this.vitals.health+14);this.vitals.bleeding=0;break;case'medkit':this.vitals.health=Math.min(100,this.vitals.health+45);this.vitals.infection=Math.max(0,this.vitals.infection-12);break;case'canned':this.vitals.hunger=Math.min(100,this.vitals.hunger+32);this.vitals.thirst=Math.max(0,this.vitals.thirst-4);break;case'water':this.vitals.thirst=Math.min(100,this.vitals.thirst+40);break;case'battery':if(this.flashlightCharge>=100){ui.toast('Flashlight is already fully charged');return;}this.flashlightCharge=Math.min(100,this.flashlightCharge+40);break;
  case'pistol': case'shotgun': case'crossbow': this.equipWeapon(uid); return;
  case'molotov':
    this.throwMolotov();
    break;
  case'stash':
    this.buildStash();
    break;
  case'campfire':
    this.buildCampfire();
    break;
  default:return;}this.inventory.remove(uid,1);ui.toast(item.defId==='battery'?`Flashlight charged: ${Math.ceil(this.flashlightCharge)}%`:`${ITEMS[item.defId].name}: used`);audio.pickup();}
  private buildStash():void {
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
  private dropItem(uid:string):void {const removed=this.inventory.remove(uid,1);if(!removed)return;this.spawnPickup(this.player.x+Math.cos(this.aimAngle)*30,this.player.y+Math.sin(this.aimAngle)*30,removed.defId);ui.toast(`${ITEMS[removed.defId].name}: dropped`);}
  private craftBandage():void {if(!this.inventory.consume('cloth',2)){ui.toast('Requires 2× cloth',true);return;}if(!this.inventory.add('bandage')){this.inventory.add('cloth',2);ui.toast('No room for the bandage',true);return;}ui.toast('Improvised bandage crafted');audio.pickup();}

  private toggleInventory():void {if(this.lootOpen){this.closeLoot();return;}if(this.paused)return;this.inventoryOpen=!this.inventoryOpen;this.physics.world.isPaused=this.inventoryOpen;this.interactionHighlight.setVisible(!this.inventoryOpen);ui.showInventory(this.inventoryOpen);}
  private togglePause():void {if(this.lootOpen){this.closeLoot();return;}if(this.inventoryOpen){this.toggleInventory();return;}this.paused=!this.paused;this.physics.world.isPaused=this.paused;ui.showPause(this.paused);if(this.paused){platformBridge.gameplayStop();audio.setMuted(true);}else{platformBridge.gameplayStart();audio.setMuted(false);}}
  private quit():void {if(this.lootOpen)this.closeLoot();this.save();this.activeRun=false;platformBridge.gameplayStop();audio.setMuted(true);ui.showMenu();this.scene.restart();}
  private die():void {if(!this.activeRun)return;this.activeRun=false;this.physics.world.isPaused=true;platformBridge.gameplayStop();SaveService.clear();ui.showGameOver(this.stats.kills,Math.max(1,Math.floor((Date.now()-this.stats.startedAt)/60000)));void fetch('/api/runs',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({sessionId:crypto.randomUUID(),score:this.stats.kills*100+this.day*50,days:this.day,kills:this.stats.kills})}).catch(()=>{});}

  private save():void {if(!this.activeRun)return;SaveService.save({
      version:1,seed:this.seed,player:{x:this.player.x,y:this.player.y,...this.vitals},
      inventory:this.inventory.items.map(item=>({...item})),
      world:{time:this.worldTime,day:this.day,searched:[...this.searched],relayParts:this.inventory.count('signal'), builtObjects: this.builtObjects, droppedItems: this.pickups.getChildren().filter(p=>p.active).map(p=>({defId: p.getData('defId'), amount: p.getData('amount') || 1, x: (p as Phaser.GameObjects.Image).x, y: (p as Phaser.GameObjects.Image).y}))},
      stats:this.stats,weapon:{id:this.weaponDefId, mag:this.weapon.mag,reserve:this.weapon.reserve},equipment:{flashlightCharge:this.flashlightCharge}, evidenceFound: this.evidenceFound, maraRecruited: this.maraRecruited, missionState: this.missionState, timeRemaining: this.timeRemaining, extractionTarget: this.extractionTarget, relayActivated: this.relayComplete});
  }
  private updateHud():void {let objTitle = 'Power the relay';
    let objCopy = `PARTS ${this.inventory.count('signal')}/6`;
    let objFill = Math.min(100,this.inventory.count('signal')/6*100);
    
    if (this.missionState === 'travelling') {
        objTitle = 'REACH THE EXTRACTION ZONE';
        const dist = this.extractionTarget ? Math.round(Phaser.Math.Distance.Between(this.player.x, this.player.y, this.extractionTarget.x, this.extractionTarget.y) / 10) : 0;
        objCopy = `DIST: ${dist}M · TIME: ${Math.ceil(this.timeRemaining)}S`;
        objFill = Math.max(0, this.timeRemaining / 180 * 100);
    } else if (this.missionState === 'defending') {
        objTitle = 'DEFEND THE ZONE';
        objCopy = `ETA: ${Math.ceil(this.timeRemaining)}S`;
        objFill = Math.max(0, this.timeRemaining / 45 * 100);
    } else if (this.missionState === 'helicopterLanding' || this.missionState === 'boarding') {
        objTitle = 'BOARD THE HELICOPTER';
        objCopy = 'EXTRACTION READY';
        objFill = 100;
    }
    
    ui.updateHud({...this.vitals,ammoMag:this.weapon.mag,ammoReserve:this.weapon.reserve,time:this.worldTime,day:this.day,weather:this.weather,relayParts:this.inventory.count('signal'),weaponName:'PM-9 WOLF',flashlightCharge:this.flashlightCharge,flashlightOn:this.flashlight,effects:[this.vitals.fatigue>65?'FATIGUED':'',this.scanUntil>this.time.now?'ECHO SCAN':'',this.driving?'IN VEHICLE':''].filter(Boolean),location:this.locationName(), objectiveTitle: objTitle, objectiveCopy: objCopy, objectiveFill: objFill});}
  private updateMinimap():void {const dots:Array<{x:number;y:number;kind:'zombie'|'loot'|'structure'|'relay'|'npc'|'vehicle'}>=[];for(const object of this.zombies.getChildren()){const z=object as Zombie;if(z.active&&z!==this.companion&&Phaser.Math.Distance.Between(z.x,z.y,this.player.x,this.player.y)<310)dots.push({x:z.x,y:z.y,kind:'zombie'});}for(const item of this.world.interactions){if(item.kind==='relay')dots.push({x:item.x,y:item.y,kind:'relay'});else if(item.kind==='npc')dots.push({x:item.x,y:item.y,kind:'npc'});else if(item.kind==='vehicle')dots.push({x:item.x,y:item.y,kind:'vehicle'});
    if (this.extractionTarget && (this.missionState === 'travelling' || this.missionState === 'defending')) {
        dots.push({ x: this.extractionTarget.x, y: this.extractionTarget.y, kind: 'relay' });
    }else if(this.scanUntil>this.time.now&&!this.searched.has(item.id))dots.push({x:item.x,y:item.y,kind:'loot'});else dots.push({x:item.x,y:item.y,kind:'structure'});}ui.drawMinimap({x:this.player.x,y:this.player.y,angle:this.aimAngle},dots);}
  private locationName():string {return this.world.locationName(this.player.x,this.player.y);}
  private blood(x:number,y:number,scale:number):void {const blood=this.add.image(x+Phaser.Math.Between(-5,5),y+Phaser.Math.Between(-5,5),'blood').setScale(scale).setAlpha(.75).setDepth(WORLD_DEPTH_BASE+y-1).setAngle(Phaser.Math.Between(0,360));this.tweens.add({targets:blood,alpha:.22,duration:12000,delay:6000,onComplete:()=>blood.destroy()});for(let i=0;i<4;i++){const drop=this.add.circle(x,y,Phaser.Math.Between(1,3),0x7c201b,.9).setDepth(WORLD_DEPTH_BASE+30000);this.tweens.add({targets:drop,x:x+Phaser.Math.Between(-25,25),y:y+Phaser.Math.Between(-25,25),alpha:0,duration:260,onComplete:()=>drop.destroy()});}}
  private floatingText(x:number,y:number,text:string,color:string):void {const label=this.add.text(x,y,text,{fontFamily:'"Press Start 2P"',fontSize:'7px',color,stroke:'#000',strokeThickness:3,resolution:2}).setOrigin(.5).setDepth(WORLD_DEPTH_BASE+30000);this.tweens.add({targets:label,y:y-28,alpha:0,duration:720,onComplete:()=>label.destroy()});}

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
    
    const goodEnding = Boolean(this.maraRecruited && this.companion && Phaser.Math.Distance.Between(this.companion.x, this.companion.y, this.extractionTarget!.x, this.extractionTarget!.y) < 300 && this.evidenceFound);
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
