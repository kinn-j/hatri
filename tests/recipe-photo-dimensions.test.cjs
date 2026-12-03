/* Fail before starting a browser if a bundled dish image is missing or too small.
 * Browser regression still decodes every live photo and checks the same limit.
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const MIN_DISH_PHOTO_SIDE = 300;
const root = path.resolve(__dirname, '..');

function webpDimensions(buffer) {
  if (buffer.length < 20 || buffer.toString('ascii',0,4) !== 'RIFF' ||
      buffer.toString('ascii',8,12) !== 'WEBP' || buffer.readUInt32LE(4)+8 !== buffer.length)
    throw Error('invalid WebP container');
  let canvas = null, frame = null;
  for (let offset=12; offset<buffer.length;) {
    if (offset+8>buffer.length) throw Error('truncated chunk header');
    const type=buffer.toString('ascii',offset,offset+4);
    const size=buffer.readUInt32LE(offset+4), start=offset+8, end=start+size;
    const next=end+(size%2);
    if (next>buffer.length) throw Error('truncated '+type+' chunk');
    if (type==='VP8X') {
      if (size!==10 || canvas) throw Error('invalid extended WebP header');
      if (buffer[start]&2) throw Error('animated WebP is not a static dish photo');
      canvas=[1+buffer.readUIntLE(start+4,3),1+buffer.readUIntLE(start+7,3)];
    } else if (type==='VP8 ') {
      if(size<10 || (buffer[start]&1) || buffer[start+3]!==0x9d ||
        buffer[start+4]!==0x01 || buffer[start+5]!==0x2a || frame)
        throw Error('invalid VP8 keyframe header');
      frame=[buffer.readUInt16LE(start+6)&0x3fff,buffer.readUInt16LE(start+8)&0x3fff];
    } else if (type==='VP8L') {
      if(size<5 || buffer[start]!==0x2f || frame) throw Error('invalid VP8L header');
      const bits=buffer.readUInt32LE(start+1);
      if (bits>>>29) throw Error('unsupported VP8L version');
      frame=[(bits&0x3fff)+1,((bits>>>14)&0x3fff)+1];
    }
    offset=next;
  }
  if (!frame || !frame[0] || !frame[1]) throw Error('missing WebP image frame');
  if (canvas && (canvas[0]!==frame[0] || canvas[1]!==frame[1]))
    throw Error('WebP canvas and image dimensions differ');
  return frame;
}

function chunk(type, bytes) {
  const header=Buffer.alloc(8);
  header.write(type,0,4,'ascii'); header.writeUInt32LE(bytes.length,4);
  return Buffer.concat([header, bytes, Buffer.alloc(bytes.length%2)]);
}
function webp(...chunks) {
  const header=Buffer.from('RIFF0000WEBP');
  header.writeUInt32LE(4+chunks.reduce((n,c)=>n+c.length,0),4);
  return Buffer.concat([header,...chunks]);
}
function lossy(width,height) {
  const bytes=Buffer.alloc(10);
  bytes.set([0x9d,0x01,0x2a],3);
  bytes.writeUInt16LE(width,6); bytes.writeUInt16LE(height,8);
  return chunk('VP8 ',bytes);
}
function lossless(width,height) {
  const bytes=Buffer.alloc(5);
  bytes[0]=0x2f;
  bytes.writeUInt32LE((width-1)|((height-1)<<14),1);
  return chunk('VP8L',bytes);
}
function extended(width,height) {
  const bytes=Buffer.alloc(10);
  bytes.writeUIntLE(width-1,4,3); bytes.writeUIntLE(height-1,7,3);
  return chunk('VP8X',bytes);
}
test('WebP dimension audit handles lossy, lossless and extended headers',()=>{
  assert.deepEqual(webpDimensions(webp(lossy(300,170))),[300,170]);
  assert.deepEqual(webpDimensions(webp(lossless(600,360))),[600,360]);
  assert.deepEqual(webpDimensions(webp(extended(600,360),lossy(600,360))),[600,360]);
  assert.throws(()=>webpDimensions(webp(extended(600,360),lossy(300,170))),/dimensions differ/);
  assert.throws(()=>webpDimensions(webp(lossy(600,360)).subarray(0,19)),/invalid WebP/);
  assert.throws(()=>webpDimensions(webp(extended(600,360))),/missing WebP image frame/);
});
test('all mapped dish photos meet the existing 300-pixel minimum before browser regression',()=>{
  const manifest=JSON.parse(fs.readFileSync(path.join(root,'images/photos.json'),'utf8'));
  const failures=[];
  const files=[...new Set(Object.values(manifest))];
  assert.ok(files.length>0,'dish photo manifest must not be empty');
  for (const file of files) {
    try {
      if(typeof file!=='string'||path.basename(file)!==file||!file.endsWith('.webp'))
        throw Error('invalid dish photo path');
      const [width,height]=webpDimensions(fs.readFileSync(path.join(root,'images',file)));
      if(Math.min(width,height)<MIN_DISH_PHOTO_SIDE)
        throw Error(width+'x'+height+'; shortest side must be at least '+MIN_DISH_PHOTO_SIDE);
    } catch(error) { failures.push(String(file)+': '+error.message); }
  }
  assert.equal(failures.length,0,failures.join('\n'));
});

test('replaced photo URLs are revised without invalidating unaffected dish photos',()=>{
  const vm=require('node:vm');
  const source=fs.readFileSync(path.join(root,'index.html'),'utf8');
  const start=source.indexOf('var dishPhotoRevisions=');
  const end=source.indexOf('function recipeImage(',start);
  assert.ok(start>=0&&end>start,'photo revision function exists');
  const context={};
  vm.runInNewContext(source.slice(start,end),context);
  for(const [name,revision] of Object.entries(context.dishPhotoRevisions)){
    assert.ok(fs.existsSync(path.join(root,name)),name);
    assert.ok(Number.isInteger(revision)&&revision>38,name);
    assert.equal(context.photoSrc(name),name+'?v='+revision);
  }
  assert.equal(context.photoSrc('images/gajar-halwa.webp'),'images/gajar-halwa.webp?v=38');
  assert.equal(context.photoSrc('remote-id'),'/_blob/remote-id');
});
