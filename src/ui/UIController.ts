import { ITEMS, type InventoryItem, type Rarity } from '../game/data/items';
import { emit } from '../game/events';
import type { InventorySystem } from '../game/systems/InventorySystem';
import { SaveService } from '../game/systems/SaveService';

interface HudState {
  health:number; hunger:number; thirst:number; bleeding:number; infection:number;
  ammoMag:number; ammoReserve:number; time:number; day:number; weather:string;
  relayParts:number; weaponName:string; objectiveTitle?:string; objectiveCopy?:string; objectiveFill?:number; effects:string[]; location:string;
  flashlightCharge:number; flashlightOn:boolean;
}

export interface LootViewItem { uid:string; defId:string; amount:number; }

const $ = <T extends HTMLElement>(id:string):T => {
  const element=document.getElementById(id); if(!element) throw new Error(`Missing #${id}`); return element as T;
};

export class UIController {
  private selectedUid:string|null=null;
  private inventory?:InventorySystem;
  private drag?:{uid:string;startX:number;startY:number;element:HTMLElement};
  private interactionVisible=false;

  constructor() {
    $('ending-menu-button')?.addEventListener('click', () => emit('run:quit'));
    $('ending-new-button')?.addEventListener('click', () => emit('run:start', {continue:false}));
    $('pause-button').addEventListener('click',()=>emit('pause:toggle'));
    $('resume-button').addEventListener('click',()=>emit('pause:toggle'));
    $('save-quit-button').addEventListener('click',()=>emit('run:quit'));
    $('retry-button').addEventListener('click',()=>emit('run:start',{continue:false}));
    $('inventory-close').addEventListener('click',()=>emit('inventory:toggle'));
    $('loot-close').addEventListener('click',()=>emit('loot:close'));
    $('loot-take-all').addEventListener('click',()=>emit('loot:take-all'));
    $('item-use').addEventListener('click',()=>this.selectedUid&&emit('inventory:use',{uid:this.selectedUid}));
    $('item-rotate').addEventListener('click',()=>this.selectedUid&&emit('inventory:rotate',{uid:this.selectedUid}));
    $('item-drop').addEventListener('click',()=>this.selectedUid&&emit('inventory:drop',{uid:this.selectedUid}));
    $('craft-bandage').addEventListener('click',()=>emit('craft:bandage'));
    $('craft-molotov').addEventListener('click',()=>emit('craft:molotov'));
    $('craft-stash').addEventListener('click',()=>emit('craft:stash'));
    $('craft-campfire').addEventListener('click',()=>emit('craft:campfire'));
    window.addEventListener('pointermove',event=>this.dragMove(event));
    window.addEventListener('pointerup',event=>this.dragEnd(event));
    this.refreshContinue();
  }

  bindInventory(inventory:InventorySystem):void {
    this.inventory=inventory;
    inventory.addEventListener('change',()=>this.renderInventory());
    this.renderInventory();
  }

  showGame():void {
    document.querySelectorAll<HTMLElement>('.screen').forEach(node=>{node.classList.remove('screen--active');node.setAttribute('aria-hidden','true');});
    $('hud').classList.add('hud--active');
    $('hud').setAttribute('aria-hidden','false');
  }

  showEnding(title: string, desc: string, kills: number, days: number): void {
    $('ending-title').textContent = title;
    $('ending-desc').textContent = desc;
    $('ending-stats').textContent = `SURVIVED: ${days} DAYS · ELIMINATED: ${kills}`;
    document.querySelectorAll<HTMLElement>('.screen').forEach(node=>{node.classList.remove('screen--active');node.setAttribute('aria-hidden','true');});
    const screen=$('ending-screen');
    screen.classList.add('screen--active');
    screen.setAttribute('aria-hidden','false');
    $<HTMLButtonElement>('ending-menu-button').focus();
  }

  showMenu():void {
    $('hud').classList.remove('hud--active');$('hud').setAttribute('aria-hidden','true');$('inventory').classList.remove('active');$('inventory').setAttribute('aria-hidden','true');this.hideLoot();
    this.swapScreen('start-screen'); this.refreshContinue();
  }

  showPause(show:boolean):void { const screen=$('pause-screen');screen.classList.toggle('screen--active',show);screen.setAttribute('aria-hidden',String(!show));if(show)$<HTMLButtonElement>('resume-button').focus(); }

