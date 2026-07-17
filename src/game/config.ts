import Phaser from 'phaser';

export const gameConfig:Phaser.Types.Core.GameConfig={
  type:Phaser.AUTO,
  parent:'game-canvas',
  backgroundColor:'#121414',
  pixelArt:true,
  antialias:false,
  roundPixels:true,
  scale:{mode:Phaser.Scale.RESIZE,width:'100%',height:'100%',autoCenter:Phaser.Scale.CENTER_BOTH},
  physics:{default:'arcade',arcade:{gravity:{x:0,y:0},debug:false,fps:60}},
  render:{powerPreference:'high-performance',antialias:false,pixelArt:true,roundPixels:true},
  scene:[],
  fps:{target:60,min:30,smoothStep:true},
};
