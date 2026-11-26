// Bundle the panel with esbuild scripts/fixtures/homework-publication-panel.tsx --bundle --jsx=automatic --outfile=output/publication-panel.js
// Run with node scripts/verify_homework_publication.mts. Playwright intercepts every browser request.
import assert from "node:assert/strict";
import { chromium } from "playwright";

const browser = await chromium.launch();
try {
  const page = await browser.newPage();
  const receipt = "2026-11-19T10:00:00Z";
  let grade: {version:number; score:number; maxScore:number; feedback:string; receipt:string} | null = null;
  let failNextRead = false, writes = 0;
  let taskVersion = 1, withdrawn = false;
  let roomPin: string | null = "001234";
  const errors: string[] = [];
  page.on("pageerror", e => errors.push(e.message));
  await page.route("**/*", async route => {
    const url = new URL(route.request().url());
    if (url.origin !== "http://localhost") return route.abort();
    if (url.pathname === "/panel") return route.fulfill({contentType:"text/html", body:'<main></main><script src="/panel.js"></script>'});
    if (url.pathname === "/panel.js") return route.fulfill({path:"output/publication-panel.js",contentType:"text/javascript"});
    if (url.pathname !== "/api/student/homework/publication") return route.abort();
    if (route.request().method() === "PUT") {
      writes++;
      const body = route.request().postDataJSON();
      assert.deepEqual([body.student,body.receipt,body.gradeVersion,body.score], ["one",receipt,0,0]);
      // First write commits, but the following read fails. The second scenario returns a mismatching read.
      grade = {version:1, receipt, score:writes === 2 ? 4 : 0, feedback:body.feedback, maxScore:10};
      failNextRead = writes === 1;
      return route.fulfill({json:{version:1}});
    }
    if (route.request().method() === "PATCH" || route.request().method() === "POST") {
      assert.equal(route.request().postDataJSON().expected,taskVersion);
      withdrawn = route.request().method() === "PATCH";
      taskVersion++;
      failNextRead = withdrawn;
      return route.fulfill({json:{version:taskVersion}});
    }
    if (failNextRead) {
      failNextRead=false;
      return route.fulfill({status:503,json:{}});
    }
    return route.fulfill({json:{enabled:true,pin:roomPin,publication:{
      title:"SYN โจทย์", instructions:"SYN คำถาม", date:"2027-01-05", time:"16:00", maxScore:10,
      version:taskVersion, withdrawn, answers:[{studentId:"one", name:"SYN หนึ่ง", number:1,
        answer:"SYN คำตอบ", receivedAt:receipt, status:"on_time", grade}]
    }}});
  });
  const send = page.getByRole("button",{name:"คืน 0 / 10 คะแนนให้ SYN หนึ่ง"});
  const summary = page.getByText("คำตอบและการคืนคะแนน (1)",{exact:true});
  const success = page.getByText("คืนคะแนนให้ SYN หนึ่ง แล้ว",{exact:true});
  async function open() { await page.goto("http://localhost/panel"); await summary.click(); }
  await open();
  await send.click();
  await page.getByText("อ่านฉบับที่เผยแพร่ไม่ได้ กรุณาโหลดอีกครั้ง").waitFor();
  assert.equal(await success.count(),0);
  assert.equal(await send.count(),0);
  await page.getByRole("button",{name:"โหลดฉบับล่าสุด"}).click();
  await summary.click();
  await page.getByText("คืนแล้ว 0 / 10 คะแนน · SYN ตรวจแล้ว").waitFor();
  assert.equal(writes,1);
  grade=null;
  await open();
  await send.click();
  await page.getByText(/ผลล่าสุดไม่ตรงกับคะแนนที่ส่ง/).waitFor();
  assert.equal(await success.count(),0);
  grade=null;
  await open();
  await send.click();
  await success.waitFor();
  assert.equal(writes,3);
  page.once("dialog",dialog=>dialog.accept());
  await page.getByRole("button",{name:"ถอนงานจากห้องนักเรียน"}).click();
  await page.getByText("อ่านฉบับที่เผยแพร่ไม่ได้ กรุณาโหลดอีกครั้ง").waitFor();
  assert.equal(await page.getByText("ถอนงานแล้ว",{exact:true}).count(),0);
  await page.getByRole("button",{name:"โหลดฉบับล่าสุด"}).click();
  await page.getByText("ถอนงานแล้ว · คำตอบเดิมยังอยู่").waitFor();
  await page.getByRole("button",{name:"เผยแพร่งานนี้อีกครั้ง"}).click();
  await page.getByText("เผยแพร่แล้ว",{exact:true}).waitFor();
  assert.equal(taskVersion,3);
  const link = page.getByRole("link",{name:"เปิดลิงก์งานสำหรับนักเรียน"});
  const linkFor = (pin:string | null) => "/student/homework?task=task&room=synthetic-room" + (pin ? "&pin="+pin : "");
  assert.equal(await link.getAttribute("href"),linkFor(roomPin));
  await page.context().grantPermissions(["clipboard-read","clipboard-write"],{origin:"http://localhost"});
  await page.getByRole("button",{name:"คัดลอกลิงก์ให้นักเรียน"}).click();
  await page.getByText("คัดลอกลิงก์แล้ว",{exact:true}).waitFor();
  assert.equal(await page.evaluate(()=>navigator.clipboard.readText()),"http://localhost"+linkFor(roomPin));
  for (const pin of ["0456", null, "invalid"]) {
    roomPin=pin;
    await page.getByRole("button",{name:"โหลดฉบับล่าสุด"}).click();
    await page.waitForFunction(expected=>document.querySelector("a")?.getAttribute("href")===expected,
      linkFor(pin==="invalid" ? null : pin));
  }
  assert.deepEqual(errors,[]);
  console.log("PASS confirmed zero, failed read after write, reload without resending, changed grade");
} finally { await browser.close(); }
