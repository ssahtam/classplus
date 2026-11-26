export type TeamId = 'red' | 'blue';

export type CharacterPose = 'straining' | 'pulling' | 'dizzy' | 'victory' | 'defeat';

export type GamePhase = 'title' | 'playing' | 'paused' | 'gameover';

export interface QuizQuestion {
  id: string;
  question: string;
  choices: [string, string, string, string];
  correctIndex: number; // 0 = A, 1 = B, 2 = C, 3 = D
  explanation?: string;
}

export interface QuestionPack {
  id: string;
  title: string;
  subtitle: string;
  accentColor: string;
  questions: QuizQuestion[];
}

export interface TeamState {
  id: TeamId;
  name: string;
  subName: string;
  score: number;
  correctCount: number;
  wrongCount: number;
  streak: number;
  maxStreak: number;
  pose: CharacterPose;
  poseTimer: number; // seconds remaining for special pose (pulling / dizzy)
  lastActionLabel: string;
}

export interface TugGameState {
  phase: GamePhase;
  flagPosition: number; // 0 to 100, starts at 50 (center). Red goal <= 5, Blue goal >= 95.
  pullStepPercent: number; // 15% per correct answer
  redGoalLine: number; // 5%
  blueGoalLine: number; // 95%
  activeTeamTurn: TeamId; // For single-click A/B/C/D classroom button convenience
  winner: TeamId | null;
  packId: string;
  questionIndex: number;
  roundNumber: number;
  elapsedSeconds: number;
  redTeam: TeamState;
  blueTeam: TeamState;
  lastFeedback: {
    team: TeamId;
    correct: boolean;
    choiceIndex: number;
    deltaPercent: number;
    message: string;
    timestamp: number;
  } | null;
}

export const FLAG_START_PERCENT = 50;
export const FLAG_PULL_STEP_PERCENT = 15;
export const RED_GOAL_PERCENT = 5;
export const BLUE_GOAL_PERCENT = 95;

