// 📌 หน้าที่: Type Definitions สำหรับระบบนักเรียนออนไลน์ Teacher Hub (Student Interactive Portal)

export interface StudentSession {
  roomId: string;
  roomPin: string;
  roomName: string;
  subjectName: string;
  teacherName: string;
  studentId: string;
  studentNumber: number;
  studentName: string;
  studentAvatar: string;
  stars: number;
  stampsCollected: number;
  streakCount: number;
  joinedAt: string;
}

export type ClassroomMode = "teaching" | "wheel" | "quiz" | "homework" | "battle" | "idle";

export interface ClassroomLiveStatus {
  mode: ClassroomMode;
  title: string;
  subtitle: string;
  activeQuestion?: QuizQuestion;
  isWheelSpinning?: boolean;
  wheelWinnerName?: string;
  teacherBroadcastMessage?: string;
}

export interface QuizOption {
  key: "A" | "B" | "C" | "D";
  text: string;
}

export interface QuizQuestion {
  id: string;
  title: string;
  category: string;
  timeLimit: number; // in seconds
  options: QuizOption[];
  correctKey: "A" | "B" | "C" | "D";
  explanation: string;
  pointsAwarded: number;
}

export interface MilestoneReward {
  slot: number;
  title: string;
  icon: string;
  description: string;
  rewardType: "snack" | "stationery" | "privilege" | "trophy";
}

export interface HomeworkTask {
  id: string;
  title: string;
  subject: string;
  description: string;
  dueTime: string;
  maxScore: number;
  status: "not_submitted" | "submitted" | "graded";
  submittedAt?: string;
  submittedImage?: string;
  studentNote?: string;
  scoreAwarded?: number;
  teacherFeedback?: string;
}