  showInventory(show:boolean):void { const panel=$('inventory');panel.classList.toggle('active',show);panel.setAttribute('aria-hidden',String(!show));if(show){this.renderInventory();$<HTMLButtonElement>('inventory-close').focus();} }
  showLoot(items:readonly LootViewItem[],title:string):void {const panel=$('loot-panel');$('loot-title').textContent=title.toUpperCase();panel.classList.add('active');panel.setAttribute('aria-hidden','false');this.renderLoot(items);$<HTMLButtonElement>('loot-close').focus();}
  updateLoot(items:readonly LootViewItem[]):void {this.renderLoot(items);}
  hideLoot():void {const panel=$('loot-panel');panel.classList.remove('active');panel.setAttribute('aria-hidden','true');}
  showGameOver(kills:number,minutes:number):void { $('death-stats').textContent=`Eliminated: ${kills} · Raid time: ${minutes} min.`;const screen=$('game-over-screen');screen.classList.add('screen--active');screen.setAttribute('aria-hidden','false');$<HTMLButtonElement>('retry-button').focus(); }
  setRain(active:boolean):void { $('weather-layer').classList.toggle('raining',active); }

  updateHud(state:HudState):void {
    this.bar('health',state.health);this.bar('hunger',state.hunger);this.bar('thirst',state.thirst);
    $('health-value').textContent=Math.ceil(state.health).toString(); $('hunger-value').textContent=Math.ceil(state.hunger).toString(); $('thirst-value').textContent=Math.ceil(state.thirst).toString();
    const bleeding=state.bleeding>0,infection=state.infection>=35,condition=$('condition-status');
    $('bleed-status').textContent=bleeding?'BLEEDING':'';$('bleed-status').classList.toggle('danger',bleeding);
    $('infection-status').textContent=infection?`INFECTED ${Math.floor(state.infection)}%`:'';$('infection-status').classList.toggle('danger',infection);
    condition.classList.toggle('active',bleeding||infection);condition.setAttribute('aria-hidden',String(!bleeding&&!infection));
    $('ammo-mag').textContent=String(state.ammoMag);$('ammo-reserve').textContent=String(state.ammoReserve);$('weapon-name').textContent=state.weaponName;
    const flashlightCharge=Math.ceil(state.flashlightCharge),flashlightMeter=$('flashlight-meter');this.bar('flashlight',state.flashlightCharge);$('flashlight-value').textContent=String(flashlightCharge);flashlightMeter.classList.toggle('off',!state.flashlightOn);flashlightMeter.classList.toggle('empty',flashlightCharge<=0);flashlightMeter.setAttribute('aria-label',`Flashlight ${state.flashlightOn?'on':'off'}, charge ${flashlightCharge} percent`);
    const hour=Math.floor(state.time)%24; const minute=Math.floor((state.time%1)*60); $('clock').textContent=`${String(hour).padStart(2,'0')}:${String(minute).padStart(2,'0')}`;$('day').textContent=`DAY ${state.day}`;$('weather-name').textContent=state.weather;
    $('objective-fill').style.width=`${Math.min(100,state.relayParts/6*100)}%`;$('objective-copy').textContent=`PARTS ${state.relayParts}/6`; $('location').textContent=state.location;
    $('effects').replaceChildren(...state.effects.map(effect=>{const span=document.createElement('span');span.className='effect-chip';span.textContent=effect;return span;}));
  }

  setReload(progress:number|null):void { const bar=$('reload-progress');bar.classList.toggle('active',progress!==null);(bar.querySelector('i') as HTMLElement).style.width=`${(progress??0)*100}%`; }
  setInteraction(copy:string|null):void { if(this.interactionVisible===(copy!==null)&&(!copy||$('interaction-copy').textContent===copy))return;this.interactionVisible=copy!==null;const prompt=$('interaction');prompt.classList.toggle('active',this.interactionVisible);prompt.setAttribute('aria-hidden',String(!this.interactionVisible));if(copy)$('interaction-copy').textContent=copy; }

  toast(message:string,danger=false):void {
    const toast=document.createElement('div');toast.className=`toast${danger?' danger':''}`;toast.textContent=message;$('toast-region').append(toast);setTimeout(()=>toast.remove(),2800);
  }

