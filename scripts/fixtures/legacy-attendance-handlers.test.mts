// Runs the actual component handlers, without rendering. Only UI/API/storage boundaries are simulated.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import vm from "node:vm";
import ts from "typescript";

function handler(file: string, name: string, context: Record<string, unknown>) {
  const source = fs.readFileSync(file, "utf8");
  const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  let expression: string | undefined;
  function visit(node: ts.Node) {
    if (ts.isVariableDeclaration(node) && node.name.getText(ast) === name && node.initializer) expression = node.initializer.getText(ast);
    if (name === "activity-tab-click" && ts.isJsxAttribute(node) && node.name.getText(ast) === "onClick" && node.parent.properties.some((p) => ts.isJsxAttribute(p) && p.name.getText(ast) === "data-activity-tab") && node.initializer && ts.isJsxExpression(node.initializer) && node.initializer.expression) expression = node.initializer.expression.getText(ast);
    ts.forEachChild(node, visit);
  }
  visit(ast);
  assert.ok(expression, `production handler ${name} exists`);
  const code = ts.transpileModule(`const execute = ${expression};`, { compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS } }).outputText;
  return vm.runInNewContext(`${code}\nexecute;`, context) as (...args: unknown[]) => Promise<void> | void;
}

test("clicking the selected activity again must not insert duplicate browser history", () => {
  const visited: string[] = [];
  handler("src/components/routine-check/DailyCheckWorkspace.tsx", "activity-tab-click", {
    requestedActivity: "default:teeth", e: { activity: { id: "default:teeth" } }, roomId: "r", date: "2026-11-09",
    dailyUrl: () => "same-activity", window: { location: { href: "same-activity" }, history: { state: {}, pushState: (_state: unknown, _title: string, href: string) => visited.push(href) } },
  })();
  assert.deepEqual(visited, [], "Back must return to the previous distinct activity/day/room");
});

test("the first activity selection keeps Back pointing to the page that opened the recorder", () => {
  const replaced: string[] = [];
  handler("src/components/routine-check/DailyCheckWorkspace.tsx", "activity-tab-click", {
    requestedActivity: null, e: { activity: { id: "default:class" } }, roomId: "r", date: "2026-11-09",
    dailyUrl: () => "selected-activity",
    window: { location: { href: "recorder" }, history: {
      state: {}, replaceState: (_state: unknown, _title: string, href: string) => replaced.push(href),
    } },
  })();
  assert.deepEqual(replaced, ["selected-activity"]);
});

function fixture() {
  const routines = { s1: { milk: false, teeth: false, lunch: false, saving: true, cleaning: true }, s2: { milk: true, teeth: false, lunch: true } };
  const assembly = { s1: { assembly: "absent" }, s2: { assembly: "leave" } };
  const writes: string[] = [];
  const attendance: unknown[][] = [];
  const context = {
    autoRecordEnabled: true, activeClass: { id: "demo-room-1", isHomeroom: true }, attendanceDate: "2026-11-09", students: [{ id: "s1" }, { id: "s2" }],
    sound: { playStarChime() {} }, setBouncingStudentId() {}, setTimeout() {}, setFloatingStars() {}, showAttendanceNotice() {},
    setDailyRoutines: (fn: (value: typeof routines) => unknown) => fn(routines),
    setClassroomAssessments: (fn: (value: typeof assembly) => unknown) => fn(assembly),
    localStorage: { setItem(key: string) { writes.push(key); } },
    handleUpdateAttendance: async (...args: unknown[]) => { attendance.push(args); },
    saveAttendanceRecord: async () => true,
    attendanceTarget: { current: "same day" },
    handleMarkAllPresent: async () => { attendance.push(["all", "present"]); },
  };
  return { context, writes, attendance, routines, assembly };
}

test("a failed dated save cannot mark the student card or store a leave subtype", async () => {
  const f = fixture();
  f.context.saveAttendanceRecord = async () => false;
  await handler("src/app/dashboard/classroom/page.tsx", "handleUpdateAttendanceForDate", f.context)("s1", "leave", "ลากิจ");
  assert.deepEqual(f.attendance, []);
  assert.deepEqual(f.writes, []);
});

test("an earlier day's save finishing after a date change leaves the new card alone", async () => {
  const f = fixture();
  f.context.saveAttendanceRecord = async () => {
    f.context.attendanceTarget.current = "next day";
    return true;
  };
  await handler("src/app/dashboard/classroom/page.tsx", "handleUpdateAttendanceForDate", f.context)("s1", "absent");
  assert.deepEqual(f.attendance, []);
  assert.deepEqual(f.writes, []);
});

for (const status of ["present", "late", "absent", "leave"]) {
  test(`legacy ${status}: attendance never writes routine or assembly results`, async () => {
    const f = fixture();
    const before = JSON.stringify([f.routines, f.assembly]);
    await handler("src/app/dashboard/classroom/page.tsx", "handleUpdateAttendanceForDate", f.context)("s1", status);
    assert.equal(f.attendance.length, 1);
    assert.deepEqual(f.writes, [], "no automatic cross-activity writes");
    assert.equal(JSON.stringify([f.routines, f.assembly]), before);
  });
}

test("legacy mark-all-present never writes routines or assembly", async () => {
  const f = fixture();
  await handler("src/app/dashboard/classroom/page.tsx", "handleMarkAllPresentForDate", f.context)();
  assert.equal(f.attendance.length, 1);
  assert.deepEqual(f.writes, []);
});

for (const bulk of [false, true]) {
  test(`QR ${bulk ? "bulk" : "individual"}: scanner requests attendance only and never claims routines done`, () => {
    const calls: unknown[][] = [];
    let recent: Array<{ autoRoutineDone?: boolean }> = [];
    const context = {
      autoRecordEnabled: true, scanModeStatus: "present", students: [{ id: "s1", name: "SYN", number: 1, avatar: "" }],
      useCallback: (fn: unknown) => fn,
      onScanStudent: (...args: unknown[]) => calls.push(args),
      sound: { playStar() {}, playWin() {} }, setLastScannedStudent() {},
      setRecentScans: (value: typeof recent | ((prev: typeof recent) => typeof recent)) => { recent = typeof value === "function" ? value(recent) : value; },
    };
    handler("src/features/classroom/components/QrAttendanceModal.tsx", bulk ? "handleScanAllPresent" : "triggerStudentScan", context)(...(bulk ? [] : [context.students[0]]));
    assert.equal(calls.length, 1);
    assert.notEqual(calls[0][2], true, "QR must not request implicit routines");
    assert.ok(recent.every((entry) => entry.autoRoutineDone !== true), "QR must not report inferred routines as saved");
  });
}
