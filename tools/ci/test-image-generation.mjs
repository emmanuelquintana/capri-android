// Fast regression checks for pictures from chat. No network call: the picture AI is remote and must stay opt-in through a
// spoken/text request, and the files for ibisPaint are made on the phone (image-core.js, tested in tools/tests).
import fs from 'node:fs';
const app = fs.readFileSync('app/src/main/assets/android/appchat.js', 'utf8');
const host = fs.readFileSync('app/src/main/assets/android/host.js', 'utf8');
const flow = fs.readFileSync('app/src/main/assets/android/image.js', 'utf8');
const bridge = fs.readFileSync('app/src/main/java/io/github/emmanuelquintana/capri/HostBridge.kt', 'utf8');
const labels = fs.readFileSync('app/src/main/res/values/strings.xml', 'utf8');
for (const needle of ['imageMaker', 'images.ask', 'images.run']) if (!app.includes(needle)) throw new Error(`missing ${needle} in appchat.js`);
for (const needle of ['IMAGE_BLOCKED', 'imageGenerate', 'gemini-2.5-flash-image', 'image.pollinations.ai']) if (!host.includes(needle)) throw new Error(`missing ${needle} in host.js`);
for (const needle of ['image:save', 'encodePsd', 'encodePng']) if (!flow.includes(needle)) throw new Error(`missing ${needle} in image.js`);
for (const needle of ['image:save', 'image:open', 'image:ibis']) if (!bridge.includes(needle)) throw new Error(`missing ${needle} in HostBridge.kt`);
if (!labels.includes('chat_generated_image')) throw new Error('missing image accessibility label');
console.log('Pictures from chat: shapes, AI path, PNG/PSD files and ibisPaint hand-off OK');
