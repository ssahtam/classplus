import { NextRequest, NextResponse } from "next/server";
import {
  calculateIOC,
  calculateMCAnalysis,
  calculateSubjectiveAnalysis,
  calculateSurveyAnalysis,
  IocItemInput,
  MCStudentResponse,
  SubjectiveStudentScore,
  SurveyRespondent,
} from "@/lib/edurtap-engine";

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { moduleType } = body as {
      moduleType: "ioc" | "mc" | "essay" | "questionnaire";
    };

    if (moduleType === "ioc") {
      const {
        title = "แบบประเมินความสอดคล้อง IOC",
        items = [],
        expertCount = 3,
      } = body as {
        title?: string;
        items: IocItemInput[];
        expertCount?: number;
      };
      const result = calculateIOC(title, items, expertCount);
      return NextResponse.json({ ok: true, moduleType: "ioc", result });
    }

    if (moduleType === "mc") {
      const {
        title = "แบบทดสอบปรนัย",
        answerKey = [],
        responses = [],
        choiceCount = 4,
        groupRatio = 0.27,
        cutOffScore,
        scoringMode = "choice",
        selectedQuestions,
      } = body as {
        title?: string;
        answerKey: number[];
        responses: MCStudentResponse[];
        choiceCount?: number;
        groupRatio?: number;
        cutOffScore?: number;
        scoringMode?: "choice" | "binary";
        selectedQuestions?: number[];
      };
      const result = calculateMCAnalysis({
        title,
        answerKey,
        responses,
        choiceCount,
        groupRatio,
        cutOffScore,
        scoringMode,
        selectedQuestions,
      });
      return NextResponse.json({ ok: true, moduleType: "mc", result });
    }

    if (moduleType === "essay") {
      const {
        title = "แบบทดสอบอัตนัย",
        maxScores = [],
        responses = [],
        groupRatio = 0.27,
        selectedQuestions,
      } = body as {
        title?: string;
        maxScores: number[];
        responses: SubjectiveStudentScore[];
        groupRatio?: number;
        selectedQuestions?: number[];
      };
      const result = calculateSubjectiveAnalysis({
        title,
        maxScores,
        responses,
        groupRatio,
        selectedQuestions,
      });
      return NextResponse.json({ ok: true, moduleType: "essay", result });
    }

    if (moduleType === "questionnaire") {
      const {
        title = "แบบสอบถาม",
        questionTexts = [],
        responses = [],
        scalePoints = 5,
        selectedQuestions,
      } = body as {
        title?: string;
        questionTexts?: string[];
        responses: SurveyRespondent[];
        scalePoints?: number;
        selectedQuestions?: number[];
      };
      const result = calculateSurveyAnalysis({
        title,
        questionTexts,
        responses,
        scalePoints,
        selectedQuestions,
      });
      return NextResponse.json({ ok: true, moduleType: "questionnaire", result });
    }

    return NextResponse.json(
      { ok: false, error: "กรุณาระบุ moduleType ให้ถูกต้อง (ioc | mc | essay | questionnaire)" },
      { status: 400 }
    );
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "เกิดข้อผิดพลาดในการคำนวณสถิติ";
    return NextResponse.json({ ok: false, error: message }, { status: 500 });
  }
}