export const INITIAL_QUESTION_PACKS: QuestionPack[] = [
  {
    id: 'math-speed',
    title: 'คิดเลขเร็วประถม',
    subtitle: 'บวก ลบ คูณ หาร ไวปานสายฟ้า!',
    accentColor: '#EF4444',
    questions: [
      {
        id: 'm1',
        question: 'น้องเอมีขนม 24 กล่อง แบ่งให้เพื่อน 4 คนเท่าๆ กัน ได้คนละกี่กล่อง?',
        choices: ['4 กล่อง', '6 กล่อง', '8 กล่อง', '12 กล่อง'],
        correctIndex: 1,
        explanation: '24 ÷ 4 = 6 กล่อง'
      },
      {
        id: 'm2',
        question: '45 + 38 มีค่าเท่ากับข้อใด?',
        choices: ['73', '82', '83', '93'],
        correctIndex: 2,
        explanation: '45 + 38 = 83'
      },
      {
        id: 'm3',
        question: '7 × 8 มีค่าเท่ากับเท่าไร?',
        choices: ['54', '56', '58', '64'],
        correctIndex: 1,
        explanation: '7 × 8 = 56'
      },
      {
        id: 'm4',
        question: 'มีเงิน 100 บาท ซื้อสมุดวาดเขียนราคา 35 บาท จะได้รับเงินทอนกี่บาท?',
        choices: ['55 บาท', '60 บาท', '65 บาท', '75 บาท'],
        correctIndex: 2,
        explanation: '100 - 35 = 65 บาท'
      },
      {
        id: 'm5',
        question: '12 × 9 มีค่าเท่ากับข้อใด?',
        choices: ['98', '106', '108', '112'],
        correctIndex: 2,
        explanation: '12 × 9 = 108'
      },
      {
        id: 'm6',
        question: 'รูปสี่เหลี่ยมจัตุรัสที่มีความยาวด้านละ 6 ซม. จะมีความยาวรอบรูปกี่ ซม.?',
        choices: ['18 ซม.', '24 ซม.', '30 ซม.', '36 ซม.'],
        correctIndex: 1,
        explanation: 'ความยาวรอบรูป = 4 × 6 = 24 ซม.'
      },
      {
        id: 'm7',
        question: '(15 + 5) × 3 มีค่าเท่ากับเท่าไร?',
        choices: ['30', '45', '60', '75'],
        correctIndex: 2,
        explanation: '20 × 3 = 60'
      },
      {
        id: 'm8',
        question: 'ครึ่งหนึ่งของ 150 บวกกับ 25 มีค่าเท่าไร?',
        choices: ['90', '100', '105', '125'],
        correctIndex: 1,
        explanation: '75 + 25 = 100'
      }
    ]
  },
  {
    id: 'thai-proverbs',
    title: 'สุภาษิตไทยคำพังเพย',
    subtitle: 'สำนวนไทยแสนสนุก คู่ห้องเรียน',
    accentColor: '#F59E0B',
    questions: [
      {
        id: 't1',
        question: 'สำนวน "น้ำขึ้นให้รีบ..." ควรเติมคำใดลงในช่องว่าง?',
        choices: ['พาย', 'ตัก', 'ว่าย', 'ดื่ม'],
        correctIndex: 1,
        explanation: 'น้ำขึ้นให้รีบตัก หมายถึง เมื่อมีโอกาสดีควรรีบคว้าไว้'
      },
      {
        id: 't2',
        question: '"เข็นครกขึ้นภูเขา" มีความหมายตรงกับข้อใด?',
        choices: ['ทำงานที่ง่ายมาก', 'ทำงานที่ยากลำบากเกินกำลัง', 'ออกกำลังกายตอนเช้า', 'ช่วยกันทำงานเป็นทีม'],
        correctIndex: 1,
        explanation: 'เข็นครกขึ้นภูเขา หมายถึง ทำงานที่ยากลำบากอย่างยิ่งและต้องใช้ความพยายามสูง'
      },
      {
        id: 't3',
        question: 'สำนวนใดหมายถึง "พูดไม่ตรงกัน หรือไปคนละเรื่องเดียวกัน"?',
        choices: ['ไก่เห็นตีนงู', 'ไปไหนมา สามวาสองศอก', 'จับปูใส่กระด้ง', 'สีซอให้ควายฟัง'],
        correctIndex: 1,
        explanation: 'ไปไหนมา สามวาสองศอก หมายถึง ถามอย่างหนึ่งแต่ตอบอีกอย่างหนึ่ง'
      },
      {
        id: 't4',
        question: 'การดูแลเด็กอนุบาลซนๆ ให้อยู่นิ่งๆ เปรียบได้กับสำนวนใด?',
        choices: ['จับปูใส่กระด้ง', 'ขี่ช้างจับตั๊กแตน', 'คลุมถุงชน', 'กบในกะลาครอบ'],
        correctIndex: 0,
        explanation: 'จับปูใส่กระด้ง หมายถึง การคุมเด็กเล็กๆ ให้อยู่นิ่งทำได้ยาก'
      },
      {
        id: 't5',
        question: '"เห็นช้างขี้ ขี้ตามช้าง" สอนเรื่องใด?',
        choices: ['ให้รักสัตว์ป่า', 'อย่าทำเลียนแบบคนมียศหรือคนรวยเกินฐานะตน', 'ให้มีความขยันอดทน', 'ให้ช่วยเหลือเพื่อน'],
        correctIndex: 1,
        explanation: 'หมายถึง การทำเลียนแบบคนใหญ่คนโตหรือคนมั่งมีทั้งที่ตนเองไม่มีกำลังทรัพย์พอ'
      },
      {
        id: 't6',
        question: 'สำนวน "ช้าๆ ได้พร้า..." คำที่หายไปคือข้อใด?',
        choices: ['สองเล่มงาม', 'เล่มใหญ่', 'คมกริบ', 'ด้ามทอง'],
        correctIndex: 0,
        explanation: 'ช้าๆ ได้พร้าสองเล่มงาม หมายถึง ค่อยๆ คิดค่อยๆ ทำอย่างรอบคอบจะได้ผลงานดี'
      },
      {
        id: 't7',
        question: '"กบในกะลาครอบ" หมายถึงคนลักษณะใด?',
        choices: ['คนชอบอยู่บ้าน', 'คนมีความรู้น้อยแต่สำคัญตนว่ารู้มาก', 'คนประหยัดอดออม', 'คนว่ายน้ำเก่ง'],
        correctIndex: 1,
        explanation: 'กบในกะลาครอบ หมายถึง ผู้มีความรู้หรือประสบการณ์น้อยแต่คิดว่ารู้มาก'
      },
      {
        id: 't8',
        question: 'สำนวนใดหมายถึง "ลงทุนมากแต่ได้ผลตอบแทนน้อยนิด"?',
        choices: ['ขี่ช้างจับตั๊กแตน', 'ตำน้ำพริกละลายแม่น้ำ', 'ตักน้ำรดหัวตอ', 'ขว้างงูไม่พ้นคอ'],
        correctIndex: 0,
        explanation: 'ขี่ช้างจับตั๊กแตน หมายถึง ลงทุนลงแรงมากแต่ได้ผลลัพธ์เล็กน้อย'
      }
    ]
  },
  {
    id: 'english-daily',
    title: 'ภาษาอังกฤษรอบตัว',
    subtitle: 'Vocabulary & Conversation พิชิตศัพท์ใกล้ตัว',
    accentColor: '#2563EB',
    questions: [
      {
        id: 'e1',
        question: 'What is the opposite word of "HEAVY" (หนัก)?',
        choices: ['Light (เบา)', 'Fast (เร็ว)', 'Tall (สูง)', 'Loud (ดัง)'],
        correctIndex: 0,
        explanation: 'Light แปลว่า เบา ซึ่งเป็นคำตรงข้ามของ Heavy (หนัก)'
      },
      {
        id: 'e2',
        question: 'Which animal has a very long trunk (งวงยาว)?',
        choices: ['Giraffe', 'Elephant', 'Monkey', 'Hippo'],
        correctIndex: 1,
        explanation: 'Elephant (ช้าง) มีงวงยาว (Long trunk)'
      },
      {
        id: 'e3',
        question: 'เมื่อเพื่อนช่วยหยิบยางลบให้ เราควรพูดว่าอย่างไร?',
        choices: ['Excuse me', 'Thank you very much!', 'Good night', 'See you tomorrow'],
        correctIndex: 1,
        explanation: 'Thank you very much! ใช้กล่าวขอบคุณเมื่อได้รับความช่วยเหลือ'
      },
      {
        id: 'e4',
        question: 'คำว่า "Kindergarten" มีความหมายตรงกับข้อใด?',
        choices: ['สนามเด็กเล่น', 'โรงเรียนอนุบาล', 'ห้องสมุด', 'โรงอาหาร'],
        correctIndex: 1,
        explanation: 'Kindergarten แปลว่า โรงเรียนอนุบาล'
      },
      {
        id: 'e5',
        question: 'She _____ breakfast at 7 o\'clock every morning.',
        choices: ['eat', 'eats', 'eating', 'ate'],
        correctIndex: 1,
        explanation: 'ประธานเอกพจน์ (She) กับเหตุการณ์ประจำ (every morning) ใช้กริยาเติม -s (eats)'
      },
      {
        id: 'e6',
        question: 'ข้อใดคือสีของ "Sunflower" (ดอกทานตะวัน)?',
        choices: ['Purple', 'Yellow', 'Silver', 'Blue'],
        correctIndex: 1,
        explanation: 'Sunflower มีสีเหลือง (Yellow)'
      },
      {
        id: 'e7',
        question: 'Where do you go to borrow books at school?',
        choices: ['Canteen', 'Library', 'Gymnasium', 'Restroom'],
        correctIndex: 1,
        explanation: 'Library คือ ห้องสมุดสำหรับยืมหนังสือ'
      },
      {
        id: 'e8',
        question: 'How many days are there in a week?',
        choices: ['Five days', 'Seven days', 'Ten days', 'Twelve days'],
        correctIndex: 1,
        explanation: 'ใน 1 สัปดาห์มี 7 วัน (Seven days)'
      }
    ]
  },
  {
    id: 'science-fun',
    title: 'วิทยาศาสตร์น่ารู้',
    subtitle: 'สำรวจโลกวิทย์สุดมหัศจรรย์กับเพื่อน ๆ',
    accentColor: '#10B981',
    questions: [
      {
        id: 's1',
        question: 'พืชใช้ก๊าซชนิดใดในกระบวนการสังเคราะห์ด้วยแสง (สร้างอาหาร)?',
        choices: ['ออกซิเจน', 'คาร์บอนไดออกไซด์', 'ไนโตรเจน', 'ฮีเลียม'],
        correctIndex: 1,
        explanation: 'พืชดูดก๊าซคาร์บอนไดออกไซด์มาใช้สร้างอาหารและคายก๊าซออกซิเจน'
      },
      {
        id: 's2',
        question: 'ดาวเคราะห์ดวงใดในระบบสุริยะที่ได้ชื่อว่าเป็น "ดาวเคราะห์สีแดง"?',
        choices: ['ดาวพุธ', 'ดาวอังคาร (Mars)', 'ดาวพฤหัสบดี', 'ดาวเสาร์'],
        correctIndex: 1,
        explanation: 'ดาวอังคาร (Mars) มีพื้นผิวเต็มไปด้วยสนิมเหล็กจึงเห็นเป็นสีแดง'
      },
      {
        id: 's3',
        question: 'น้ำบริสุทธิ์เดือดกลายเป็นไอที่อุณหภูมิกี่องศาเซลเซียส (ที่ความดันปกติ)?',
        choices: ['0 °C', '50 °C', '100 °C', '150 °C'],
        correctIndex: 2,
        explanation: 'จุดเดือดของน้ำบริสุทธิ์คือ 100 องศาเซลเซียส'
      },
      {
        id: 's4',
        question: 'การออกแรงดึงเชือกในกีฬาชักเย่อ แรงดึงมีทิศทางอย่างไร?',
        choices: ['พุ่งออกจากตัวผู้ดึง', 'พุ่งเข้าหาตัวผู้ดึง', 'พุ่งขึ้นสู่ท้องฟ้า', 'พุ่งลงสู่พื้นดิน'],
        correctIndex: 1,
        explanation: 'แรงดึงเชือกของแต่ละทีมจะมีทิศทางเข้าหาฝั่งของทีมตนเอง'
      },
      {
        id: 's5',
        question: 'สัตว์ในข้อใดเป็น "สัตว์เลี้ยงลูกด้วยน้ำนม" (Mammal)?',
        choices: ['ปลาฉลาม', 'วาฬสีน้ำเงิน', 'นกเพนกวิน', 'กบภูเขา'],
        correctIndex: 1,
        explanation: 'วาฬสีน้ำเงินหายใจด้วยปอดและเป็นสัตว์เลี้ยงลูกด้วยน้ำนม'
      },
      {
        id: 's6',
        question: 'อวัยวะใดในร่างกายมนุษย์ทำหน้าที่สูบฉีดเลือดไปเลี้ยงส่วนต่างๆ?',
        choices: ['ปอด', 'หัวใจ', 'กระเพาะอาหาร', 'ตับ'],
        correctIndex: 1,
        explanation: 'หัวใจทำหน้าที่สูบฉีดเลือดไปทั่วร่างกาย'
      },
      {
        id: 's7',
        question: 'รุ้งกินน้ำเกิดจากการที่แสงอาทิตย์ตกกระทบกับสิ่งใดในอากาศ?',
        choices: ['ฝุ่นควัน', 'ละอองน้ำในอากาศ', 'ใบไม้สีเขียว', 'ก้อนหิน'],
        correctIndex: 1,
        explanation: 'แสงอาทิตย์เกิดการหักเหและสะท้อนกลับในละอองน้ำหลังฝนตกกลายเป็นรุ้งกินน้ำ'
      },
      {
        id: 's8',
        question: 'วัตถุชนิดใดที่แม่เหล็กสามารถดึงดูดติดได้?',
        choices: ['ยางลบดินสอ', 'ตะปูเหล็ก', 'แก้วพลาสติก', 'ไม้บรรทัดไม้'],
        correctIndex: 1,
        explanation: 'แม่เหล็กสามารถดึงดูดสารแม่เหล็ก เช่น เหล็ก นิกเกิล โคบอลต์'
      }
    ]
  }
];

