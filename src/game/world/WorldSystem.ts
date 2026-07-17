import Phaser from 'phaser';

export type InteractionKind='container'|'relay'|'npc'|'vehicle';
export interface WorldInteraction { id:string; kind:InteractionKind; x:number; y:number; label:string; object:Phaser.GameObjects.GameObject; lootTable?:'kitchen'|'medical'|'military'|'garage'|'general'; }
interface Interior {x:number;y:number;w:number;h:number;}
interface Chunk { root:Phaser.GameObjects.Container; bodies:Phaser.GameObjects.GameObject[]; interactions:WorldInteraction[]; interiors:Interior[]; }
type District='residential'|'mall'|'supermarket'|'park'|'plaza'|'checkpoint'|'industrial';
export const WORLD_DEPTH_BASE=100000;

export class WorldSystem {
  readonly chunkSize=960;
  readonly obstacles:Phaser.Physics.Arcade.StaticGroup;
  readonly interactions:WorldInteraction[]=[];
  private chunks=new Map<string,Chunk>();
  private currentChunk='';

  constructor(private readonly scene:Phaser.Scene,private readonly seed:number,private readonly searched:Set<string>,private readonly spawnZombie:(x:number,y:number,type:string,chunkKey:string)=>Phaser.Physics.Arcade.Sprite) {
    this.obstacles=scene.physics.add.staticGroup();
  }

