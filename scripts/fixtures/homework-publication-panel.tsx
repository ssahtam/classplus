import { createRoot } from "react-dom/client";
import { HomeworkPublication } from "../../src/components/student/HomeworkPublication";

const content = {title:"SYN โจทย์", instructions:"SYN คำถาม", date:"2027-01-05", time:"16:00", maxScore:10};
const marks = {one:{score:0, feedback:"SYN ตรวจแล้ว", submittedAt:"2026-11-19T10:00:00Z"}};
createRoot(document.querySelector("main")!).render(
  <HomeworkPublication room="synthetic-room" id="task" content={content} marks={marks}
    onAnswers={() => {}} onDeleteDraft={() => {}} />
);
