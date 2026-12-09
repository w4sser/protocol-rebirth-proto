// Fortet theme (?bunker=fortet): opt-in, rock never past the collision face, plinth clip, lamps facing the room.
import test from 'node:test';
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {bunkerTheme,roomSide,rockGeometry,clipToPlinth,rockLamps,FORTET} from '../bunker-rock.js';

const floors=[{x:0,z:0,w:10,d:10}];
const north={x:0,z:-5.15,w:10,d:.3,h:1},west={x:-5.15,z:0,w:.3,d:10,h:1},inner={x:0,z:0,w:6,d:.3,h:1};

test('theme is opt-in',()=>{
  assert.equal(bunkerTheme(''),null);assert.equal(bunkerTheme('?bunker=nope'),null);assert.equal(bunkerTheme('?bunker=fortet'),'fortet');
});
test('rock texture ships',()=>{assert.ok(existsSync(fileURLToPath(new URL('../../assets/env/surfaces/fortet/rock.jpg',import.meta.url))));});
test('room side detection',()=>{assert.equal(roomSide(north,floors),1);assert.equal(roomSide(west,floors),1);assert.equal(roomSide(inner,floors),0);});
test('rock blocks never come further into the room than the collision face + 2 cm',()=>{
  for(const [w,axis,face] of [[north,'z',-5],[west,'x',-5]]){
    const P=rockGeometry([w],floors).getAttribute('position');assert.ok(P.count>100);
    let maxIn=-Infinity;for(let i=0;i<P.count;i++)maxIn=Math.max(maxIn,(axis==='z'?P.getZ(i):P.getX(i))-face);
    assert.ok(maxIn<=.0201,`${axis}: ${maxIn}`);
  }
  assert.equal(rockGeometry([inner],floors).getAttribute('position').count,0,'interior walls stay painted');
});
test('rock walls keep only a painted plinth; interior walls untouched',()=>{
  const [n,i]=clipToPlinth([north,inner],floors);assert.equal(n.h,FORTET.plinth);assert.equal(i.h,1);
});
test('lamps go on rock walls the camera can see, inside the room',()=>{
  const L=rockLamps([north,west,{x:0,z:5.15,w:10,d:.3,h:1}],floors);
  assert.ok(L.length>=2);for(const l of L)assert.ok(Math.abs(l.lightX)<5&&Math.abs(l.lightZ)<5,'light inside the room');
  assert.ok(!L.some(l=>l.z>5),'south wall faces away from the camera: no lamp');
});
test('edge line: dashes sit on the floor in front of the walls, never past the floor edge',async()=>{
  const {edgeLineMesh}=await import('../bunker-rock.js');
  const P=edgeLineMesh([north,west],floors).geometry.getAttribute('position');assert.ok(P.count>=60);
  for(let i=0;i<P.count;i++){assert.ok(Math.abs(P.getX(i))<5&&Math.abs(P.getZ(i))<5,'on the floor');}
});
