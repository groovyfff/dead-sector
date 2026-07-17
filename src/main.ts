import './styles.css';
import { emit } from './game/events';
import { platformBridge } from './game/platform/CrazyGamesBridge';
import { SaveService } from './game/systems/SaveService';

void platformBridge.initialize();
let game:import('phaser').Game|undefined;
let loading=false;

const swapScreen=(id:string):void=>{document.querySelectorAll<HTMLElement>('.screen').forEach(node=>{node.classList.remove('screen--active');node.setAttribute('aria-hidden','true');});const screen=document.getElementById(id)!;screen.classList.add('screen--active');screen.setAttribute('aria-hidden','false');};
const continueButton=document.getElementById('continue-button') as HTMLButtonElement;
const newGameButton=document.getElementById('new-game-button') as HTMLButtonElement;
continueButton.style.display=SaveService.exists()?'':'none';
document.getElementById('controls-button')!.addEventListener('click',()=>swapScreen('controls-screen'));
document.getElementById('controls-back')!.addEventListener('click',()=>swapScreen('start-screen'));

async function startRun(start:{continue:boolean}):Promise<void>{
  if(game){emit('run:start',start);return;}
  if(loading)return;
  loading=true;continueButton.disabled=true;newGameButton.disabled=true;
  try{
    const [{default:Phaser},{gameConfig},{BootScene},{GameScene}]=await Promise.all([import('phaser'),import('./game/config'),import('./game/scenes/BootScene'),import('./game/scenes/GameScene')]);
    const instance=new Phaser.Game(gameConfig);game=instance;
    const boot=()=>{loading=false;continueButton.disabled=false;newGameButton.disabled=false;instance.scene.add('boot',BootScene,false);instance.scene.add('game',GameScene,false);instance.scene.start('boot',{start});};
    if(instance.isBooted)boot();else instance.events.once(Phaser.Core.Events.READY,boot);
  }catch(error){console.error('Game engine failed to load.',error);loading=false;continueButton.disabled=false;newGameButton.disabled=false;}
}

continueButton.addEventListener('click',()=>void startRun({continue:true}));
newGameButton.addEventListener('click',()=>void startRun({continue:false}));

document.addEventListener('visibilitychange',()=>{
  if(document.hidden&&game)game.sound.mute=true;
});

window.addEventListener('beforeunload',()=>game?.destroy(true));
