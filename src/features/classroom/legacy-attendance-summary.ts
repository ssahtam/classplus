type SummaryStudent = { id: string; number: number; name: string };

export function legacyAttendanceSummary(
  students: readonly SummaryStudent[],
  statusFor: (id: string) => string | null | undefined,
  title: string,
  date: string,
  context: string[] = [],
) {
  const groups: Record<"present" | "late" | "leave" | "absent" | "unchecked", SummaryStudent[]> = {
    present: [], late: [], leave: [], absent: [], unchecked: [],
  };
  for (const student of students) {
    const status = statusFor(student.id);
    const group = status === "present" || status === "late" || status === "leave" || status === "absent" ? status : "unchecked";
    groups[group].push(student);
  }
  const list = (label: string, rows: SummaryStudent[]) =>
    rows.length ? `${label} (${rows.length} คน): ${rows.map(s => `เลขที่ ${s.number} ${s.name}`).join(", ")}` : `${label}: 0 คน`;
  const percentage = students.length ? (100 * groups.present.length / students.length).toFixed(1) : "0.0";
  return [
    `${title} (ตารางเดิม)`, `📅 ประจำวันที่: ${date}`, ...context,
    `👥 ยอดนักเรียนทั้งหมด: ${students.length} คน`, `✅ มา: ${groups.present.length} คน (${percentage}% ของรายชื่อ)`,
    list("⏰ มาสาย", groups.late), list("📝 ลา", groups.leave), list("❌ ขาด", groups.absent),
    `ยังไม่เช็ค: ${groups.unchecked.length} คน`,
  ].join("\n");
}