export const DEFAULT_RED_TEAM_NAME = 'ทีมแดง';
export const DEFAULT_BLUE_TEAM_NAME = 'ทีมฟ้า';

export function createInitialGameState(
  packId = INITIAL_QUESTION_PACKS[0].id,
  redTeamName = DEFAULT_RED_TEAM_NAME,
  blueTeamName = DEFAULT_BLUE_TEAM_NAME
): TugGameState {
  const resolvedRedName = redTeamName.trim() || DEFAULT_RED_TEAM_NAME;
  const resolvedBlueName = blueTeamName.trim() || DEFAULT_BLUE_TEAM_NAME;

  return {
    phase: 'title',
    flagPosition: FLAG_START_PERCENT,
    pullStepPercent: FLAG_PULL_STEP_PERCENT,
    redGoalLine: RED_GOAL_PERCENT,
    blueGoalLine: BLUE_GOAL_PERCENT,
    activeTeamTurn: 'red',
    winner: null,
    packId,
    questionIndex: 0,
    roundNumber: 1,
    elapsedSeconds: 0,
    redTeam: {
      id: 'red',
      name: resolvedRedName,
      subName: 'แก๊งทานตะวัน (Sunflower)',
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      streak: 0,
      maxStreak: 0,
      pose: 'straining',
      poseTimer: 0,
      lastActionLabel: 'พร้อมดึงเชือก!'
    },
    blueTeam: {
      id: 'blue',
      name: resolvedBlueName,
      subName: 'แก๊งกุหลาบ (Rose Elite)',
      score: 0,
      correctCount: 0,
      wrongCount: 0,
      streak: 0,
      maxStreak: 0,
      pose: 'straining',
      poseTimer: 0,
      lastActionLabel: 'พร้อมดึงเชือก!'
    },
    lastFeedback: null
  };
}

