import assert from "node:assert/strict";
import fs from "node:fs/promises";
import crypto from "node:crypto";
import { test } from "node:test";
import * as THREE from "three";
import { api, artifact, launch, screenshot, serve, startApi } from "./harness.mjs";
const results = [];
const mark = (check, detail) => { results.push({check, detail}); console.log(check, JSON.stringify(detail ?? {})); };
const room = {w:4.8,d:4.6,h:2.6};
const editorPath = (id) => "/projects/"+id+"/editor";
const checkWidth = async(page,width) => assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth),width);
const hash = async(canvas) => crypto.createHash("sha256").update(await canvas.screenshot()).digest("hex");

async function localOnly(context, attempts, webOrigin) {
  await context.route("**/*",r=>{
    const origin=new URL(r.request().url()).origin;
    if(origin===webOrigin || origin===new URL(api).origin) return r.continue();
    attempts.push(origin);
    return r.abort();
  });
}

function canvasPoint(box, world, dims=room) {
  const {w,d,h}=dims;
  const dir=new THREE.Vector3(1,1.19,1.35).normalize();
  const right=new THREE.Vector3(0,1,0).cross(dir).normalize(), up=dir.clone().cross(right);
  const aspect=box.width/box.height, vertical=Math.tan(Math.PI/8);
  const corners=[-w/2,w/2].flatMap(x=>[-h/2,h/2].flatMap(y=>[-d/2,d/2].map(z=>new THREE.Vector3(x,y,z))));
  const fit=Math.max(...corners.map(c=>c.dot(dir)+1.14*Math.max(Math.abs(c.dot(right))/(vertical*aspect),Math.abs(c.dot(up))/vertical)));
  const target=new THREE.Vector3(0,h/2,0);
  const cam=new THREE.PerspectiveCamera(45,aspect,.05,250);
  cam.position.copy(dir.multiplyScalar(fit+.12).add(target));
  cam.lookAt(target);cam.updateMatrixWorld();
  const p=new THREE.Vector3(...world).project(cam);
  return {x:box.x+(p.x+1)*box.width/2,y:box.y+(1-p.y)*box.height/2};
}

