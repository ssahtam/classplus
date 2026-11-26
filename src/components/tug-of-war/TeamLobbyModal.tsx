import React, { useState, useEffect, useMemo } from 'react';
import QRCode from 'qrcode';
import {
  PlayMode,
  StudentPlayer,
  TeamId,
  canJoinTeam
} from '@/lib/tug-of-war/rules';
import { X, Shuffle, UserPlus, ArrowLeftRight, Trash2, Smartphone, QrCode, Copy, Check } from 'lucide-react';

interface TeamLobbyModalProps {
  isOpen: boolean;
  playMode: PlayMode;
  roomPin: string;
  redTeamName: string;
  blueTeamName: string;
  players: StudentPlayer[];
  maxPerTeam: number;
  onChangeMaxPerTeam: (max: number) => void;
  pullStepPercent?: number;
  onChangePullStepPercent?: (step: number) => void;
  onJoinTeam: (studentName: string, team: TeamId) => { ok: boolean; error?: string };
  onShuffleTeams: () => void;
  onSwapStudentTeam: (studentId: string) => void;
  onRemoveStudent: (studentId: string) => void;
  onOpenStudentView: () => void;
  onClose: () => void;
}

const CAPACITY_OPTIONS = [2, 3, 5, 10, 15];

// Real, 100% Scannable QR Code thumbnail
function RealQrThumbnail({ pin }: { pin: string }) {
  const [dataUrl, setDataUrl] = useState<string>('');

  useEffect(() => {
    const origin = typeof window !== 'undefined' ? window.location.origin : '';
    const joinUrl = `${origin}/play/tug-of-war?room=${pin}`;
    QRCode.toDataURL(joinUrl, {
      width: 160,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#261A13', light: '#FFFFFF' }
    })
      .then(setDataUrl)
      .catch(() => {});
  }, [pin]);

  if (!dataUrl) {
    return (
      <div className="w-24 h-24 bg-white rounded-xl border-[3px] border-[#2B2A33] flex items-center justify-center text-[10px] text-slate-400">
        QR Code...
      </div>
    );
  }

  return (
    <img
      src={dataUrl}
      alt={`QR Code สำหรับรหัสห้อง ${pin}`}
      className="w-24 h-24 bg-white p-1 rounded-xl border-[3px] border-[#2B2A33] shrink-0 object-contain shadow-xs"
    />
  );
}