/**
 * Evaluates a team's answer and computes the next TugGameState.
 * - Correct answer: pulls the yellow center flag 15% toward that team's side
 *   (Red = -15% toward 5% goal line; Blue = +15% toward 95% goal line),
 *   sets team pose to 'pulling', increments score & streak, and checks victory.
 * - Wrong answer: team trips forward with spiral dizzy eyes (pose = 'dizzy'),
 *   streak resets, and flag stays or slips slightly.
 */
export function resolveTeamAnswer(
  state: TugGameState,
  team: TeamId,
  choiceIndex: number,
  currentQuestion: QuizQuestion,
  totalQuestionsInPack: number,
  nowTimestamp = Date.now()
): TugGameState {
  if (state.phase !== 'playing' || state.winner !== null) {
    return state;
  }

  const isCorrect = choiceIndex === currentQuestion.correctIndex;
  const targetTeamKey = team === 'red' ? 'redTeam' : 'blueTeam';
  const otherTeamKey = team === 'red' ? 'blueTeam' : 'redTeam';

  const currentTeam = { ...state[targetTeamKey] };
  const otherTeam = { ...state[otherTeamKey] };

  let nextFlagPos = state.flagPosition;
  let deltaPercent = 0;
  let feedbackMsg = '';

  if (isCorrect) {
    // Pull flag 15% toward the answering team's goal line!
    deltaPercent = team === 'red' ? -state.pullStepPercent : state.pullStepPercent;
    nextFlagPos = Math.max(0, Math.min(100, state.flagPosition + deltaPercent));

    currentTeam.correctCount += 1;
    currentTeam.streak += 1;
    currentTeam.maxStreak = Math.max(currentTeam.maxStreak, currentTeam.streak);
    currentTeam.score += 100 + (currentTeam.streak - 1) * 25;
    currentTeam.pose = 'pulling';
    currentTeam.poseTimer = 1.25;
    currentTeam.lastActionLabel = 'ดึงเชือกเต็มแรง! +15%';

    // Other team gets tugged slightly
    if (otherTeam.pose !== 'dizzy') {
      otherTeam.pose = 'straining';
      otherTeam.lastActionLabel = 'โดนดึงไป 15%!';
    }

    feedbackMsg = `${currentTeam.name} ตอบถูก! ดึงธงเหลืองมาฝั่งตัวเอง 15%!`;
  } else {
    // Wrong answer: trip forward with spiral eyes!
    currentTeam.wrongCount += 1;
    currentTeam.streak = 0;
    currentTeam.pose = 'dizzy';
    currentTeam.poseTimer = 1.4;
    currentTeam.lastActionLabel = 'สะดุดล้ม ตาลายมึนตึ้บ @_@';

    feedbackMsg = `อ๊ะ! ${currentTeam.name} ตอบผิด สะดุดล้มตาลายหมุนติ้ว!`;
  }

  // Check if the yellow center flag crossed either goal line
  let winner: TeamId | null = null;
  let nextPhase: GamePhase = state.phase;

  if (nextFlagPos <= state.redGoalLine) {
    winner = 'red';
    nextPhase = 'gameover';
  } else if (nextFlagPos >= state.blueGoalLine) {
    winner = 'blue';
    nextPhase = 'gameover';
  }

  const redFinalName = team === 'red' ? currentTeam.name : otherTeam.name;
  const blueFinalName = team === 'blue' ? currentTeam.name : otherTeam.name;

  if (winner === 'red') {
    if (team === 'red') {
      currentTeam.pose = 'victory';
      otherTeam.pose = 'defeat';
    } else {
      otherTeam.pose = 'victory';
      currentTeam.pose = 'defeat';
    }
    feedbackMsg = `เย้!! ${redFinalName} ดึงธงเข้าเส้นชัย ชนะเลิศศึกชักเย่อ!`;
  } else if (winner === 'blue') {
    if (team === 'blue') {
      currentTeam.pose = 'victory';
      otherTeam.pose = 'defeat';
    } else {
      otherTeam.pose = 'victory';
      currentTeam.pose = 'defeat';
    }
    feedbackMsg = `เย้!! ${blueFinalName} ดึงธงเข้าเส้นชัย ชนะเลิศศึกชักเย่อ!`;
  }

  // Advance question on correct answer, or also advance on wrong answer so classroom quiz stays fresh
  const safeTotal = Math.max(1, totalQuestionsInPack);
  const nextQuestionIndex = (state.questionIndex + 1) % safeTotal;
  const nextActiveTeam: TeamId = team === 'red' ? 'blue' : 'red';

  return {
    ...state,
    phase: nextPhase,
    flagPosition: nextFlagPos,
    winner,
    activeTeamTurn: nextActiveTeam,
    questionIndex: nextQuestionIndex,
    roundNumber: state.roundNumber + 1,
    [targetTeamKey]: currentTeam,
    [otherTeamKey]: otherTeam,
    lastFeedback: {
      team,
      correct: isCorrect,
      choiceIndex,
      deltaPercent,
      message: feedbackMsg,
      timestamp: nowTimestamp
    }
  };
}