  update(x:number,y:number):void {
    const cx=Math.floor(x/this.chunkSize),cy=Math.floor(y/this.chunkSize),key=`${cx},${cy}`;
    if(key===this.currentChunk)return;this.currentChunk=key;
    const needed=new Set<string>();for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){const id=`${cx+dx},${cy+dy}`;needed.add(id);if(!this.chunks.has(id))this.load(cx+dx,cy+dy);}
    for(const [id,chunk] of this.chunks)if(!needed.has(id)){for(const item of chunk.interactions){const i=this.interactions.indexOf(item);if(i>=0)this.interactions.splice(i,1);}this.scene.tweens.killTweensOf(chunk.root.list);for(const body of chunk.bodies)body.destroy();chunk.root.destroy(true);this.scene.events.emit('chunk:unload',id);this.chunks.delete(id);}
  }

  nearestInteraction(x:number,y:number,maxDistance=72):WorldInteraction|null {let result:null|WorldInteraction=null,best=maxDistance;for(const item of this.interactions){const d=Phaser.Math.Distance.Between(x,y,item.x,item.y);if(d<best){best=d;result=item;}}return result;}

  isIndoors(x:number,y:number):boolean {for(const chunk of this.chunks.values())for(const room of chunk.interiors)if(Math.abs(x-room.x)<room.w/2&&Math.abs(y-room.y)<room.h/2)return true;return false;}

  locationName(x:number,y:number):string {
    const cx=Math.floor(x/this.chunkSize),cy=Math.floor(y/this.chunkSize);
    if(cx===0&&cy===0)return 'SHELTER // SECTOR 07';
    const names:Record<District,string>={
      residential:'RESIDENTIAL BLOCK',mall:'ABANDONED MALL',supermarket:'NORTH SUPERMARKET',
      park:'CITY PARK',plaza:'RUINED PLAZA',checkpoint:'CHECKPOINT',industrial:'INDUSTRIAL ZONE'
    };
    return `${names[this.districtAt(cx,cy)]} // ${cx}:${cy}`;
  }

  markSearched(id:string):void {
    this.searched.add(id);
    const found=this.interactions.find(item=>item.id===id);
    if(found){
      const image=found.object as Phaser.GameObjects.Image;
      image.setTint?.(0x4e554c);
      (image.getData?.('marker') as Phaser.GameObjects.Image|undefined)?.setVisible(false);
      found.label='Empty';
    }
  }

  makePersistent(item:WorldInteraction):void {
    for(const chunk of this.chunks.values()){
      chunk.bodies=chunk.bodies.filter(object=>object!==item.object);
      chunk.interactions=chunk.interactions.filter(candidate=>candidate!==item);
    }
    if(!this.interactions.includes(item))this.interactions.push(item);
  }

  private load(cx:number,cy:number):void {
    const key=`${cx},${cy}`;
    const originX=cx*this.chunkSize,originY=cy*this.chunkSize,rng=this.rng(cx,cy);
    const root=this.scene.add.container(0,0).setDepth(-100000),bodies:Phaser.GameObjects.GameObject[]=[],interactions:WorldInteraction[]=[],interiors:Interior[]=[];
    const biome=(Math.abs(cx*7+cy*11)%4);
    const groundKey=biome===0||biome===2?'ground-grass-a':'ground-grass-b';
    root.add(this.scene.add.tileSprite(originX+480,originY+480,this.chunkSize,this.chunkSize,groundKey).setDepth(-30));
    for(let i=0;i<34;i++){
      const px=originX+rng()*this.chunkSize,py=originY+rng()*this.chunkSize;
      root.add(this.scene.add.rectangle(px,py,4+rng()*10,2+rng()*5,rng()>.5?0x586045:0x15241c,.72).setAngle(rng()*90).setDepth(-29));
    }

    const roadV=cx%3===0,roadH=cy%3===0;
    if(roadV){
      root.add(this.scene.add.tileSprite(originX+480,originY+480,186,this.chunkSize,'road-asphalt').setDepth(-26));
      root.add(this.scene.add.tileSprite(originX+377,originY+480,20,this.chunkSize,'floor-concrete').setDepth(-25));
      root.add(this.scene.add.tileSprite(originX+583,originY+480,20,this.chunkSize,'floor-concrete').setDepth(-25));
      for(let y=originY+20;y<originY+950;y+=82)root.add(this.scene.add.rectangle(originX+480,y,5,38,0xc4b76b,.82).setDepth(-24));
    }
    if(roadH){
      root.add(this.scene.add.tileSprite(originX+480,originY+480,this.chunkSize,186,'road-asphalt').setDepth(-26));
      root.add(this.scene.add.tileSprite(originX+480,originY+377,this.chunkSize,20,'floor-concrete').setDepth(-25));
      root.add(this.scene.add.tileSprite(originX+480,originY+583,this.chunkSize,20,'floor-concrete').setDepth(-25));
      for(let x=originX+20;x<originX+950;x+=82)root.add(this.scene.add.rectangle(x,originY+480,38,5,0xc4b76b,.82).setDepth(-24));
    }

    const safeFromRoad=(px:number,py:number,w=0,h=0)=>!(roadV&&Math.abs(px-(originX+480))<125+w/2)&&!(roadH&&Math.abs(py-(originY+480))<125+h/2);
    const zones:Array<{x:number;y:number;w:number;h:number}>=[];
    const district=this.districtAt(cx,cy);
    const centerX=originX+480,centerY=originY+480;
    if(district==='mall'){
      zones.push({x:centerX,y:centerY,w:690,h:520});
      interiors.push({x:centerX,y:centerY,w:632,h:452});
      this.buildMall(root,bodies,interactions,key,centerX,centerY,rng);
    }else if(district==='supermarket'){
      zones.push({x:centerX,y:centerY,w:610,h:440});
      interiors.push({x:centerX,y:centerY,w:552,h:392});
      this.buildSupermarket(root,bodies,interactions,key,centerX,centerY,rng);
    }else if(district==='park'){
      zones.push({x:centerX,y:centerY,w:700,h:620});
      this.buildPark(root,bodies,centerX,centerY,rng);
    }else if(district==='plaza'){
      const px=roadV?originX+720:centerX,py=roadH?originY+720:centerY;
      zones.push({x:px,y:py,w:350,h:350});this.buildPlaza(root,bodies,px,py,rng);
    }else if(district==='checkpoint'){
      this.buildCheckpoint(root,bodies,interactions,key,centerX,centerY,roadV,roadH,rng);
    }else if(district==='industrial'){
      const bx=roadV?originX+715:centerX,by=roadH?originY+715:centerY;
      zones.push({x:bx,y:by,w:370,h:300});interiors.push({x:bx,y:by,w:352,h:272});this.buildWarehouse(root,bodies,interactions,key,bx,by,rng);
    }

    if(district==='residential'||district==='plaza'||district==='checkpoint'||district==='industrial'){
      const buildingCount=district==='residential'?3+Math.floor(rng()*2):1+Math.floor(rng()*2);
      for(let i=0;i<buildingCount;i++){
        const w=164+Math.floor(rng()*100),h=136+Math.floor(rng()*78);
        let placed=false;
        for(let attempt=0;attempt<24&&!placed;attempt++){
          const bx=originX+125+rng()*710,by=originY+125+rng()*710;
          const overlaps=zones.some(zone=>Math.abs(zone.x-bx)<(zone.w+w)/2+40&&Math.abs(zone.y-by)<(zone.h+h)/2+40);
          if(safeFromRoad(bx,by,w,h)&&!overlaps){
            zones.push({x:bx,y:by,w,h});
            const shape=i%3===0?'l':i%3===1?'t':'rect';interiors.push({x:bx,y:by,w:w-18,h:h-18});if(shape!=='rect'){const wingW=shape==='l'?w*.48:w*.72,wingH=h*.52,wingX=shape==='l'?bx+w*.32:bx,wingY=by-h*.55;interiors.push({x:wingX,y:wingY,w:wingW-16,h:wingH-14});}this.buildBuilding(root,bodies,interactions,key,i,bx,by,w,h,rng,shape);placed=true;
          }
        }
      }
    }

    for(let i=0;i<18+Math.floor(rng()*10);i++){
      const px=originX+40+rng()*880,py=originY+40+rng()*880;
      const inBuilding=zones.some(zone=>Math.abs(zone.x-px)<zone.w/2+34&&Math.abs(zone.y-py)<zone.h/2+42);
      if(!safeFromRoad(px,py)||inBuilding)continue;
      const kind=district==='park'?(rng()>.12?'tree':'rock'):(rng()>.26?'tree':'rock');
      const image=this.scene.physics.add.staticImage(px,py,kind).setDepth(WORLD_DEPTH_BASE+py);
      image.body!.setSize(kind==='tree'?30:36,kind==='tree'?25:24).setOffset(kind==='tree'?18:6,kind==='tree'?49:10);
      this.obstacles.add(image);bodies.push(image);
    }
    for(let i=0;i<4;i++){
      const px=originX+100+rng()*760,py=originY+100+rng()*760;
      if((roadV||roadH)&&rng()>.45){const wreck=this.scene.physics.add.staticImage(px,py,'wreck').setAngle((roadH?0:90)+Math.round(rng()*4-2)*3).setDepth(WORLD_DEPTH_BASE+py);this.obstacles.add(wreck);bodies.push(wreck);}
    }
    const zombieBonus=district==='mall'||district==='supermarket'?4:district==='checkpoint'?2:0;
    const zombieCount=4+zombieBonus+Math.floor(rng()*6);for(let i=0;i<zombieCount;i++){const roll=rng();this.spawnZombie(originX+60+rng()*840,originY+60+rng()*840,roll>.96?'mutant':roll>.86?'brute':roll>.72?'fast':roll>.59?'military':roll>.46?'infected':'slow',key);}
    if(cx===0&&cy===0){
      interiors.push({x:370,y:360,w:234,h:126});
      root.add(this.scene.add.tileSprite(370,360,250,142,'floor-concrete').setDepth(-4));
      root.add(this.scene.add.rectangle(370,360,258,150).setStrokeStyle(5,0x7d8180,.9).setDepth(-3));
      root.add(this.scene.add.text(282,294,'SAFE // 07',{fontFamily:'"Press Start 2P"',fontSize:'8px',color:'#c3c6c5',backgroundColor:'#171919',padding:{x:6,y:4}}).setDepth(300));
      const relay=this.scene.add.image(330,350,'relay').setDepth(370);root.add(relay);
      interactions.push({id:'relay-main',kind:'relay',x:330,y:350,label:'Relay station',object:relay});
      const npcShadow=this.scene.add.image(410,374,'shadow').setScale(.82).setDepth(371);root.add(npcShadow);
      const npc=this.scene.physics.add.sprite(410,360,'npc').setDepth(WORLD_DEPTH_BASE+380).setImmovable(true);npc.body!.setSize(17,14).setOffset(8,31);bodies.push(npc);
      interactions.push({id:'npc-mara',kind:'npc',x:410,y:360,label:'Talk to Mara',object:npc});
    }
    if(cx===1&&cy===0){const vehicle=this.scene.physics.add.image(originX+470,originY+480,'vehicle').setDepth(WORLD_DEPTH_BASE+originY+500);vehicle.body!.setSize(82,34);bodies.push(vehicle);interactions.push({id:'vehicle-main',kind:'vehicle',x:vehicle.x,y:vehicle.y,label:'Inspect station wagon',object:vehicle});}
    this.interactions.push(...interactions);this.chunks.set(key,{root,bodies,interactions,interiors});
  }

  private buildBuilding(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],interactions:WorldInteraction[],chunk:string,index:number,x:number,y:number,w:number,h:number,rng:()=>number,shape:'rect'|'l'|'t'='rect'):void {
    const roll=rng();
    const tableType:WorldInteraction['lootTable']=roll>.82?'medical':roll>.64?'military':roll>.43?'kitchen':'general';
    const sign=tableType==='medical'?'MED':tableType==='military'?'SEC':tableType==='kitchen'?'SHOP':'APT';
    const signColor=tableType==='medical'?'#d96358':tableType==='military'?'#d3bb64':tableType==='kitchen'?'#6fa9b4':'#b7c77a';
    const floorKey=tableType==='medical'?'floor-tile':'floor-concrete';
    const wall=14,door=48;

    root.add(this.scene.add.rectangle(x+9,y+12,w+22,h+22,0x070a08,.52).setDepth(-8));
    root.add(this.scene.add.tileSprite(x,y,w,h,floorKey).setDepth(-6));
    root.add(this.scene.add.rectangle(x,y,w+4,h+4).setStrokeStyle(4,0x171b19,1).setDepth(-5));
    if(shape!=='rect'){
      const wingW=shape==='l'?w*.48:w*.72,wingH=h*.52;
      const wingX=shape==='l'?x+w*.32:x,wingY=y-h*.55;
      root.add(this.scene.add.rectangle(wingX+7,wingY+9,wingW+16,wingH+16,0x070a08,.48).setDepth(-8));
      root.add(this.scene.add.tileSprite(wingX,wingY,wingW,wingH,floorKey).setDepth(-6));
      root.add(this.scene.add.rectangle(wingX,wingY,wingW+4,wingH+4).setStrokeStyle(4,0x171b19,1).setDepth(-5));
    }

    const addWall=(wx:number,wy:number,ww:number,wh:number)=>{
      root.add(this.scene.add.tileSprite(wx,wy,ww,wh,'wall-brick').setDepth(wy+20));
      const body=this.scene.physics.add.staticImage(wx,wy,'__DEFAULT').setDisplaySize(ww,wh).setVisible(false);
      body.refreshBody();this.obstacles.add(body);bodies.push(body);
    };
    if(shape==='rect')addWall(x,y-h/2,w,wall);
    else{
      const wingW=shape==='l'?w*.48:w*.72,wingH=h*.52,wingX=shape==='l'?x+w*.32:x,wingY=y-h*.55,gap=44;
      const leftW=wingX-gap/2-(x-w/2),rightW=x+w/2-(wingX+gap/2);
      if(leftW>8)addWall(x-w/2+leftW/2,y-h/2,leftW,wall);
      if(rightW>8)addWall(wingX+gap/2+rightW/2,y-h/2,rightW,wall);
      addWall(wingX,wingY-wingH/2,wingW,wall);addWall(wingX-wingW/2,wingY,wall,wingH);addWall(wingX+wingW/2,wingY,wall,wingH);
      addWall(wingX-wingW/4-gap/4,wingY+wingH/2,wingW/2-gap/2,wall);addWall(wingX+wingW/4+gap/4,wingY+wingH/2,wingW/2-gap/2,wall);
    }
    addWall(x-w/2,y,wall,h);addWall(x+w/2,y,wall,h);
    addWall(x-w/4-door/4,y+h/2,w/2-door/2,wall);addWall(x+w/4+door/4,y+h/2,w/2-door/2,wall);
    addWall(x,y-h*.05,w*.58,8);

    root.add(this.scene.add.image(x,y+h/2+12,'door-mat').setDepth(y+h/2+10));
    root.add(this.scene.add.image(x,y+h/2+37,'entrance-arrow').setDepth(y+h/2+40));
    root.add(this.scene.add.text(x-21,y+h/2-3,sign,{fontFamily:'"Press Start 2P"',fontSize:'7px',color:signColor,backgroundColor:'#111512',padding:{x:5,y:3}}).setDepth(y+h/2+24));

    const table=this.scene.physics.add.staticImage(x-w*.2,y+h*.22,'table').setDepth(WORLD_DEPTH_BASE+y+h*.32);this.obstacles.add(table);bodies.push(table);
    const furnitureKey=tableType==='medical'?'bed':tableType==='kitchen'?'fridge':rng()>.5?'sofa':'shelf';
    const furniture=this.scene.physics.add.staticImage(x-w*.32,y-h*.25,furnitureKey).setDepth(WORLD_DEPTH_BASE+y);this.obstacles.add(furniture);bodies.push(furniture);

    const lootId=`${chunk}:building:${index}`;
    const loot=this.scene.add.image(x+w*.24,y-h*.24,'loot').setDepth(y+6);
    const marker=this.scene.add.image(loot.x,loot.y-28,'loot-marker').setDepth(y+12).setVisible(!this.searched.has(lootId));
    loot.setData('marker',marker);
    if(this.searched.has(lootId))loot.setTint(0x4e554c);
    root.add([loot,marker]);
    if(!this.searched.has(lootId))this.scene.tweens.add({targets:marker,y:marker.y-4,duration:520,yoyo:true,repeat:-1,ease:'Stepped'});
    interactions.push({id:lootId,kind:'container',x:loot.x,y:loot.y,label:this.searched.has(lootId)?'Empty':'Search container',object:loot,lootTable:tableType});

    for(let i=0;i<3;i++)root.add(this.scene.add.rectangle(x-w*.35+i*19,y+h*.35,9+rng()*9,5+rng()*5,i===1?0x7e4833:0x2b302b).setAngle(Math.round(rng()*3)*30).setDepth(y+h*.42));
  }

  private buildMall(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],interactions:WorldInteraction[],chunk:string,x:number,y:number,rng:()=>number):void {
    const w=650,h=470;
    this.addFloor(root,x,y,w,h,'floor-tile',0x202322);
    this.addOuterWalls(root,bodies,x,y,w,h,124);
    root.add(this.scene.add.text(x-108,y+h/2-12,'NORTH PASSAGE',{fontFamily:'"Press Start 2P"',fontSize:'10px',color:'#b6b9b7',backgroundColor:'#161818',padding:{x:9,y:5}}));
    root.add(this.scene.add.image(x,y+h/2+24,'entrance-arrow'));

    for(let side=-1;side<=1;side+=2){
      for(let row=-1;row<=1;row++){
        const sx=x+side*205,sy=y+row*125;
        this.addWall(root,bodies,x+side*118,sy,10,86);
        this.addWall(root,bodies,sx,sy-48,174,10);
        const furnishing=this.addObstacle(bodies,sx+side*26,sy,rng()>.5?'shelf':'counter',side<0?0:180);
        furnishing.setScale(.9).refreshBody();
      }
    }
    for(let i=0;i<5;i++){
      const cart=this.addObstacle(bodies,x-92+i*46,y+52+(i%2)*34,'shopping-cart',i%2?8:-7);
      cart.setScale(.82).refreshBody();
    }
    this.placeLoot(root,interactions,`${chunk}:mall:pharmacy`,x-235,y-126,'medical','Search pharmacy kiosk');
    this.placeLoot(root,interactions,`${chunk}:mall:security`,x+232,y-126,'military','Search security post');
    this.placeLoot(root,interactions,`${chunk}:mall:food`,x-232,y+122,'kitchen','Search food court');
    this.placeLoot(root,interactions,`${chunk}:mall:storage`,x+236,y+122,'general','Search store room');
  }

  private buildSupermarket(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],interactions:WorldInteraction[],chunk:string,x:number,y:number,rng:()=>number):void {
    const w=570,h=410;
    this.addFloor(root,x,y,w,h,'floor-tile',0x1d201f);
    this.addOuterWalls(root,bodies,x,y,w,h,106);
    root.add(this.scene.add.text(x-80,y+h/2-12,'MARKET 24',{fontFamily:'"Press Start 2P"',fontSize:'10px',color:'#b0b3b1',backgroundColor:'#161818',padding:{x:9,y:5}}));
    for(let row=-2;row<=2;row++){
      for(let col=-2;col<=1;col++){
        const shelf=this.addObstacle(bodies,x+col*88+36,y+row*58-18,'shelf',90);
        shelf.setScale(.82).refreshBody();
      }
    }
    for(let i=0;i<3;i++)this.addObstacle(bodies,x-210+i*68,y+145,'counter');
    for(let i=0;i<3;i++){
      const cart=this.addObstacle(bodies,x+170+i*24,y+122+i*12,'shopping-cart',rng()*18-9);
      cart.setScale(.8).refreshBody();
    }
    this.placeLoot(root,interactions,`${chunk}:market:food`,x+215,y-135,'kitchen','Search refrigerators');
    this.placeLoot(root,interactions,`${chunk}:market:office`,x-222,y-135,'general','Search office');
    this.placeLoot(root,interactions,`${chunk}:market:register`,x-210,y+118,'general','Search registers');
  }

  private buildPark(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],x:number,y:number,rng:()=>number):void {
    root.add(this.scene.add.rectangle(x,y,710,630,0x263026,.55).setStrokeStyle(5,0x171b18,.9));
    root.add(this.scene.add.tileSprite(x,y,76,630,'floor-concrete'));
    root.add(this.scene.add.tileSprite(x,y,710,76,'floor-concrete'));
    root.add(this.scene.add.rectangle(x,y,250,250).setStrokeStyle(9,0x434846,.95));
    const fountain=this.addObstacle(bodies,x,y,'fountain');fountain.setScale(1.55).refreshBody();
    for(const [dx,dy,a] of [[-128,-88,0],[128,88,180],[-128,88,0],[128,-88,180]] as const)this.addObstacle(bodies,x+dx,y+dy,'bench',a);
    for(let i=0;i<12;i++){
      const angle=i/12*Math.PI*2,px=x+Math.cos(angle)*(250+rng()*40),py=y+Math.sin(angle)*(220+rng()*45);
      const hedge=this.addObstacle(bodies,px,py,'hedge',Phaser.Math.RadToDeg(angle)+90);hedge.setScale(.85+rng()*.25).refreshBody();
    }
    for(const [dx,dy] of [[-285,-230],[-210,230],[-295,105],[280,-205],[230,245],[295,72],[-205,-235],[205,-235]] as const){
      const tree=this.scene.physics.add.staticImage(x+dx+rng()*18-9,y+dy+rng()*18-9,'tree').setDepth(WORLD_DEPTH_BASE+y+dy);
      tree.body!.setSize(30,25).setOffset(18,49);this.obstacles.add(tree);bodies.push(tree);
    }
    for(const [dx,dy] of [[-210,-145],[210,-145],[-210,145],[210,145]] as const)this.addObstacle(bodies,x+dx,y+dy,'streetlamp');
    root.add(this.scene.add.text(x-82,y-292,'MEMORIAL PARK',{fontFamily:'"Press Start 2P"',fontSize:'9px',color:'#aeb1af',backgroundColor:'#171919',padding:{x:7,y:4}}));
  }

  private buildPlaza(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],x:number,y:number,rng:()=>number):void {
    root.add(this.scene.add.tileSprite(x,y,350,350,'floor-concrete').setAlpha(.92));
    root.add(this.scene.add.rectangle(x,y,356,356).setStrokeStyle(5,0x353a38,.9));
    const fountain=this.addObstacle(bodies,x,y,'fountain',rng()*12-6);fountain.setScale(1.2).refreshBody();
    for(const [dx,dy,a] of [[-118,-92,0],[118,92,180],[-118,92,0],[118,-92,180]] as const)this.addObstacle(bodies,x+dx,y+dy,'bench',a);
    for(let i=0;i<5;i++)this.addObstacle(bodies,x-140+i*70,y+148,'planter');
  }

  private buildCheckpoint(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],interactions:WorldInteraction[],chunk:string,x:number,y:number,roadV:boolean,roadH:boolean,rng:()=>number):void {
    const angle=roadH?0:90;
    for(let i=-3;i<=3;i++){
      if(i===0)continue;
      const dx=roadH?i*44:rng()*10-5,dy=roadH?rng()*10-5:i*44;
      this.addObstacle(bodies,x+dx,y+dy,'sandbag',angle);
    }
    this.addObstacle(bodies,x+(roadH?0:-70),y+(roadH?-70:0),'barrier',angle);
    this.addObstacle(bodies,x+(roadH?0:78),y+(roadH?76:0),'barrier',angle);
    const tentX=x+(roadV?145:-145),tentY=y+(roadH?150:-150);
    const tent=this.addObstacle(bodies,tentX,tentY,'tent',roadH?0:90);tent.setScale(1.15).refreshBody();
    this.placeLoot(root,interactions,`${chunk}:checkpoint`,tentX,tentY+52,'military','Search field crate');
  }

  private buildWarehouse(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],interactions:WorldInteraction[],chunk:string,x:number,y:number,rng:()=>number):void {
    const w=370,h=290;
    this.addFloor(root,x,y,w,h,'floor-concrete',0x181b1a);this.addOuterWalls(root,bodies,x,y,w,h,92);
    root.add(this.scene.add.text(x-58,y+h/2-12,'WAREHOUSE 12',{fontFamily:'"Press Start 2P"',fontSize:'9px',color:'#aeb1af',backgroundColor:'#161818',padding:{x:7,y:4}}));
    for(let i=0;i<4;i++){
      const shelf=this.addObstacle(bodies,x-115+i*76,y-45,'shelf',90);shelf.setScale(.9).refreshBody();
    }
    this.addObstacle(bodies,x+138,y+86,'dumpster',rng()*8-4);
    this.addObstacle(bodies,x-138,y+82,'sandbag');
    this.placeLoot(root,interactions,`${chunk}:warehouse:tools`,x+112,y-96,'garage','Search tool case');
    this.placeLoot(root,interactions,`${chunk}:warehouse:stock`,x-116,y+82,'general','Search cargo');
  }

  private addFloor(root:Phaser.GameObjects.Container,x:number,y:number,w:number,h:number,key:string,border:number):void {
    root.add(this.scene.add.rectangle(x+10,y+13,w+24,h+24,0x070808,.58));
    root.add(this.scene.add.tileSprite(x,y,w,h,key));
    root.add(this.scene.add.rectangle(x,y,w+5,h+5).setStrokeStyle(5,border,1));
  }

  private addOuterWalls(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],x:number,y:number,w:number,h:number,door:number):void {
    const wall=16;
    this.addWall(root,bodies,x,y-h/2,w,wall);this.addWall(root,bodies,x-w/2,y,wall,h);this.addWall(root,bodies,x+w/2,y,wall,h);
    this.addWall(root,bodies,x-w/4-door/4,y+h/2,w/2-door/2,wall);this.addWall(root,bodies,x+w/4+door/4,y+h/2,w/2-door/2,wall);
    root.add(this.scene.add.image(x,y+h/2+15,'door-mat'));
  }

  private addWall(root:Phaser.GameObjects.Container,bodies:Phaser.GameObjects.GameObject[],x:number,y:number,w:number,h:number):void {
    root.add(this.scene.add.tileSprite(x,y,w,h,'wall-brick'));
    const body=this.scene.physics.add.staticImage(x,y,'__DEFAULT').setDisplaySize(w,h).setVisible(false);body.refreshBody();
    this.obstacles.add(body);bodies.push(body);
  }

  private addObstacle(bodies:Phaser.GameObjects.GameObject[],x:number,y:number,key:string,angle=0):Phaser.Physics.Arcade.Image {
    const image=this.scene.physics.add.staticImage(x,y,key).setAngle(angle).setDepth(WORLD_DEPTH_BASE+y);
    image.refreshBody();this.obstacles.add(image);bodies.push(image);return image;
  }

  private placeLoot(root:Phaser.GameObjects.Container,interactions:WorldInteraction[],id:string,x:number,y:number,lootTable:WorldInteraction['lootTable'],label:string):void {
    const empty=this.searched.has(id),loot=this.scene.add.image(x,y,'loot');
    const marker=this.scene.add.image(x,y-28,'loot-marker').setVisible(!empty);loot.setData('marker',marker);
    if(empty)loot.setTint(0x4e554c);root.add([loot,marker]);
    if(!empty)this.scene.tweens.add({targets:marker,y:marker.y-4,duration:520,yoyo:true,repeat:-1,ease:'Stepped'});
    interactions.push({id,kind:'container',x,y,label:empty?'Empty':label,object:loot,lootTable});
  }

  private districtAt(cx:number,cy:number):District {
    if(cx===0&&cy===0)return 'residential';
    let value=(this.seed^Math.imul(cx,1597334677)^Math.imul(cy,3812015801))>>>0;
    value=Math.imul(value^(value>>>16),2246822507)>>>0;
    const roll=value%100;
    if(cx%3===0||cy%3===0){
      if(roll<18)return 'plaza';
      if(roll<35)return 'checkpoint';
      if(roll<58)return 'industrial';
      return 'residential';
    }
    if(roll<13)return 'mall';
    if(roll<27)return 'supermarket';
    if(roll<43)return 'park';
    if(roll<59)return 'industrial';
    return 'residential';
  }

  private rng(cx:number,cy:number):()=>number {let state=(this.seed^Math.imul(cx,374761393)^Math.imul(cy,668265263))>>>0;return()=>{state+=0x6D2B79F5;let t=state;t=Math.imul(t^t>>>15,t|1);t^=t+Math.imul(t^t>>>7,t|61);return((t^t>>>14)>>>0)/4294967296;};}
}