test("full-stack guest, room creation, editing, recovery and shopping", { timeout: 120000 }, async t => {
 const base = await serve(t, false);
 await startApi(t, base);
 const browser = await launch(t);
 const outbound=[];
 const errors=[];
 const context=await browser.newContext({viewport:{width:1440,height:900},reducedMotion:"reduce",acceptDownloads:true});
 await localOnly(context,outbound,base);
 await context.addInitScript(()=>localStorage.setItem("dormvibe-lang",JSON.stringify({state:{lang:"en"},version:0})));
 const page=await context.newPage();
 page.setDefaultTimeout(10000);
 page.on("pageerror",e=>errors.push(e.message));
 await page.goto(base);
 await page.getByRole("link",{name:"Start designing"}).click();
 await page.getByRole("button",{name:"Continue as guest"}).waitFor();
 await page.reload(); await page.getByRole("button",{name:"Continue as guest"}).waitFor(); await page.keyboard.press("Tab");
 const focus=await page.evaluate(()=>({tag:document.activeElement.tagName,outline:getComputedStyle(document.activeElement).outlineWidth,reduce:matchMedia("(prefers-reduced-motion: reduce)").matches}));
 assert(["A","BUTTON","INPUT"].includes(focus.tag)); assert(parseFloat(focus.outline)>=2); assert.equal(focus.reduce,true);
 await screenshot(page,"login");
 await page.getByRole("button",{name:"Continue as guest"}).click();
 await page.waitForURL("**/survey");
 mark("01 Guest entry",{...focus,path:new URL(page.url()).pathname,body:(await page.locator("body").innerText()).slice(0,500),errors});

 await page.getByRole("button",{name:/Start Quick Quiz/}).click();
 const personality=page.locator(".dv-quiz button[aria-pressed]");
 const questionCount=(await personality.count())/2;
 assert(questionCount>=4);
 for(let q=0;q<questionCount;q++)await personality.nth(q*2).click();
 await page.getByRole("button",{name:/Next Section/}).click();
 await page.getByRole("button",{name:/Music/}).click();
 await page.getByRole("button",{name:/Next Section/}).click();
 await page.getByRole("button",{name:/^Warm/}).click();
 await page.getByRole("button",{name:/1,000/}).click();
 await page.getByLabel(/Where are you from/).selectOption("China");
 await page.getByRole("button",{name:"Reveal Room DNA"}).click();
 const dialog=page.getByRole("dialog",{name:"Your Room DNA"});
 await dialog.waitFor();
 await page.setViewportSize({width:320,height:740});
 await checkWidth(page,320);
 await screenshot(page,"quiz-result-320");
 await page.keyboard.press("Escape");
 await dialog.waitFor({state:"hidden"});
 await page.getByRole("button",{name:"Reveal Room DNA"}).click();
 await page.getByRole("button",{name:"View Room DNA"}).click();
 await page.waitForURL("**/room-dna");
 mark("02 Quick quiz and keyboard result dialog",{questionCount});

 const profile=page.getByRole("heading",{name:"Your Style Profile"});
 await profile.waitFor();
 for (const width of [320,390,768,1440]) { await page.setViewportSize({width,height:900}); await checkWidth(page,width); }
 await screenshot(page,"room-dna");
 await page.getByRole("link",{name:"Create room"}).click();
 await page.getByRole("heading",{name:"Create your room"}).waitFor();
 mark("03 Room DNA to room setup");

 await page.getByRole("button",{name:"Add a local reference photo"}).click();
 await page.getByLabel("Choose a reference photo").setInputFiles({
   name:"synthetic-reference.png",mimeType:"image/png",
   buffer:Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAOClE94AAAAASUVORK5CYII=","base64"),
 });
 await page.getByRole("img",{name:"Local reference photo"}).waitFor();
 const [concept] = await Promise.all([
   page.waitForResponse(r=>r.url()===api+"/transform-room"&&r.request().method()==="POST"),
   page.getByRole("button",{name:"Generate from preferences"}).click(),
 ]);
 assert.equal(concept.status(),503);
 assert.deepEqual(Object.keys(concept.request().postDataJSON()).sort(),["budget","color_palette","interests","origin","room_dna","room_type","style"]);
 assert.match(await page.getByRole("alert").innerText(),/Concept generation is unavailable/);
 assert(!/confidence|clutter analysis|photo analysis/i.test(await page.locator("main").innerText()));
 await screenshot(page,"concept-unavailable");
 await page.getByRole("link",{name:"Continue Without an Image"}).click();
 assert.equal(await page.getByRole("img",{name:"Local reference photo"}).count(),0);
 await page.getByLabel("Project name").fill("Synthetic guest studio");
 await page.getByLabel("Width (m)").fill(String(room.w));
 await page.getByLabel("Depth (m)").fill(String(room.d));
 await page.getByLabel("Height (m)").fill(String(room.h));
 await page.getByRole("checkbox",{name:"Generate a starter furniture layout"}).check();
 const [create,recompose]=await Promise.all([
   page.waitForResponse(r=>r.url()===api+"/projects"&&r.request().method()==="POST"),
   page.waitForResponse(r=>r.url().endsWith("/scene/recompose")&&r.request().method()==="POST"),
   page.getByRole("button",{name:"Create room and open editor"}).click(),
 ]);
 assert.equal(create.status(),201);
 const id=(await create.json()).id;
 assert.equal(recompose.status(),200,await recompose.text());
 const generated=(await recompose.json()).project.scene;
 assert(generated.items.length>0);assert.equal(generated.version,2);
 await page.waitForURL("**"+editorPath(id));
 await page.locator("canvas").waitFor();
 mark("04 Created measured room; concept unavailable",{conceptStatus:503,projectStatus:201});
 const recommendation = page.waitForResponse(r => r.url().startsWith(api + "/catalog/recommend?"));
 await page.getByTestId("mode-add").click();
 const ranked = await recommendation;
 assert.equal(ranked.status(), 200);
 assert((await ranked.json()).items.length > 0);
 mark("05 Generated starter layout and loaded backend recommendations",{items:generated.items.length,version:generated.version});
 await page.waitForTimeout(450); await screenshot(page,"starter-desktop");

 const session=await page.evaluate(()=>JSON.parse(localStorage.getItem("dormvibe.auth")).state);
 const headers={authorization:"Bearer "+session.tokens.accessToken};
 const req=(verb,suffix,data)=>context.request[verb](api+suffix,{headers,data});
 const createRef=await req("post","/projects",{name:"Input verification room",roomWidthM:room.w,roomDepthM:room.d,roomHeightM:room.h});
 assert.equal(createRef.status(),201);const ref=(await createRef.json()).id;
 const url="/projects/"+ref;
 const at=(id,catalogId,name,x,z)=>({id,catalogId,name,position:{x,y:0,z},rotationYRad:0,scale:1,locked:false});
 const fixture=[at("central-sofa","sofa-mauve","Mauve Sofa",0,0),at("near-rug","rug-round","Round Rug",-.5,.1),
   at("far-desk","desk-oak","Oak Desk",1,-1.35),at("left-chair","chair-black","Black Chair",-1.25,.95)];
 const seed=await req("post",url+"/scene/edits",{expectedVersion:1,ops:fixture.map(item=>({op:"ADD_ITEM",item}))});
 assert.equal(seed.status(),200,await seed.text());
 const initial=(await seed.json()).scene;
 const stored=async()=> (await (await req("get",url)).json()).scene;
 const sofa=scene=>scene.items.find(item=>item.id==="central-sofa");
 await page.goto(base+editorPath(ref));
 const canvas=page.locator("canvas");
 await canvas.waitFor();await page.waitForTimeout(400);
 assert((await canvas.boundingBox()).width>700);
 const perspective=await hash(canvas);
 await page.getByRole("button",{name:"Top view"}).click();
 await page.waitForTimeout(300);
 const top=await hash(canvas);assert.notEqual(top,perspective);
 await screenshot(page,"top-view");
 const box=await canvas.boundingBox();
 await page.mouse.move(box.x+box.width*.5,box.y+box.height*.5);
 await page.mouse.wheel(0,-260);
 await page.waitForTimeout(300);
 assert.notEqual(await hash(canvas),top);
 await page.getByRole("button",{name:"Reset Camera"}).click();
 await page.waitForTimeout(300);
 assert.equal(await hash(canvas),top);
 assert.deepEqual(await stored(),initial);
 await page.getByRole("button",{name:"Perspective"}).click();
 await page.waitForTimeout(300);
 assert.equal(await hash(canvas),perspective);
 mark("Camera presets, zoom and reset leave the scene version unchanged",initial.version);

 const hit=canvasPoint(await canvas.boundingBox(),[0,.70,0]);
 await page.mouse.click(hit.x,hit.y);
 const replacement=page.getByLabel("Replace With…");
 await replacement.waitFor();
 assert.equal(await replacement.inputValue(),"sofa-mauve");
 await page.waitForTimeout(220); assert.notEqual(await hash(canvas),perspective); await screenshot(page,"desktop-selected");

 async function edit(suffix,action,from=page) {
   const [response]=await Promise.all([
     from.waitForResponse(r=>r.url().endsWith(suffix)&&/POST|PUT/.test(r.request().method())),action(),
   ]);
   assert.equal(response.status(),200,await response.text());
   await from.getByRole("status").filter({hasText:/^Saved$/}).waitFor();
   const data=await response.json();
   return (data.project??data).scene;
 }
 let scene=await edit("/scene/edits",async()=>{
    await page.mouse.move(hit.x,hit.y);await page.mouse.down();
    await page.mouse.move(hit.x+58,hit.y+11,{steps:11});await page.mouse.up();
 });
 assert.notDeepEqual(sofa(scene).position,sofa(initial).position);
 mark("06 Canvas selection and real pointer drag",sofa(scene).position);

 scene=await edit("/scene/edits",()=>page.getByRole("button",{name:"Rotate Right 90°"}).click());
 assert.equal(sofa(scene).rotationYRad,Math.PI/2);
 const beforeReplace=sofa(scene);
 scene=await edit("/scene/edits",async()=>{
   await replacement.click();
   await page.keyboard.press("T");await page.keyboard.press("Enter");
 });
 assert.equal(sofa(scene).catalogId,"sofa-teal");
 assert.deepEqual(sofa(scene).position,beforeReplace.position);
 assert.equal(sofa(scene).rotationYRad,beforeReplace.rotationYRad);
 mark("07 Rotation and replacement retain the same selection",scene.version);

 scene=await edit("/scene/edits",()=>page.getByTestId("lock-toggle").click());
 assert.equal(sofa(scene).locked,true);assert(await replacement.isDisabled());
 assert.equal(await page.getByTestId("lock-toggle").getAttribute("aria-pressed"),"true");
 assert(await page.getByRole("button",{name:/Right \(\+X\)/}).isDisabled());
 const locked=structuredClone(scene);
 await page.getByTestId("mode-start").click();
 scene=await edit("/scene/recompose",()=>page.getByRole("button",{name:"Generate layout"}).click());
 assert.deepEqual(sofa(scene),sofa(locked));assert.equal(scene.version,locked.version+1);
 mark("08 Locked item survives recomposition",scene.version);
 const recomposed=scene;
 scene=await edit("/scene",()=>page.getByRole("button",{name:"Undo",exact:true}).click());
 assert.deepEqual(scene.items,locked.items);
 scene=await edit("/scene",()=>page.getByRole("button",{name:"Redo",exact:true}).click());
 assert.deepEqual(scene.items,recomposed.items);assert.equal(scene.version,recomposed.version+2);
 mark("09 Undo and redo persist successive versions",scene.version);

 await page.getByTestId("mode-edit").click();
 await page.route("**/scene/edits",route=>route.fulfill({status:503,contentType:"application/json",body:JSON.stringify({detail:"Synthetic save outage"})}),{times:1});
 await page.getByTestId("lock-toggle").click();
 await page.getByRole("alert").filter({hasText:"Synthetic save outage"}).waitFor();
 assert.deepEqual(await stored(),scene);
 await screenshot(page,"save-error");
 scene=await edit("/scene/edits",()=>page.getByTestId("lock-toggle").click());
 assert(!sofa(scene).locked);
 mark("10 Failed save kept the prior scene and manual retry saved",scene.version);

 const other=await req("post",url+"/scene/edits",{expectedVersion:scene.version,ops:[{op:"LOCK_ITEM",itemId:"central-sofa",locked:true}]});
 assert.equal(other.status(),200);
 const concurrency=(await other.json()).scene;
 await page.getByTestId("lock-toggle").click();
 await page.getByRole("status").filter({hasText:"Latest version loaded"}).waitFor();
 await screenshot(page,"scene-conflict");
 assert((await page.getByTestId("lock-toggle").innerText()).includes("Unlock"));
 assert.deepEqual(await stored(),concurrency);
 await page.reload();await canvas.waitFor();await page.getByTestId("mode-edit").click();
 await page.getByLabel("Selected furniture").selectOption("central-sofa");
 assert.equal(await replacement.inputValue(),"sofa-teal");
 assert((await page.getByTestId("lock-toggle").innerText()).includes("Unlock"));
 assert.deepEqual(await stored(),concurrency);
 mark("11 Conflict recovery and acknowledged state survive reload",concurrency.version);

 const downloadPromise=page.waitForEvent("download");
 await page.getByRole("button",{name:"Export PNG"}).click();
 const download=await downloadPromise;
 const png=await fs.readFile(await download.path());
 assert.equal(png.subarray(0,8).toString("hex"),"89504e470d0a1a0a");
 assert(png.length>10000);
 const exportPath = await artifact("stack-export.png"); if (exportPath) await download.saveAs(exportPath);
 mark("13 Actual canvas PNG download",{bytes:png.length});

 await page.getByRole("link",{name:"Shopping List"}).click();
 await page.getByRole("heading",{name:"Shopping List"}).waitFor();
 const catalog=await (await req("get","/catalog/products")).json();
 const counts={};for(const item of concurrency.items)counts[item.catalogId]=(counts[item.catalogId]||0)+1;
 const purchases=page.locator(".dv-shopping-items li");
 await purchases.first().waitFor();
 assert.equal(await purchases.count(),Object.keys(counts).length);
 for(const [productId,count] of Object.entries(counts)){
   const product=catalog.items.find(p=>p.id===productId);
   assert.equal(await purchases.filter({hasText:product.name}).locator(".dv-line-details strong").innerText(),product.name+(count>1?" × "+count:""));
 }
 await screenshot(page,"shopping");
 mark("12 Shopping list matches stored counts",{rows:await purchases.count()});
 assert.deepEqual(outbound, []);
 assert.deepEqual(errors, []);
});
