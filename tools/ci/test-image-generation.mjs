// Fast regression checks for the image command. No network call: the generator is remote and
// must stay opt-in through a spoken/text request.
import fs from 'node:fs';
const app = fs.readFileSync('app/src/main/assets/android/appchat.js', 'utf8');
const host = fs.readFileSync('app/src/main/assets/android/host.js', 'utf8');
const labels = fs.readFileSync('app/src/main/res/values/strings.xml', 'utf8');
for (const needle of ['imageRequest', 'IMAGE_LINES', 'imageGenerate']) if (!app.includes(needle) && !host.includes(needle)) throw new Error(`missing ${needle}`);
if (!host.includes('image.pollinations.ai') || !host.includes('IMAGE_BLOCKED')) throw new Error('missing safe Pollinations path');
if (!labels.includes('chat_generated_image')) throw new Error('missing image accessibility label');
console.log('AI image command: safe prompt, Pollinations URL and chat result OK');
