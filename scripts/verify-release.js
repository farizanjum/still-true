'use strict'
const assert = require('node:assert/strict')
const {createHash} = require('node:crypto')
const fs = require('node:fs')
const path = require('node:path')
const {unzipSync} = require('fflate')
const manifest = require('../manifest.json')
const assets = require('../assets.json')

const root = path.join(__dirname, '..')
const filename = manifest.id+'-'+manifest.version+'.zip'
const digest = data => createHash('sha256').update(data).digest('hex')
const archive = fs.readFileSync(path.join(root, 'dist', filename))
const files = unzipSync(archive)
const prefix = manifest.id+'/'
const expected = ['main.js', 'manifest.json', 'styles.css', 'NOTICE.txt', ...Object.keys(assets)]
assert.deepEqual(Object.keys(files).sort(), expected.map(file => prefix+file).sort())
for (const file of expected) {
  const data = files[prefix+file]
  assert.ok(data.length, file+' is empty')
  if (assets[file]) assert.equal(digest(data), assets[file], file+' checksum')
}
const read = file => Buffer.from(files[prefix+file]).toString('utf8')
assert.deepEqual(JSON.parse(read('manifest.json')), manifest)
assert.equal(manifest.version, require('../package.json').version)
assert.equal(read('styles.css').trim(), fs.readFileSync(path.join(root,'styles.css'),'utf8').trim())
assert.match(read('NOTICE.txt'), /Apache License/)
assert.match(read('main.js'), /Connect TinyFish/)
const sum = digest(archive)+'  '+filename+'\n'
fs.writeFileSync(path.join(root, 'dist', filename+'.sha256'), sum)
process.stdout.write(sum)
