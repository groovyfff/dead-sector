const fs = require('fs');
let game = fs.readFileSync('src/game/scenes/GameScene.ts', 'utf8');

game = game.replace(
  /ui\.toast\(\`Bite −\$\{Math\.ceil\(damage\)\} HP\`\,true\);if\(this\.vitals\.health<=0\)this\.die\(\);\n    if \(this\.missionState === \'travelling\' \|\| this\.missionState === \'defending\'\) \{\n       this\.timeRemaining = Math\.max\(0, this\.timeRemaining - delta \/ 1000\);\n       if \(this\.missionState === \'travelling\'\) \{\n          const dist = Phaser\.Math\.Distance\.Between\(this\.player\.x, this\.player\.y, this\.extractionTarget!\.x, this\.extractionTarget!\.y\);\n          if \(dist < 120\) \{\n             this\.missionState = \'defending\';\n             this\.timeRemaining = 45;\n             ui\.toast\(\'Secure the extraction zone!\'\);\n          \} else if \(this\.timeRemaining <= 0\) \{\n             ui\.toast\(\'You missed the extraction window\.\', true\);\n             this\.die\(\);\n          \}\n       \} else if \(this\.missionState === \'defending\'\) \{\n          if \(Math\.random\(\) < 0\.045 \* \(delta \/ 16\)\) \{\n             const angle = Math\.random\(\) \* Math\.PI \* 2;\n             this\.spawnZombie\(this\.extractionTarget!\.x \+ Math\.cos\(angle\) \* 400, this\.extractionTarget!\.y \+ Math\.sin\(angle\) \* 400, Math\.random\(\) > 0\.8 \? \'mutant\' \: \'fast\', this\.currentChunk\);\n          \}\n          if \(this\.timeRemaining <= 0\) \{\n             this\.missionState = \'helicopterLanding\';\n             this\.spawnHelicopter\(false\);\n          \}\n       \}\n    \}\n  \}/g,
  `ui.toast(\`Bite −\${Math.ceil(damage)} HP\`,true);if(this.vitals.health<=0)this.die();\n  }`
);

game = game.replace(
  /if\(this\.vitals\.health<=0\)this\.die\(\);\}/g,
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
             this.spawnZombie(this.extractionTarget!.x + Math.cos(angle) * 400, this.extractionTarget!.y + Math.sin(angle) * 400, Math.random() > 0.8 ? 'mutant' : 'fast', '');
          }
          if (this.timeRemaining <= 0) {
             this.missionState = 'helicopterLanding';
             this.spawnHelicopter(false);
          }
       }
    }
  }`
);

game = game.replace(
  /const goodEnding = this\.maraRecruited && this\.companion && Phaser\.Math\.Distance\.Between\(this\.companion\.x, this\.companion\.y, this\.extractionTarget!\.x, this\.extractionTarget!\.y\) < 300 && this\.evidenceFound;\n    this\.time\.delayedCall\(1500, \(\) => this\.playEndingCutscene\(goodEnding\)\);/g,
  `const goodEnding = Boolean(this.maraRecruited && this.companion && Phaser.Math.Distance.Between(this.companion.x, this.companion.y, this.extractionTarget!.x, this.extractionTarget!.y) < 300 && this.evidenceFound);
    this.time.delayedCall(1500, () => this.playEndingCutscene(goodEnding));`
);

fs.writeFileSync('src/game/scenes/GameScene.ts', game);
console.log('Fixed GameScene');