export const TeamLobbyModal: React.FC<TeamLobbyModalProps> = ({
  isOpen,
  playMode,
  roomPin,
  redTeamName,
  blueTeamName,
  players,
  maxPerTeam,
  onChangeMaxPerTeam,
  pullStepPercent = 8,
  onChangePullStepPercent,
  onJoinTeam,
  onShuffleTeams,
  onSwapStudentTeam,
  onRemoveStudent,
  onOpenStudentView,
  onClose
}) => {
  const [studentName, setStudentName] = useState('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyLink = () => {
    if (typeof window === 'undefined') return;
    const url = `${window.location.origin}/play/tug-of-war?room=${roomPin}`;
    navigator.clipboard.writeText(url);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  if (!isOpen) return null;

  const redPlayers = players.filter((p) => p.team === 'red');
  const bluePlayers = players.filter((p) => p.team === 'blue');
  const isRedFull = !canJoinTeam(players, 'red', maxPerTeam);
  const isBlueFull = !canJoinTeam(players, 'blue', maxPerTeam);

  const handleJoin = (team: TeamId) => {
    const res = onJoinTeam(studentName, team);
    if (!res.ok) {
      setErrorMsg(res.error || 'ไม่สามารถเข้าทีมได้');
      return;
    }
    setStudentName('');
    setErrorMsg(null);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="team-lobby-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-3 sm:p-4 pointer-events-auto"
    >
      <div className="comic-border w-full max-w-3xl max-h-[90vh] bg-[#FFFBEB] rounded-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 bg-[#F2A516] border-b-[3px] border-[#2B2A33] flex items-center justify-between gap-3">
          <h2 id="team-lobby-title" className="font-[family-name:var(--font-prompt)] font-bold text-lg sm:text-xl text-[#2B2A33] truncate">
            {playMode === 'device' ? '📱 เชื่อมต่ออุปกรณ์ & เลือกทีม' : '👥 จัดการทีม & สุ่มรายชื่อนักเรียน'}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="ปิดหน้าต่างจัดทีม"
            className="comic-button w-9 h-9 rounded-xl bg-[#D93348] text-white flex items-center justify-center shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-5 overflow-y-auto space-y-4">
          {/* PIN & QR Code Banner (Shown prominently in Device Mode) */}
          <div className="comic-border-sm bg-white p-3.5 rounded-xl flex flex-col sm:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-3.5">
              <RealQrThumbnail pin={roomPin} />
              <div>
                <span className="text-xs font-[family-name:var(--font-prompt)] font-bold text-[#6B7280]">
                  สแกน QR หรือกรอกรหัส PIN บนมือถือ/ไอแพด
                </span>
                <div className="font-mono font-extrabold text-3xl sm:text-4xl text-[#2B2A33] tracking-wider tabular-nums">
                  PIN: {roomPin}
                </div>
                <span className="text-xs font-[family-name:var(--font-prompt)] font-bold text-[#059669]">
                  ออนไลน์พร้อมรับคำตอบจากทั้ง 2 ทีม
                </span>
              </div>
            </div>

            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <button
                type="button"
                onClick={handleCopyLink}
                className={`comic-button w-full sm:w-auto px-4 py-2.5 rounded-xl font-[family-name:var(--font-prompt)] font-bold text-sm flex items-center justify-center gap-2 cursor-pointer border-2 border-[#2B2A33] transition active:scale-95 shadow-xs ${
                  copiedLink
                    ? 'bg-emerald-600 text-white'
                    : 'bg-white hover:bg-slate-100 text-[#2B2A33]'
                }`}
                title="คัดลอกลิงก์ส่งให้นักเรียนเข้าห้องนี้"
              >
                {copiedLink ? <Check className="w-4 h-4 text-white" /> : <Copy className="w-4 h-4" />}
                <span>{copiedLink ? 'คัดลอกลิงก์แล้ว!' : 'คัดลอกลิงก์ส่งให้นักเรียน'}</span>
              </button>
            </div>
          </div>

          {/* Student Join & Team Capacity Bar */}
          <div className="comic-border-sm bg-[#FEF3C7] p-3.5 rounded-xl space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33]">
                  จำนวนรับสูงสุดต่อทีม:
                </span>
                <div className="flex items-center gap-1">
                  {CAPACITY_OPTIONS.map((cap) => (
                    <button
                      key={cap}
                      type="button"
                      onClick={() => onChangeMaxPerTeam(cap)}
                      className={`px-2.5 py-1 rounded-lg font-mono font-bold text-xs border-2 border-[#2B2A33] cursor-pointer ${
                        maxPerTeam === cap
                          ? 'bg-[#2B2A33] text-[#F2A516]'
                          : 'bg-white text-[#2B2A33] hover:bg-[#FFE7A3]'
                      }`}
                    >
                      {cap} คน
                    </button>
                  ))}
                </div>
              </div>

              <button
                type="button"
                onClick={onShuffleTeams}
                disabled={players.length === 0}
                className="comic-button px-3.5 py-1.5 rounded-xl bg-[#7B57D1] hover:bg-[#6A46C0] disabled:opacity-50 text-white font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm flex items-center gap-1.5 cursor-pointer"
              >
                <Shuffle className="w-4 h-4" />
                <span>ครูสุ่มจัดทีมให้เท่ากัน</span>
              </button>
            </div>

            {errorMsg && (
              <div
                role="alert"
                className="px-3 py-1.5 rounded-lg bg-[#FEE2E2] border-2 border-[#D93348] font-[family-name:var(--font-prompt)] font-bold text-xs text-[#A3202F]"
              >
                {errorMsg}
              </div>
            )}

            
            {/* Match Pace / Pull Resistance Row */}
            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#2B2A33]/10 pt-2.5">
              <span className="font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33]">
                ความเร็วเกม / แรงดึงเชือก:
              </span>
              <div className="flex items-center gap-1.5">
                {[
                  { step: 15, label: '⚡ ด่วนพิเศษ (15%)', desc: 'จบไว 6-7 ข้อ' },
                  { step: 8, label: '⚖️ มาตรฐาน (8%)', desc: 'กำลังดี 12-13 ข้อ' },
                  { step: 5, label: '🏃 มาราธอน (5%)', desc: 'ดึงยาว 20 ข้อ' },
                ].map((opt) => (
                  <button
                    key={opt.step}
                    type="button"
                    onClick={() => onChangePullStepPercent?.(opt.step)}
                    className={`px-2.5 py-1 rounded-lg font-[family-name:var(--font-prompt)] font-bold text-xs border-2 border-[#2B2A33] cursor-pointer transition active:scale-95 ${
                      (pullStepPercent || 8) === opt.step
                        ? 'bg-[#2B2A33] text-[#F2A516]'
                        : 'bg-white text-[#2B2A33] hover:bg-[#FFE7A3]'
                    }`}
                    title={opt.desc}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Add Student & Pick Team Row */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
              <input
                type="text"
                aria-label="ชื่อนักเรียน"
                maxLength={18}
                value={studentName}
                onChange={(e) => setStudentName(e.target.value)}
                placeholder="พิมพ์ชื่อนักเรียน..."
                className="sm:col-span-4 px-3 py-2 rounded-xl border-2 border-[#2B2A33] bg-white font-[family-name:var(--font-prompt)] font-bold text-sm text-[#2B2A33] focus:outline-none focus:ring-2 focus:ring-[#F59E0B]"
              />
              <button
                type="button"
                disabled={isRedFull}
                onClick={() => handleJoin('red')}
                className="comic-button sm:col-span-4 py-2 px-3 rounded-xl bg-[#D93348] hover:bg-[#D93348] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] text-white font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isRedFull ? `${redTeamName} เต็มแล้ว` : `เข้า${redTeamName} (${redPlayers.length}/${maxPerTeam})`}
                </span>
              </button>
              <button
                type="button"
                disabled={isBlueFull}
                onClick={() => handleJoin('blue')}
                className="comic-button sm:col-span-4 py-2 px-3 rounded-xl bg-[#1B6FE0] hover:bg-[#11489A] disabled:bg-[#D1D5DB] disabled:text-[#6B7280] text-white font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <UserPlus className="w-4 h-4 shrink-0" />
                <span className="truncate">
                  {isBlueFull ? `${blueTeamName} เต็มแล้ว` : `เข้า${blueTeamName} (${bluePlayers.length}/${maxPerTeam})`}
                </span>
              </button>
            </div>
          </div>

          {/* Two-Column Team Rosters */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {/* Red Team Roster */}
            <div className="comic-border-sm bg-[#FEE2E2] p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between border-b-2 border-[#2B2A33]/20 pb-1.5">
                <span className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base text-[#991B1B] truncate">
                  🔴 {redTeamName}
                </span>
                <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-white border border-[#2B2A33] tabular-nums">
                  {redPlayers.length} / {maxPerTeam} คน {isRedFull ? '(เต็ม)' : ''}
                </span>
              </div>

              {redPlayers.length === 0 ? (
                <p className="text-xs font-[family-name:var(--font-prompt)] text-[#7F1D1D] py-3 text-center">
                  ยังไม่มีสมาชิกในทีมนี้
                </p>
              ) : (
                <div className="space-y-1.5">
                  {redPlayers.map((stu) => (
                    <div
                      key={stu.id}
                      className="bg-white px-3 py-1.5 rounded-lg border-2 border-[#2B2A33] flex items-center justify-between gap-2"
                    >
                      <span className="font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] truncate">
                        {stu.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSwapStudentTeam(stu.id)}
                          title="ครูย้ายไปทีมฟ้า"
                          aria-label={`ย้าย ${stu.name} ไป ${blueTeamName}`}
                          className="px-2 py-0.5 rounded bg-[#DBEAFE] hover:bg-[#BFDBFE] border border-[#2B2A33] text-[11px] font-[family-name:var(--font-prompt)] font-bold text-[#1E40AF] flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>ย้าย</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveStudent(stu.id)}
                          aria-label={`ลบ ${stu.name}`}
                          className="p-1 rounded bg-[#FEE2E2] hover:bg-[#FECACA] text-[#A3202F] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Blue Team Roster */}
            <div className="comic-border-sm bg-[#DBEAFE] p-3.5 rounded-xl space-y-2">
              <div className="flex items-center justify-between border-b-2 border-[#2B2A33]/20 pb-1.5">
                <span className="font-[family-name:var(--font-prompt)] font-bold text-sm sm:text-base text-[#1E40AF] truncate">
                  🔵 {blueTeamName}
                </span>
                <span className="font-mono font-bold text-xs px-2 py-0.5 rounded bg-white border border-[#2B2A33] tabular-nums">
                  {bluePlayers.length} / {maxPerTeam} คน {isBlueFull ? '(เต็ม)' : ''}
                </span>
              </div>

              {bluePlayers.length === 0 ? (
                <p className="text-xs font-[family-name:var(--font-prompt)] text-[#1E3A8A] py-3 text-center">
                  ยังไม่มีสมาชิกในทีมนี้
                </p>
              ) : (
                <div className="space-y-1.5">
                  {bluePlayers.map((stu) => (
                    <div
                      key={stu.id}
                      className="bg-white px-3 py-1.5 rounded-lg border-2 border-[#2B2A33] flex items-center justify-between gap-2"
                    >
                      <span className="font-[family-name:var(--font-prompt)] font-bold text-xs sm:text-sm text-[#2B2A33] truncate">
                        {stu.name}
                      </span>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => onSwapStudentTeam(stu.id)}
                          title="ครูย้ายไปทีมแดง"
                          aria-label={`ย้าย ${stu.name} ไป ${redTeamName}`}
                          className="px-2 py-0.5 rounded bg-[#FEE2E2] hover:bg-[#FECACA] border border-[#2B2A33] text-[11px] font-[family-name:var(--font-prompt)] font-bold text-[#991B1B] flex items-center gap-1 cursor-pointer"
                        >
                          <ArrowLeftRight className="w-3 h-3" />
                          <span>ย้าย</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onRemoveStudent(stu.id)}
                          aria-label={`ลบ ${stu.name}`}
                          className="p-1 rounded bg-[#FEE2E2] hover:bg-[#FECACA] text-[#A3202F] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
