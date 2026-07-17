const fs = require('fs');

// 1. Update items.ts
let items = fs.readFileSync('src/game/data/items.ts', 'utf8');
if (!items.includes('purgeDossier')) {
  items = items.replace(
    /vest: \{([^\}]+)\},/,
    `vest: {$1},\n  purgeDossier: { id:'purgeDossier', name:'PURGE ORDER 07', shortName:'DOSSIER', description:'Orders to recover research data and eliminate every remaining witness inside Sector 07.', category:'key', rarity:'epic', width:1, height:1, weight:.1, maxStack:1, color:0xb73a33 },`
  );
  fs.writeFileSync('src/game/data/items.ts', items);
}

// 2. Update SaveService.ts
let save = fs.readFileSync('src/game/systems/SaveService.ts', 'utf8');
if (!save.includes('evidenceFound')) {
  save = save.replace(
    /equipment\?: \{ flashlightCharge:number \};/,
    `equipment?: { flashlightCharge:number };
  evidenceFound?: boolean;
  maraRecruited?: boolean;
  missionState?: string;
  timeRemaining?: number;
  extractionTarget?: { x:number; y:number };
  relayActivated?: boolean;`
  );
  fs.writeFileSync('src/game/systems/SaveService.ts', save);
}

// 3. Update AudioSystem.ts
let audio = fs.readFileSync('src/game/systems/AudioSystem.ts', 'utf8');
if (!audio.includes('startHeli')) {
  audio = audio.replace(
    /private play\(name:SampleName/,
    `private heliNode?: { osc: AudioBufferSourceNode, lfo: OscillatorType|any, gain: GainNode, stop: () => void };

  startHeli(): void {
    if(!this.context)return;
    if(this.heliNode) return;
    const now = this.context.currentTime;
    const noise = this.context.createBuffer(1, this.context.sampleRate * 2, this.context.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const source = this.context.createBufferSource();
    source.buffer = noise;
    source.loop = true;

    const filter = this.context.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 180;

    const lfo = this.context.createOscillator();
    lfo.frequency.value = 14;
    const lfoGain = this.context.createGain();
    lfoGain.gain.value = 120;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);

    const gain = this.context.createGain();
    gain.gain.value = 0.4;
    gain.connect(this.master!);
    source.connect(filter);
    filter.connect(gain);

    source.start(now); lfo.start(now);
    this.heliNode = { osc: source, lfo, gain, stop: () => { source.stop(); lfo.stop(); this.heliNode = undefined; } };
  }
  
  stopHeli(): void {
    this.heliNode?.stop();
  }

  private play(name:SampleName`
  );
  fs.writeFileSync('src/game/systems/AudioSystem.ts', audio);
}

// 4. Update index.html
let html = fs.readFileSync('index.html', 'utf8');
if (!html.includes('ending-screen')) {
  html = html.replace(
    /<\/main>/,
    `      <section id="ending-screen" class="screen" aria-label="Ending" aria-hidden="true">
        <div class="dialog-card dialog-card--small" style="text-align:center;">
          <p class="eyebrow">TRANSMISSION ENDED</p>
          <h2 id="ending-title">THE SIGNAL ESCAPED</h2>
          <p id="ending-desc" class="dialog-note" style="margin-bottom: 20px;">Sector 07 will not be forgotten.</p>
          <p id="ending-stats" class="dialog-note" style="margin-bottom: 20px; color: var(--acid-bright);"></p>
          <button id="ending-menu-button" class="button" type="button">Main Menu</button>
          <button id="ending-new-button" class="button button--primary" type="button" style="margin-top: 10px;">New Run</button>
        </div>
      </section>
    </main>`
  );
  fs.writeFileSync('index.html', html);
}

// 5. Update UIController.ts
let ui = fs.readFileSync('src/ui/UIController.ts', 'utf8');
if (!ui.includes('objectiveTitle?:')) {
  ui = ui.replace(
    /relayParts:number; weaponName:string;/,
    `relayParts:number; weaponName:string; objectiveTitle?:string; objectiveCopy?:string; objectiveFill?:number;`
  );
  ui = ui.replace(
    /constructor\(\) \{/,
    `constructor() {
    $('ending-menu-button')?.addEventListener('click', () => emit('run:quit'));
    $('ending-new-button')?.addEventListener('click', () => emit('run:start', {continue:false}));`
  );
  ui = ui.replace(
    /showMenu\(\):void \{/,
    `showEnding(title: string, desc: string, kills: number, days: number): void {
    $('ending-title').textContent = title;
    $('ending-desc').textContent = desc;
    $('ending-stats').textContent = \`SURVIVED: \${days} DAYS · ELIMINATED: \${kills}\`;
    document.querySelectorAll<HTMLElement>('.screen').forEach(node=>{node.classList.remove('screen--active');node.setAttribute('aria-hidden','true');});
    const screen=$('ending-screen');
    screen.classList.add('screen--active');
    screen.setAttribute('aria-hidden','false');
    $<HTMLButtonElement>('ending-menu-button').focus();
  }

  showMenu():void {`
  );
  ui = ui.replace(
    /\$\('objective-fill'\).style.width=\`\$\{Math.min\(100,state.relayParts\/6\*100\)\\}%\`;\$\('objective-copy'\).textContent=\`PARTS \$\{state.relayParts\}\/6\`;/,
    `const fill = state.objectiveFill ?? Math.min(100,state.relayParts/6*100);
    const copy = state.objectiveCopy ?? \`PARTS \${state.relayParts}/6\`;
    const title = state.objectiveTitle ?? 'Power the relay';
    $('objective-fill').style.width=\`\${fill}%\`;
    $('objective-copy').textContent=copy;
    $('objective-title').textContent=title;`
  );
  fs.writeFileSync('src/ui/UIController.ts', ui);
}

// 6. Update BootScene.ts
let boot = fs.readFileSync('src/game/scenes/BootScene.ts', 'utf8');
if (!boot.includes('heli-body')) {
  boot = boot.replace(
    /texture\('wreck'/,
    `texture('heli-body', 160, 60, g => {
      g.fillStyle(outline).fillRect(10, 20, 140, 20).fillRect(130, 10, 20, 40);
      g.fillStyle(0x2d3630).fillRect(12, 22, 120, 16).fillRect(132, 12, 16, 36);
      g.fillStyle(0x121714).fillRect(20, 24, 24, 12);
      g.fillStyle(0x181c19).fillRect(70, 22, 30, 16);
      g.fillStyle(0x8c2828).fillRect(146, 28, 4, 4);
    });
    texture('heli-blade', 200, 8, g => {
      g.fillStyle(0x161a18).fillRect(0, 0, 200, 8);
      g.fillStyle(0x2d3630).fillRect(96, 0, 8, 8);
    });
    texture('wreck'`
  );
  fs.writeFileSync('src/game/scenes/BootScene.ts', boot);
}

console.log('Static files updated.');
