import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { test } from "node:test";
import * as THREE from "three";
import fixtures from "../src/features/demo/fixtures.json" with { type: "json" };
import { artifact, launch, screenshot as shot, serve } from "./harness.mjs";

let base;
const results=[],requests=[],blocked=[],exceptions=[];
function mark(label,evidence){results.push({label,evidence});console.log(label,JSON.stringify(evidence??{}));}
async function trap(ctx){
 await ctx.route("**/*",route=>{
   const req=route.request(),u=new URL(req.url());
   requests.push({method:req.method(),url:req.url(),type:req.resourceType()});
   if(u.origin===new URL(base).origin&&(u.pathname==="/"||u.pathname==="/preview/"||u.pathname.startsWith("/assets/")||u.pathname.startsWith("/preview/assets/"))&&req.method()==="GET")return route.continue();
   blocked.push(req.url());return route.abort();
 });
}
async function read(page,id){
 return page.evaluate(id=>new Promise((resolve,reject)=>{
   const open=indexedDB.open("dormvibe-portfolio-v1",1);
   open.onsuccess=()=>{
     const db=open.result, tx=db.transaction("rooms");
     const get=tx.objectStore("rooms").get(id);
     get.onsuccess=()=>resolve(get.result??null); get.onerror=()=>reject(get.error);
     tx.oncomplete=()=>db.close();
   };open.onerror=()=>reject(open.error);
 }),id);
}
async function damage(page,id){
 return page.evaluate(id=>new Promise((resolve,reject)=>{
   const open=indexedDB.open("dormvibe-portfolio-v1",1);
   open.onsuccess=()=>{
     const db=open.result, tx=db.transaction("rooms","readwrite");
     tx.objectStore("rooms").put({format:1,version:11,scene:"corrupted"},id);
     tx.oncomplete=()=>{db.close();resolve();};tx.onabort=()=>reject(tx.error);
   };open.onerror=()=>reject(open.error);
 }),id);
}
function canvasPoint(box,world,{widthM:w,depthM:d,heightM:h}){
 const dir=new THREE.Vector3(1,1.19,1.35).normalize();
 const right=new THREE.Vector3(0,1,0).cross(dir).normalize(),up=dir.clone().cross(right);
 const v=Math.tan(Math.PI/8),aspect=box.width/box.height;
 const corners=[-w/2,w/2].flatMap(x=>[-h/2,h/2].flatMap(y=>[-d/2,d/2].map(z=>new THREE.Vector3(x,y,z))));
 const fit=Math.max(...corners.map(p=>p.dot(dir)+1.14*Math.max(Math.abs(p.dot(right))/(v*aspect),Math.abs(p.dot(up))/v)));
 const target=new THREE.Vector3(0,h/2,0);
 const cam=new THREE.PerspectiveCamera(45,aspect,.05,250);
 cam.position.copy(dir.multiplyScalar(fit+.12).add(target));cam.lookAt(target);cam.updateMatrixWorld();
 const p=new THREE.Vector3(...world).project(cam);
 return {x:box.x+(p.x+1)*box.width/2,y:box.y+(1-p.y)*box.height/2};
}
async function stable(page,name){
 await page.getByRole("heading",{name,exact:true}).waitFor();
 const canvas=page.locator("canvas");
 await canvas.waitFor();
 await page.waitForFunction(()=>document.querySelector("canvas")?.getBoundingClientRect().height>240);
 await page.waitForTimeout(300);
 return canvas;
}
async function selected(page,id){
 await page.getByTestId("mode-edit").click();
 await page.getByLabel("Selected furniture").selectOption(id);
}
async function write(page,id,version,action){
 await action();
 await page.getByRole("status").filter({hasText:"Saved in this browser"}).waitFor();
 const stored=await read(page,id);
 assert.equal(stored.version,version);
 return stored.scene;
}
test("standalone editing, storage recovery and touch controls", { timeout: 120000 }, async t => {
 const origin = await serve(t, true);
 base = origin + "/preview/";
 const browser = await launch(t);
 const desktop=await browser.newContext({viewport:{width:1440,height:900},acceptDownloads:true,reducedMotion:"reduce"});
 for(const api of ["http://127.0.0.1:18730/api/v1/health","http://127.0.0.1:8000/api/v1/health"]){
   let response;
   try{response=await desktop.request.get(api,{timeout:1500});}catch{}
   assert(!response,"Full-stack API port replied while the demo was under test: "+api);
 }
 mark("Backend listener probes",{ports:[18730,8000],reachable:false,chrome:browser.version()});
 await trap(desktop);
 await desktop.addInitScript(()=>{localStorage.setItem("dormvibe.auth","synthetic-unrelated-marker");localStorage.setItem("unrelated-app","keep");});
 const page=await desktop.newPage();page.setDefaultTimeout(12000);page.on("pageerror",error=>exceptions.push(error.message));
 await page.goto(base);
 await page.getByRole("heading",{name:"Make your room feel like you."}).waitFor();
 for (const width of [320,390,768,1440]){
    await page.setViewportSize({width,height:900});
    assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
 }
 await shot(page,"landing");
 await page.goto(base+"#/login");
 await page.getByRole("link",{name:"Explore Demo"}).waitFor();
 assert.equal(await page.locator("input[type=email], input[type=password]").count(),0);
 await page.goto(base);
 await page.getByRole("link",{name:"Explore Demo",exact:true}).click();
 let canvas=await stable(page,"Cozy Dorm");
 assert(page.url().endsWith("#/demo/cozy-dorm/editor"));
 const direct = await desktop.newPage(); await direct.goto(origin + "/#/demo/cozy-dorm/editor"); await stable(direct,"Cozy Dorm"); await direct.reload(); await stable(direct,"Cozy Dorm"); await direct.close();
 await page.getByText("Demo Mode",{exact:true}).waitFor();
 const pick=page.getByLabel("Room example");
 const cozy=fixtures.rooms[0], study=fixtures.rooms[1], creative=fixtures.rooms[2];
 for(const example of [cozy,study,creative]){
    await pick.selectOption(example.id);
    await stable(page,example.name);
    await shot(page,example.id+"-desktop");
    for(const width of [320,390,768,1440]){
      await page.setViewportSize({width,height:900});
      assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
      if(width===390){await page.waitForTimeout(300);await shot(page,example.id+"-390");}
    }
 }
 await page.getByText("Sample Room DNA",{exact:true}).click();
 await page.getByText(creative.sampleDna,{exact:true}).waitFor(); await page.getByText(creative.intro,{exact:false}).waitFor();
 await page.getByText("Sample Room DNA",{exact:true}).click();
 assert.equal(await page.getByRole("button",{name:"Generate layout",exact:true}).count(),0);
 await pick.selectOption(study.id);await stable(page,study.name);
 const studyItem=study.scene.items[0];
 await selected(page,studyItem.id);
 await write(page,study.id,2,()=>page.getByTestId("lock-toggle").click());
 await pick.selectOption(cozy.id);canvas=await stable(page,cozy.name);
 mark("Landing, keyless entry, three examples, responsive widths and sample Room DNA",
   fixtures.rooms.map(r=>[r.name,r.scene.items.length]));

 const sofa=cozy.scene.items.find(item=>item.catalogId==="sofa-mauve");
 const pos=sofa.position, box=await canvas.boundingBox();
 const pointer=canvasPoint(box,[pos.x,.62,pos.z],cozy.scene.room);
 await page.mouse.click(pointer.x,pointer.y);
 assert.equal(await page.getByLabel("Selected furniture").inputValue(),sofa.id);
 const center=canvasPoint(box,[0,.62,0],cozy.scene.room);
 let scene=await write(page,cozy.id,2,async()=>{
   await page.mouse.move(pointer.x,pointer.y);await page.mouse.down();
   await page.mouse.move(center.x,center.y,{steps:12});await page.mouse.up();
 });
 const edited=()=>scene.items.find(item=>item.id===sofa.id);
 assert.notDeepEqual(edited().position,pos);
 scene=await write(page,cozy.id,3,()=>page.getByRole("button",{name:"Rotate Right 90°"}).click());
 assert(Math.abs(edited().rotationYRad-sofa.rotationYRad-Math.PI/2)<1e-8);
 scene=await write(page,cozy.id,4,()=>page.getByLabel("Replace With…").selectOption("sofa-teal"));
 assert.equal(edited().catalogId,"sofa-teal");
 await page.waitForTimeout(200);await shot(page,"desktop-edit");
 scene=await write(page,cozy.id,5,()=>page.getByTestId("lock-toggle").click());
 assert(edited().locked);assert(await page.getByRole("button",{name:"Rotate Right 90°"}).isDisabled());
 scene=await write(page,cozy.id,6,()=>page.getByTestId("lock-toggle").click());
 assert(!edited().locked);
 await page.getByTestId("mode-add").click();
 await page.getByRole("button",{name:"Seating",exact:true}).click();
 scene=await write(page,cozy.id,7,()=>page.getByRole("button",{name:"Place Cream Loveseat"}).click());
 assert(scene.items.some(item=>item.catalogId==="sofa-cream"));
 scene=await write(page,cozy.id,8,()=>page.getByRole("button",{name:"Remove item"}).click());
 assert(!scene.items.some(item=>item.catalogId==="sofa-cream"));
 scene=await write(page,cozy.id,9,()=>page.getByRole("button",{name:"Undo",exact:true}).click());
 assert(scene.items.some(item=>item.catalogId==="sofa-cream"));
 scene=await write(page,cozy.id,10,()=>page.getByRole("button",{name:"Redo",exact:true}).click());
 assert(!scene.items.some(item=>item.catalogId==="sofa-cream"));
 mark("Desktop pointer editing, replacement, lock, add, remove, undo and redo",{version:scene.version});

 await page.reload();canvas=await stable(page,cozy.name);
 assert.deepEqual((await read(page,cozy.id)).scene,scene);
 assert(await page.getByRole("button",{name:"Undo",exact:true}).isDisabled());
 await page.getByRole("button",{name:"Top view",exact:true}).click();
 assert.equal(await page.getByRole("button",{name:"Top view",exact:true}).getAttribute("aria-pressed"),"true");
 await page.getByRole("button",{name:"Reset Camera"}).click();
 await page.getByRole("button",{name:"Perspective",exact:true}).click();
 const pngPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export PNG"}).click();
 const png=await pngPromise, data=await fs.readFile(await png.path());
 assert.equal(data.subarray(0,8).toString("hex"),"89504e470d0a1a0a");assert(data.length>10000);
 const exportPath = await artifact("export.png"); if (exportPath) await png.saveAs(exportPath);
 assert.equal((await read(page,cozy.id)).version,10);
 await page.getByRole("link",{name:"Shopping List"}).click();
 await page.getByRole("heading",{name:"Shopping List",exact:true}).waitFor();
 await page.reload();
 await page.locator(".dv-shopping-items li").first().waitFor();
 const counts={};for(const item of scene.items)counts[item.catalogId]=(counts[item.catalogId]??0)+1;
 for(const [id,count] of Object.entries(counts)){
    const product=fixtures.catalog.find(p=>p.id===id);
    const row=page.locator(".dv-shopping-items li").filter({hasText:product.name});
    assert.equal(await row.locator("strong").first().innerText(),product.name+(count>1?" × "+count:""));
 }
 for (const width of [320, 390, 768, 1440]) {
   await page.setViewportSize({width,height:900});
   assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
 }
 await shot(page,"shopping");
 mark("Hash-route refresh, browser persistence, camera controls, shopping and PNG",{bytes:data.length,rows:Object.keys(counts).length});

 const dialog=page.waitForEvent("dialog").then(dialog=>dialog.dismiss());
 await page.getByRole("button",{name:"Reset Demo"}).click();await dialog;
 assert.equal((await read(page,cozy.id)).version,10);
 const accept=page.waitForEvent("dialog").then(dialog=>dialog.accept());
 await page.getByRole("button",{name:"Reset Demo"}).click();await accept;
 await page.getByText("Starter layout restored.",{exact:true}).waitFor();
 assert.deepEqual(await read(page,cozy.id),{format:1,version:11});
 assert.equal((await read(page,study.id)).version,2);
 assert.equal(await page.evaluate(()=>localStorage.getItem("unrelated-app")),"keep");
 assert.equal(await page.evaluate(()=>localStorage.getItem("dormvibe.auth")),"synthetic-unrelated-marker");
 await pick.selectOption(cozy.id);canvas=await stable(page,cozy.name);
 await damage(page,cozy.id);await page.reload();await stable(page,cozy.name);
 await selected(page,sofa.id);
 assert.equal(await page.getByLabel("Replace With…").inputValue(),"sofa-mauve");
 await write(page,cozy.id,12,()=>page.getByTestId("lock-toggle").click());
 mark("Confirmed reset, cancellation, room isolation and corrupted-storage recovery",{revision:12});

 const second=await desktop.newPage();
 second.on("pageerror",error=>exceptions.push(error.message));
 await second.goto(base+"#/demo/cozy-dorm/editor");
 await stable(second,cozy.name);
 await selected(second,sofa.id);
 await write(page,cozy.id,13,()=>page.getByTestId("lock-toggle").click());
 await second.getByTestId("lock-toggle").click();
 await second.getByRole("status").filter({hasText:"Latest version loaded"}).waitFor();
 assert.equal((await read(second,cozy.id)).version,13);
 assert.equal(await second.getByTestId("lock-toggle").getAttribute("aria-pressed"),"false");
 await second.close();
 mark("Second tab recovered after a stale local write",{version:13});

 await write(page,cozy.id,14,()=>page.getByTestId("lock-toggle").click());
 const undo=page.getByRole("button",{name:"Undo",exact:true});
 assert(await undo.isEnabled());
 const acceptEditorReset=page.waitForEvent("dialog").then(dialog=>dialog.accept());
 await page.getByRole("button",{name:"Reset Demo"}).click();await acceptEditorReset;
 await page.getByText("Starter layout restored.",{exact:true}).waitFor();
 assert(await undo.isDisabled());
 assert.deepEqual(await read(page,cozy.id),{format:1,version:15});
 mark("Reset from the open editor cleared active undo history",{version:15});

 const mobile=await browser.newContext({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:1.5});
 await trap(mobile);
 const phone=await mobile.newPage();phone.on("pageerror",error=>exceptions.push(error.message));
 await phone.goto(base+"#/demo/cozy-dorm/editor");const phoneCanvas=await stable(phone,cozy.name);
 assert.equal(await phone.evaluate(()=>document.documentElement.scrollWidth),390);
 await phoneCanvas.scrollIntoViewIfNeeded();
 const phoneHit=canvasPoint(await phoneCanvas.boundingBox(),[pos.x,.62,pos.z],cozy.scene.room);
 await phone.touchscreen.tap(phoneHit.x,phoneHit.y);
 const toggle=phone.locator(".studio-sheet-toggle");
 assert.equal(await toggle.getAttribute("aria-expanded"),"false");
 await toggle.tap();
 assert.equal(await phone.getByLabel("Selected furniture").inputValue(),sofa.id);
 assert((await toggle.boundingBox()).height>=44);
 const direction=pos.x < 0 ? /Right \(\+X\)/ : /Left \(−X\)/;
 const nudge=phone.getByRole("button",{name:direction});
 let mobileScene=await write(phone,cozy.id,2,()=>nudge.press("Enter"));
 assert.equal(Math.abs(mobileScene.items.find(item=>item.id===sofa.id).position.x-pos.x).toFixed(2),"0.10");
 await shot(phone,"mobile-inspector");
 await phone.keyboard.press("Escape");
 assert.equal(await toggle.getAttribute("aria-expanded"),"false");
 assert(await toggle.evaluate(el=>document.activeElement===el));
 await phoneCanvas.scrollIntoViewIfNeeded();
 const c = await phoneCanvas.boundingBox();
 const x = Math.round(c.x + c.width / 2), y = Math.round(c.y + c.height / 2);
 const cdp = await mobile.newCDPSession(phone);
 const priorView = await phoneCanvas.screenshot();
 const touch = (type, points) => cdp.send("Input.dispatchTouchEvent", {
   type, touchPoints: points.map(([px, py], id) => ({ id, x: px, y: py })),
 });
 await touch("touchStart", [[x, y]]);
 await touch("touchMove", [[x + 30, y + 10]]);
 await touch("touchMove", [[x + 70, y + 25]]);
 await touch("touchEnd", []);
 const orbit = await phoneCanvas.screenshot();
 assert.notDeepEqual(orbit, priorView);
 await touch("touchStart", [[x - 24, y], [x + 24, y]]);
 await touch("touchMove", [[x - 44, y], [x + 44, y]]);
 await touch("touchMove", [[x - 67, y], [x + 67, y]]);
 await touch("touchEnd", []);
 assert.notDeepEqual(await phoneCanvas.screenshot(), orbit);
 assert.equal((await read(phone, cozy.id)).version, 2);
 mark("Touch selection, keyboard nudging, Escape focus return, orbit and pinch",{version:mobileScene.version});
 const unavailable = await browser.newContext();
 await trap(unavailable);
 await unavailable.addInitScript(() => {
   const put = IDBObjectStore.prototype.put;
   IDBObjectStore.prototype.put = function (...args) {
     if (this.name === "rooms") throw new DOMException("Synthetic storage quota", "QuotaExceededError");
     return put.apply(this, args);
   };
 });
 const storagePage = await unavailable.newPage();
 storagePage.on("pageerror", error => exceptions.push(error.message));
 await storagePage.goto(base + "#/demo/cozy-dorm/editor");
 await stable(storagePage, cozy.name);
 await selected(storagePage, sofa.id);
 await storagePage.getByTestId("lock-toggle").click();
 await storagePage.getByRole("alert").filter({ hasText: "Synthetic storage quota" }).waitFor();
 assert.equal(await storagePage.getByRole("status").filter({ hasText: "Saved in this browser" }).count(), 0);
 assert.equal(await read(storagePage, cozy.id), null);
 await unavailable.close();
 assert.deepEqual(exceptions,[]);assert.deepEqual(blocked,[]);
 mark("Static requests only",{requests:requests.length,blocked:blocked.length,uncaught:exceptions.length});
});

test.after(async () => {
  const output = await artifact("demo-network.json");
  if (output) await fs.writeFile(output, JSON.stringify({ requests, blocked, exceptions, results }, null, 2));
});
