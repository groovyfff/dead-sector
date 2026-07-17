type SampleName='shot1'|'shot2'|'shot3'|'bite'|'bodyHit'|'steps'|'zombie1'|'zombie2'|'zombie3'|'zombie4'|'zombie5'|'zombie6'|'zombie7';

const SAMPLE_URLS:Record<SampleName,string>={
  shot1:'/audio/pistol-1.ogg',shot2:'/audio/pistol-2.ogg',shot3:'/audio/pistol-3.ogg',
  bite:'/audio/bite.ogg',bodyHit:'/audio/body-hit.ogg',steps:'/audio/footsteps.ogg',
  zombie1:'/audio/zombie-voice-1.ogg',zombie2:'/audio/zombie-voice-2.ogg',zombie3:'/audio/zombie-voice-3.ogg',
  zombie4:'/audio/fastzombie1.ogg',zombie5:'/audio/zombienoise1.ogg',zombie6:'/audio/zombienoise2.ogg',zombie7:'/audio/zombienoise3.ogg'
};

export class AudioSystem {
  private context?:AudioContext;
  private master?:GainNode;
  private ambience?:GainNode;
  private buffers=new Map<SampleName,AudioBuffer>();
  private loadPromise?:Promise<void>;
  private ambientSource?:AudioBufferSourceNode;
  private muted=false;
  private stepToggle=false;

  unlock():void {
    if(!this.context){
      this.context=new AudioContext();
      this.master=this.context.createGain();this.master.gain.value=.56;this.master.connect(this.context.destination);
      this.ambience=this.context.createGain();this.ambience.gain.value=.24;this.ambience.connect(this.master);
      this.loadPromise=this.loadSamples();
    }
    void this.context.resume();
  }

  setMuted(muted:boolean):void {this.muted=muted;if(this.master&&this.context)this.master.gain.setTargetAtTime(muted?0:.56,this.context.currentTime,.04);}

  shot(kind:'pistol'|'shotgun'='pistol'):void {
    const sample=(['shot1','shot2','shot3'] as const)[Math.floor(Math.random()*3)];
    this.play(sample,kind==='shotgun'?1:.82,kind==='shotgun'?.88:PhaserMath(.96,1.035),0);
  }

  hit():void {this.play('bodyHit',.32,PhaserMath(.9,1.08),0);}
  pickup():void {this.tone(720,.045,.055,'sine');setTimeout(()=>this.tone(960,.055,.035,'sine'),48);}
  scan():void {this.tone(170,.55,.1,'sine',740);}

  bite(weight=1):void {
    this.play('bite',Math.min(.9,.66*weight),PhaserMath(.72,.88),PhaserMath(-.12,.12));
    this.play('bodyHit',Math.min(.85,.58*weight),PhaserMath(.72,.92),PhaserMath(-.08,.08),.025);
    this.play('zombie4',Math.min(.72,.4*weight),PhaserMath(.88,1.04),PhaserMath(-.2,.2),.015);
  }

  zombie(proximity=1,pan=0):void {
    const samples=(['zombie1','zombie2','zombie3','zombie4','zombie5','zombie6','zombie7'] as const);
    this.play(samples[Math.floor(Math.random()*samples.length)],.16+Math.min(1,proximity)*.54,PhaserMath(.84,1.03),pan);
  }

  step():void {this.stepToggle=!this.stepToggle;this.play('steps',.13,this.stepToggle?PhaserMath(.91,.97):PhaserMath(1.01,1.08),PhaserMath(-.1,.1),0,this.stepToggle?.05:.3);}

  private async loadSamples():Promise<void> {
    if(!this.context)return;
    await Promise.all(Object.entries(SAMPLE_URLS).map(async([name,url])=>{
      try {const response=await fetch(url);if(!response.ok)throw new Error(`${response.status}`);const data=await response.arrayBuffer();const buffer=await this.context!.decodeAudioData(data);this.buffers.set(name as SampleName,buffer);}
      catch(error){console.warn(`Audio sample failed: ${name}`,error);}
    }));
    this.startAmbience();
  }

  private startAmbience():void {
    if(!this.context||!this.ambience||this.ambientSource)return;
    const rate=this.context.sampleRate,length=rate*8,buffer=this.context.createBuffer(1,length,rate),data=buffer.getChannelData(0);let brown=0;
    for(let i=0;i<length;i++){const white=Math.random()*2-1;brown=(brown+white*.018)/1.018;data[i]=brown*.42+Math.sin(i/rate*Math.PI*2*41)*.018;}
    const source=this.context.createBufferSource(),filter=this.context.createBiquadFilter(),drone=this.context.createOscillator(),droneGain=this.context.createGain(),lfo=this.context.createOscillator(),lfoGain=this.context.createGain();
    source.buffer=buffer;source.loop=true;filter.type='lowpass';filter.frequency.value=430;filter.Q.value=.7;drone.type='sine';drone.frequency.value=52;droneGain.gain.value=.035;lfo.type='sine';lfo.frequency.value=.07;lfoGain.gain.value=115;
    source.connect(filter);filter.connect(this.ambience);drone.connect(droneGain);droneGain.connect(this.ambience);lfo.connect(lfoGain);lfoGain.connect(filter.frequency);source.start();drone.start();lfo.start();this.ambientSource=source;
  }

  private heliNode?: { osc: AudioBufferSourceNode, lfo: OscillatorType|any, gain: GainNode, stop: () => void };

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

  private play(name:SampleName,volume:number,rate=1,pan=0,delay=0,offset=0):void {
    if(!this.context||this.muted)return;const buffer=this.buffers.get(name);if(!buffer){void this.loadPromise;return;}const now=this.context.currentTime+delay,source=this.context.createBufferSource(),gain=this.context.createGain(),panner=this.context.createStereoPanner();source.buffer=buffer;source.playbackRate.value=rate;gain.gain.setValueAtTime(Math.max(.001,volume),now);gain.gain.exponentialRampToValueAtTime(.001,now+Math.max(.08,(buffer.duration-offset)/rate));panner.pan.value=Math.max(-1,Math.min(1,pan));source.connect(gain);gain.connect(panner);panner.connect(this.master!);source.start(now,Math.min(offset,Math.max(0,buffer.duration-.02)));
  }

  private tone(from:number,duration:number,volume:number,type:OscillatorType,to=from):void {
    if(!this.context||this.muted)return;const now=this.context.currentTime,osc=this.context.createOscillator(),gain=this.context.createGain();osc.type=type;osc.frequency.setValueAtTime(from,now);osc.frequency.exponentialRampToValueAtTime(Math.max(to,1),now+duration);gain.gain.setValueAtTime(volume,now);gain.gain.exponentialRampToValueAtTime(.001,now+duration);osc.connect(gain);gain.connect(this.master!);osc.start();osc.stop(now+duration+.01);
  }
}

const PhaserMath=(min:number,max:number):number=>min+Math.random()*(max-min);

export const audio=new AudioSystem();