  drawMinimap(player:{x:number;y:number;angle:number}, dots:Array<{x:number;y:number;kind:'zombie'|'loot'|'structure'|'relay'|'npc'|'vehicle'}>):void {
    const canvas=$('minimap').querySelector('canvas')!;const ctx=canvas.getContext('2d')!;const cx=canvas.width/2,cy=canvas.height/2,scale=.045;
    ctx.clearRect(0,0,canvas.width,canvas.height);ctx.fillStyle='#0b0d0d';ctx.fillRect(0,0,canvas.width,canvas.height);ctx.strokeStyle='rgba(175,180,180,.12)';ctx.lineWidth=1;for(let i=10;i<156;i+=18){ctx.beginPath();ctx.moveTo(i,0);ctx.lineTo(i,156);ctx.stroke();ctx.beginPath();ctx.moveTo(0,i);ctx.lineTo(156,i);ctx.stroke();}
    ctx.strokeStyle='#414545';ctx.lineWidth=7;const roadInterval=2880,roadOffset=480;const nearestRoadX=Math.round((player.x-roadOffset)/roadInterval)*roadInterval+roadOffset,nearestRoadY=Math.round((player.y-roadOffset)/roadInterval)*roadInterval+roadOffset;for(let offset=-roadInterval;offset<=roadInterval;offset+=roadInterval){const rx=cx+(nearestRoadX+offset-player.x)*scale,ry=cy+(nearestRoadY+offset-player.y)*scale;ctx.beginPath();ctx.moveTo(rx,0);ctx.lineTo(rx,156);ctx.stroke();ctx.beginPath();ctx.moveTo(0,ry);ctx.lineTo(156,ry);ctx.stroke();}
    const colors={zombie:'#f0645c',loot:'#78b887',structure:'#687477',relay:'#e3a13d',npc:'#67a8ad',vehicle:'#c5cbc7'};
    for(const dot of dots){const x=cx+(dot.x-player.x)*scale,y=cy+(dot.y-player.y)*scale;if(x<4||x>152||y<4||y>152)continue;ctx.fillStyle=colors[dot.kind];ctx.strokeStyle=colors[dot.kind];ctx.lineWidth=1;
      if(dot.kind==='zombie'){ctx.beginPath();ctx.arc(x,y,2.1,0,Math.PI*2);ctx.fill();}
      else if(dot.kind==='loot'){ctx.save();ctx.translate(x,y);ctx.rotate(Math.PI/4);ctx.fillRect(-2,-2,4,4);ctx.restore();}
      else if(dot.kind==='relay'){ctx.strokeRect(x-3,y-3,6,6);ctx.fillRect(x-1,y-1,2,2);}
      else if(dot.kind==='npc'){ctx.beginPath();ctx.arc(x,y,2.5,0,Math.PI*2);ctx.stroke();}
      else if(dot.kind==='vehicle')ctx.fillRect(x-3,y-1.5,6,3);
      else ctx.fillRect(x-1.5,y-1.5,3,3);
    }
    ctx.save();ctx.translate(cx,cy);ctx.rotate(player.angle);ctx.fillStyle='#ffc465';ctx.beginPath();ctx.moveTo(7,0);ctx.lineTo(-5,-4);ctx.lineTo(-3,0);ctx.lineTo(-5,4);ctx.closePath();ctx.fill();ctx.restore();
  }

  private renderInventory():void {
    if(!this.inventory)return;const grid=$('inventory-grid');grid.replaceChildren();const cell=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell'))||48;
    for(const item of this.inventory.items){const def=ITEMS[item.defId],size=this.inventory.size(item),button=document.createElement('button');button.type='button';button.className=`inventory-item${item.uid===this.selectedUid?' selected':''}`;button.dataset.uid=item.uid;button.dataset.rarity=def.rarity;button.dataset.category=def.category;button.setAttribute('aria-label',`${def.name}, quantity ${item.quantity}`);Object.assign(button.style,{left:`${item.x*cell+3}px`,top:`${item.y*cell+3}px`,width:`${size.width*cell-5}px`,height:`${size.height*cell-5}px`});button.innerHTML=`<b>${def.shortName}</b>${item.quantity>1?`<em>${item.quantity}</em>`:''}`;button.addEventListener('click',()=>this.select(item.uid));button.addEventListener('contextmenu',event=>{event.preventDefault();emit('inventory:use',{uid:item.uid});});button.addEventListener('pointerdown',event=>{if(event.button!==0)return;this.drag={uid:item.uid,startX:event.clientX,startY:event.clientY,element:button};button.setPointerCapture?.(event.pointerId);});grid.append(button);}
    $('carry-weight').textContent=`${this.inventory.weight().toFixed(1)} / 24 kg`;if(this.selectedUid&&!this.inventory.get(this.selectedUid)){this.selectedUid=null;this.updateDetails();}
  }