/**
 * Validates a teacher-submitted question before adding/updating the Question Bank.
 */
export function validateQuestionDraft(draft: {
  question: string;
  choices: string[];
  correctIndex: number;
}): { valid: boolean; error?: string } {
  const q = draft.question.trim();
  if (!q) {
    return { valid: false, error: 'กรุณากรอกโจทย์คำถาม' };
  }
  if (!Array.isArray(draft.choices) || draft.choices.length !== 4) {
    return { valid: false, error: 'ต้องมีตัวเลือกครบทั้ง 4 ข้อ (A, B, C, D)' };
  }
  for (let i = 0; i < 4; i++) {
    if (!draft.choices[i] || !draft.choices[i].trim()) {
      const label = ['A', 'B', 'C', 'D'][i];
      return { valid: false, error: `กรุณากรอกตัวเลือกข้อ ${label}` };
    }
  }
  if (draft.correctIndex < 0 || draft.correctIndex > 3 || !Number.isInteger(draft.correctIndex)) {
    return { valid: false, error: 'กรุณาเลือกข้อที่ถูกต้อง (A, B, C หรือ D)' };
  }
  return { valid: true };
}

export type PlayMode = 'projector' | 'device';

export interface StudentPlayer {
  id: string;
  name: string;
  team: TeamId;
}

