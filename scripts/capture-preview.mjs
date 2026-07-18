import { mkdir, rm, writeFile } from 'node:fs/promises';
import { spawn } from 'node:child_process';

const outputDir = process.argv[2] ?? '/tmp/dead-sector-frames';
const port = 9223;
// Capture at 720p for a steadier headless WebGL frame stream; final delivery is
// encoded at the platform's mandatory 1080p dimensions.
const width = 1280;
const height = 720;

await rm(outputDir, { recursive: true, force: true });
await mkdir(outputDir, { recursive: true });

const chrome = spawn('chromium', [
  '--headless', '--no-sandbox', '--disable-gpu-sandbox',
  '--enable-webgl', '--use-gl=angle', '--use-angle=swiftshader',
  `--remote-debugging-port=${port}`, '--remote-allow-origins=*',
  `--window-size=${width},${height}`, '--hide-scrollbars',
  '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
  '--disable-backgrounding-occluded-windows', '--autoplay-policy=no-user-gesture-required',
  '--user-data-dir=/tmp/dead-sector-preview-profile',
  'http://127.0.0.1:4173'
], { stdio: 'ignore' });

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
let target;
for (let attempt = 0; attempt < 80; attempt++) {
  try {
    const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
    target = targets.find(item => item.type === 'page');
    if (target) break;
  } catch {}
  await sleep(100);
}
if (!target) throw new Error('Chromium DevTools target did not become ready.');

const ws = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => {
  ws.addEventListener('open', resolve, { once: true });
  ws.addEventListener('error', reject, { once: true });
});

let requestId = 0;
const pending = new Map();
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++requestId;
  pending.set(id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});

let acceptingFrames = false;
let frameIndex = 0;
const writes = [];
ws.addEventListener('message', event => {
  const message = JSON.parse(event.data);
  if (message.id && pending.has(message.id)) {
    const job = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) job.reject(new Error(message.error.message));
    else job.resolve(message.result);
    return;
  }
  if (message.method === 'Page.screencastFrame') {
    ws.send(JSON.stringify({
      id: ++requestId,
      method: 'Page.screencastFrameAck',
      params: { sessionId: message.params.sessionId }
    }));
    if (acceptingFrames) {
      const filename = `${outputDir}/frame-${String(frameIndex++).padStart(5, '0')}.jpg`;
      writes.push(writeFile(filename, Buffer.from(message.params.data, 'base64')));
    }
  }
});

await call('Page.enable');
await call('Runtime.enable');
await call('Emulation.setDeviceMetricsOverride', {
  width, height, deviceScaleFactor: 1, mobile: false, screenWidth: width, screenHeight: height
});
await sleep(1200);
await call('Runtime.evaluate', {
  expression: `document.getElementById('new-game-button').click();
    const style=document.createElement('style');
    style.textContent='*{cursor:none!important}';document.head.appendChild(style);`
});
await sleep(4200);

await call('Page.startScreencast', {
  format: 'jpeg', quality: 88, maxWidth: width, maxHeight: height, everyNthFrame: 1
});
acceptingFrames = true;

const key = async (type, code, keyValue) => call('Input.dispatchKeyEvent', {
  type, code, key: keyValue, windowsVirtualKeyCode: keyValue.charCodeAt(0), nativeVirtualKeyCode: keyValue.charCodeAt(0)
});
const mouse = async (type, x, y, buttons = 0) => call('Input.dispatchMouseEvent', {
  type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', buttons, clickCount: type === 'mouseMoved' ? 0 : 1
});

await mouse('mouseMoved', 880, 315);
await key('keyDown', 'KeyD', 'D');
await key('keyDown', 'KeyW', 'W');
await key('keyDown', 'ShiftLeft', 'Shift');

const started = Date.now();
let phase = 0;
while (Date.now() - started < 18000) {
  const elapsed = Date.now() - started;
  const x = 735 + Math.round(Math.sin(elapsed / 900) * 235);
  const y = 335 + Math.round(Math.cos(elapsed / 700) * 145);
  await mouse('mouseMoved', x, y);
  if (elapsed % 700 < 180) {
    await mouse('mousePressed', x, y, 1);
    await mouse('mouseReleased', x, y, 0);
  }
  const nextPhase = Math.floor(elapsed / 3000);
  if (nextPhase !== phase) {
    phase = nextPhase;
    await key('keyUp', 'KeyW', 'W');
    await key('keyUp', 'KeyD', 'D');
    if (phase % 2) await key('keyDown', 'KeyS', 'S');
    else await key('keyUp', 'KeyS', 'S');
    if (phase % 3) await key('keyDown', 'KeyA', 'A');
    else await key('keyUp', 'KeyA', 'A');
    if (phase === 2 || phase === 4) await key('keyDown', 'KeyQ', 'Q');
  }
  await sleep(90);
}

acceptingFrames = false;
await call('Page.stopScreencast');
await Promise.all(writes);
ws.close();
chrome.kill('SIGTERM');
console.log(JSON.stringify({ frames: frameIndex, outputDir }));