  private renderLoot(items:readonly LootViewItem[]):void {
    const list=$('loot-list'),takeAll=$<HTMLButtonElement>('loot-take-all');list.replaceChildren();takeAll.disabled=items.length===0;
    if(items.length===0){const empty=document.createElement('p');empty.className='loot-empty';empty.textContent='CONTAINER EMPTY';list.append(empty);return;}
    for(const item of items){const def=ITEMS[item.defId],row=document.createElement('article'),glyph=document.createElement('span'),copy=document.createElement('div'),name=document.createElement('strong'),meta=document.createElement('small'),weight=document.createElement('span'),button=document.createElement('button');row.className='loot-row';row.dataset.category=def.category;row.dataset.rarity=def.rarity;row.setAttribute('role','listitem');glyph.className='loot-glyph';glyph.textContent=def.shortName.slice(0,2);copy.className='loot-copy';name.textContent=def.name;meta.textContent=`${def.rarity.toUpperCase()} // ${item.amount}×`;weight.textContent=`${(def.weight*item.amount).toFixed(2)} KG`;copy.append(name,meta,weight);button.type='button';button.className='button button--small';button.textContent='Take';button.setAttribute('aria-label',`Take ${def.name}`);button.addEventListener('click',()=>emit('loot:take',{uid:item.uid}));row.append(glyph,copy,button);list.append(row);}
  }

  private select(uid:string):void { this.selectedUid=uid;this.renderInventory();this.updateDetails(); }
  private updateDetails():void {const item=this.selectedUid&&this.inventory?.get(this.selectedUid);if(!item){$('detail-rarity').textContent='COMMON';$('detail-name').textContent='Select an item';$('detail-description').textContent='Description and stats will appear here.';$('detail-stats').replaceChildren();return;}const def=ITEMS[item.defId];$('detail-rarity').textContent=def.rarity.toUpperCase();$('detail-rarity').style.color=this.rarityColor(def.rarity);$('detail-name').textContent=def.name;$('detail-description').textContent=def.description;const entries={...def.stats,'Weight':`${(def.weight*item.quantity).toFixed(2)} kg`,'Condition':`${item.condition}%`};$('detail-stats').replaceChildren(...Object.entries(entries).map(([key,value])=>{const row=document.createElement('span');row.innerHTML=`<b>${key}</b><em>${value}</em>`;return row;}));$('item-use').toggleAttribute('disabled',!def.usable);}
  private dragMove(event:PointerEvent):void {if(!this.drag)return;this.drag.element.style.zIndex='9';this.drag.element.style.transform=`translate(${event.clientX-this.drag.startX}px,${event.clientY-this.drag.startY}px)`;}
  private dragEnd(event:PointerEvent):void {if(!this.drag||!this.inventory)return;const grid=$('inventory-grid').getBoundingClientRect();const cell=parseFloat(getComputedStyle(document.documentElement).getPropertyValue('--cell'))||48;const x=Math.floor((event.clientX-grid.left)/cell),y=Math.floor((event.clientY-grid.top)/cell);emit('inventory:move',{uid:this.drag.uid,x,y});this.drag.element.style.transform='';this.drag=undefined;}
  private bar(id:string,value:number):void { $(`${id}-bar`).style.width=`${Math.max(0,Math.min(100,value))}%`; }
  private rarityColor(rarity:Rarity):string { return ({common:'#a1aaa6',uncommon:'#78b887',rare:'#67a8d8',epic:'#aa82cf',legendary:'#ffc465'})[rarity]; }
  private swapScreen(id:string):void { document.querySelectorAll<HTMLElement>('.screen').forEach(node=>{node.classList.remove('screen--active');node.setAttribute('aria-hidden','true');});const screen=$(id);screen.classList.add('screen--active');screen.setAttribute('aria-hidden','false'); }
  private refreshContinue():void { const button=$<HTMLButtonElement>('continue-button');button.disabled=!SaveService.exists();button.style.display=button.disabled?'none':''; }
}

export const ui = new UIController();
