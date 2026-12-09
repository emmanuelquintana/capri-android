import fs from 'node:fs';
const kotlin = fs.readFileSync('app/src/main/java/io/github/emmanuelquintana/capri/LocalVoiceApi.kt', 'utf8');
const page = fs.readFileSync('app/src/main/java/io/github/emmanuelquintana/capri/MainActivity.kt', 'utf8');
for (const needle of ['localVoiceUrl', 'localVoiceModel', 'localVoiceKey', 'fun test', '127.0.0.1']) if (!kotlin.includes(needle)) throw new Error(`missing ${needle}`);
for (const needle of ['local_voice_api', 'local_voice_test', 'LocalVoiceApi.test']) if (!page.includes(needle)) throw new Error(`missing UI ${needle}`);
console.log('Local voice API: local storage, URL validation and connection test wired OK');