/**
 * Checks if a team still has available capacity.
 */
export function canJoinTeam(
  players: StudentPlayer[],
  team: TeamId,
  maxPerTeam: number
): boolean {
  const count = players.filter((p) => p.team === team).length;
  return count < maxPerTeam;
}

/**
 * Adds or moves a student to the requested team if not full.
 */
export function assignStudentToTeam(
  players: StudentPlayer[],
  studentName: string,
  team: TeamId,
  maxPerTeam: number,
  existingId?: string
): { ok: boolean; players: StudentPlayer[]; error?: string } {
  const cleanName = studentName.trim();
  if (!cleanName) {
    return { ok: false, players, error: 'กรุณาใส่ชื่อนักเรียน' };
  }

  // ค้นหานักเรียนเดิมด้วย ID หรือชื่อเดียวกัน (Case-insensitive) เพื่อป้องกันชื่อซ้ำและรองรับการ Reconnect
  const existingPlayer = players.find(
    (p) => (existingId && p.id === existingId) || p.name.trim().toLowerCase() === cleanName.toLowerCase()
  );

  // ถ้านักเรียนเดิมอยู่ในทีมเดิมอยู่แล้ว ให้คืนค่าเดิมทันที (Idempotent)
  if (existingPlayer && existingPlayer.team === team) {
    return { ok: true, players };
  }

  const targetId = existingPlayer ? existingPlayer.id : existingId;
  const others = players.filter(
    (p) =>
      (!existingPlayer || p.id !== existingPlayer.id) &&
      (!existingId || p.id !== existingId) &&
      p.name.trim().toLowerCase() !== cleanName.toLowerCase()
  );

  if (!canJoinTeam(others, team, maxPerTeam)) {
    return { ok: false, players, error: 'ทีมนี้เต็มแล้ว กรุณาเลือกอีกทีม' };
  }

  const updated: StudentPlayer = {
    id: targetId || `stu-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: cleanName,
    team
  };

  return {
    ok: true,
    players: [...others, updated]
  };
}

/**
 * Teacher utility: Randomly shuffles and balances all students across Red and Blue teams.
 */
export function shuffleTeamsEvenly(
  players: StudentPlayer[],
  maxPerTeam: number
): StudentPlayer[] {
  const copy = [...players];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    const temp = copy[i];
    copy[i] = copy[j];
    copy[j] = temp;
  }

  let redCount = 0;
  let blueCount = 0;

  return copy.map((student, idx) => {
    const preferRed = idx % 2 === 0;
    if (preferRed && redCount < maxPerTeam) {
      redCount++;
      return { ...student, team: 'red' };
    }
    if (!preferRed && blueCount < maxPerTeam) {
      blueCount++;
      return { ...student, team: 'blue' };
    }
    if (redCount < maxPerTeam) {
      redCount++;
      return { ...student, team: 'red' };
    }
    blueCount++;
    return { ...student, team: 'blue' };
  });
}

