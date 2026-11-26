import { QuizSet } from './quizSets';

export function downloadStandaloneHtml(quizSet: QuizSet) {
  const quizJson = JSON.stringify(quizSet);
  const htmlContent = `<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
  <title>PuffyQuiz Arena - ${quizSet.title}</title>
  <script src="https://cdn.tailwindcss.com"></script>
  <link href="https://fonts.googleapis.com/css2?family=IBM+Plex+Mono:wght@600;700&family=Kanit:wght@400;600;700;800;900&family=Mali:wght@600;700&display=swap" rel="stylesheet">
  <style>
    body { font-family: 'Kanit', sans-serif; background-color: #FFFDF7; color: #18181B; background-image: radial-gradient(#E5E0D5 1.75px, transparent 1.75px); background-size: 20px 20px; }
    h1, h2, h3, .font-gag { font-family: 'Mali', 'Kanit', sans-serif; }
    .gag-card { background: #FFF; border: 4px solid #18181B; box-shadow: 0 7px 0 #18181B; border-radius: 1.5rem; }
    .puffy-btn { position: relative; border: 4px solid #18181B; border-radius: 1.5rem; transition: transform 0.12s, box-shadow 0.12s; user-select: none; }
    .puffy-btn::before { content: ''; position: absolute; top: 6px; left: 16px; right: 16px; height: 10px; background: linear-gradient(180deg, rgba(255,255,255,0.55), rgba(255,255,255,0.08)); border-radius: 999px; pointer-events: none; }
    .puffy-red { background: linear-gradient(180deg, #FF5E6C, #FF384B); color: #FFF; box-shadow: 0 8px 0 #B31224, 0 12px 0 #18181B; }
    .puffy-blue { background: linear-gradient(180deg, #38A1FF, #1677FF); color: #FFF; box-shadow: 0 8px 0 #0946A6, 0 12px 0 #18181B; }
    .puffy-yellow { background: linear-gradient(180deg, #FFD43B, #F59F00); color: #18181B; box-shadow: 0 8px 0 #B46900, 0 12px 0 #18181B; }
    .puffy-green { background: linear-gradient(180deg, #37DF79, #18B858); color: #FFF; box-shadow: 0 8px 0 #0B7A36, 0 12px 0 #18181B; }
    .puffy-btn:active { transform: translateY(6px); box-shadow: 0 2px 0 #18181B; }
  </style>
</head>
<body class="min-h-screen p-4 md:p-6">
  <div id="app" class="max-w-6xl mx-auto"></div>
  <script>
    const QUIZ = ${quizJson};
    const COLORS = [
      { name: 'สีแดง ▲', symbol: '▲', cls: 'puffy-btn puffy-red', bg: '#FF4757' },
      { name: 'สีน้ำเงิน ◆', symbol: '◆', cls: 'puffy-btn puffy-blue', bg: '#1E90FF' },
      { name: 'สีเหลือง ●', symbol: '●', cls: 'puffy-btn puffy-yellow', bg: '#FFC312' },
      { name: 'สีเขียว ■', symbol: '■', cls: 'puffy-btn puffy-green', bg: '#2ED573' }
    ];
    let audioCtx = null;
    function tone(freq, dur, type='triangle', vol=0.18, delay=0) {
      try {
        if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
        if (audioCtx.state === 'suspended') audioCtx.resume();
        const t = audioCtx.currentTime + delay;
        const o = audioCtx.createOscillator();
        const g = audioCtx.createGain();
        o.type = type; o.frequency.setValueAtTime(freq, t);
        g.gain.setValueAtTime(0.001, t);
        g.gain.linearRampToValueAtTime(vol, t + 0.02);
        g.gain.exponentialRampToValueAtTime(0.001, t + dur);
        o.connect(g); g.connect(audioCtx.destination);
        o.start(t); o.stop(t + dur + 0.02);
      } catch(e) {}
    }
    function sfxCorrect() { [523.25, 659.25, 783.99, 1046.5].forEach((n,i) => tone(n, 0.22, 'triangle', 0.22, i*0.08)); }
    function sfxWrong() { [392, 370, 349, 261].forEach((n,i) => tone(n, 0.2, 'sawtooth', 0.16, i*0.14)); }

    let state = { qIdx: 0, revealed: false, counts: [0,0,0,0], p1Score: 0, p2Score: 0, duelMode: false };
    function render() {
      const q = QUIZ.questions[state.qIdx];
      const totalVotes = state.counts.reduce((a,b)=>a+b, 0) || 1;
      document.getElementById('app').innerHTML = \`
        <div class="gag-card p-5 mb-6 flex flex-wrap items-center justify-between gap-4 bg-[#FFD43B]">
          <div>
            <div class="text-xs font-bold">โหมดออฟไลน์ไฟล์เดียว · PuffyQuiz Arena</div>
            <h1 class="text-2xl font-black font-gag">\${QUIZ.title}</h1>
          </div>
          <div class="flex items-center gap-2">
            <button onclick="toggleDuel()" class="gag-card px-4 py-2 font-bold text-sm bg-white">\${state.duelMode ? 'สลับเป็นโหมดยกมือตอบ' : 'สลับโหมดตัวแทน 2 ฝั่งแข่งกดไว'}</button>
            <span class="font-bold px-3 py-1 bg-white rounded-xl border-2 border-black">ข้อที่ \${state.qIdx+1} / \${QUIZ.questions.length}</span>
          </div>
        </div>
        <div class="gag-card p-6 md:p-8 mb-6 text-center">
          \${q.questionImage ? \`<img src="\${q.questionImage}" alt="รูปโจทย์" class="h-32 mx-auto mb-4 object-contain rounded-2xl border-4 border-black bg-white p-1" />\` : ''}
          <h2 class="text-2xl md:text-4xl font-black font-gag mb-4">\${q.question}</h2>
          <div class="flex justify-center gap-3">
            <button onclick="revealNow()" class="gag-card px-6 py-2.5 bg-[#2ED573] text-white font-black text-lg">\${state.revealed ? 'ซ่อนเฉลย' : 'คลิกเฉลย & ดูกราฟสรุป'}</button>
            <button onclick="nextQ()" class="gag-card px-6 py-2.5 bg-[#1E90FF] text-white font-black text-lg">ข้อถัดไป ➔</button>
          </div>
          \${state.revealed ? \`
            <div class="mt-6 p-4 rounded-2xl bg-amber-50 border-4 border-black text-left">
              <div class="font-black text-lg text-emerald-700 mb-2">เฉลย: \${COLORS[q.correctIndex].symbol} \${q.options[q.correctIndex]}</div>
              <p class="text-sm font-semibold text-zinc-700 mb-4">\${q.explanation}</p>
              <div class="grid grid-cols-4 gap-3 items-end h-32 pt-4">
                \${COLORS.map((c, idx) => \`
                  <div class="flex flex-col items-center">
                    <span class="font-bold text-sm">\${state.counts[idx]} คน (\${Math.round(state.counts[idx]/totalVotes*100)}%)</span>
                    <div style="height:\${Math.max(14, Math.round(state.counts[idx]/totalVotes*85))}px;background:\${c.bg}" class="w-full rounded-t-xl border-2 border-black"></div>
                    <span class="text-xs font-bold mt-1">\${c.symbol}</span>
                  </div>
                \`).join('')}
              </div>
            </div>
          \` : ''}
        </div>
        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          \${q.options.map((opt, idx) => \`
            <button onclick="vote(\${idx})" class="\${COLORS[idx].cls} p-6 text-left flex items-center justify-between \${state.revealed && idx !== q.correctIndex ? 'opacity-45' : ''}">
              <div class="flex items-center gap-4">
                <span class="text-4xl font-black">\${COLORS[idx].symbol}</span>
                \${q.optionImages && q.optionImages[idx] ? \`<img src="\${q.optionImages[idx]}" alt="" class="w-16 h-16 object-contain rounded-xl bg-white border-2 border-black p-1" />\` : ''}
                <span class="text-xl md:text-2xl font-black">\${opt}</span>
              </div>
              <span class="px-3 py-1 rounded-xl bg-black/25 text-sm font-bold">+1 (\${state.counts[idx]})</span>
            </button>
          \`).join('')}
        </div>
      \`;
    }
    window.vote = (idx) => {
      state.counts[idx]++;
      const q = QUIZ.questions[state.qIdx];
      if (state.revealed) { idx === q.correctIndex ? sfxCorrect() : sfxWrong(); }
      else { tone(440 + idx*60, 0.12, 'sine', 0.2); }
      render();
    };
    window.revealNow = () => {
      state.revealed = !state.revealed;
      if (state.revealed) sfxCorrect();
      render();
    };
    window.nextQ = () => {
      state.qIdx = (state.qIdx + 1) % QUIZ.questions.length;
      state.revealed = false;
      state.counts = [0,0,0,0];
      render();
    };
    window.toggleDuel = () => { state.duelMode = !state.duelMode; render(); };
    render();
  </script>
</body>
</html>`;

  const blob = new Blob([htmlContent], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `PuffyQuiz-Arena-${quizSet.id}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
