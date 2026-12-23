import test from 'node:test';
import assert from 'node:assert/strict';
import { askedFolder, folderLine } from '../../app/src/main/assets/android/folders-core.js';

test('folders', () => {
  for (const [t, k] of [['abre mis descargas', 'downloads'], ['Abre mis fotos', 'pictures'], ['open my downloads', 'downloads'], ['open the gallery', 'pictures'], ['ouvre mes fichiers', 'documents'],
    ['abre la carpeta de documentos', 'documents'], ['öffne meine Bilder', 'pictures'], ['abre mis archivos por favor', 'documents'], ['открой мои файлы', 'documents']]) assert.equal(askedFolder(t), k, t);
  for (const t of ['abre spotify', 'abre mis fotos de ayer y mándalas', 'qué hora es', 'abre']) assert.equal(askedFolder(t), null, t);
  assert.equal(folderLine('es', true), 'Ahí lo tienes.'); assert.equal(folderLine('xx', false), "I couldn't open it.");
});
