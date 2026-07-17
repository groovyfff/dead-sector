const fs = require('fs');

let save = fs.readFileSync('src/game/systems/SaveService.ts', 'utf8');

if (!save.includes('builtObjects?:')) {
  save = save.replace(
    /world: \{ time:number; day:number; searched:string\[]; relayParts:number \};/,
    `world: { time:number; day:number; searched:string[]; relayParts:number; builtObjects?:{id:string,kind:string,x:number,y:number}[] };`
  );
  fs.writeFileSync('src/game/systems/SaveService.ts', save);
  console.log('SaveService updated');
} else {
  console.log('SaveService already updated');
}
