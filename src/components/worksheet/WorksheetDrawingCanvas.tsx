"use client";

// 📌 หน้าที่: กระดานวาดเขียน ระบายสี และลากเส้นบนใบงานสำหรับ iPad / แท็บเล็ต / มือถือ (Interactive Student Canvas)
// รองรับ: Apple Pencil, นิ้วสัมผัส, ปากกาหลายสี, ไฮไลท์ระบายสี, ยางลบ, ล้างกระดาน และบันทึกภาพผลงานส่งครู

import { useRef, useState, useEffect, useCallback } from "react";
import { Pencil, Highlighter, Eraser, RotateCcw, Download, Sparkles } from "lucide-react";

interface WorksheetDrawingCanvasProps {
  height?: number;
  title?: string;
  backgroundGuideText?: string; // เช่น อักษรเส้นประ ก ข ค หรือโจทย์โยงเส้น
  onDrawingChange?: (dataUrl: string) => void;
}

const PEN_COLORS = [
  { label: "น้ำเงิน", hex: "#2563eb" },
  { label: "แดง", hex: "#dc2626" },
  { label: "เขียว", hex: "#16a34a" },
  { label: "ส้ม", hex: "#ea580c" },
  { label: "ม่วง", hex: "#9333ea" },
  { label: "ชมพู", hex: "#db2777" },
  { label: "เหลือง", hex: "#eab308" },
  { label: "ดำ", hex: "#0f172a" },
];

export default function WorksheetDrawingCanvas({
  height = 300,
  title = "กระดานฝึกเขียน ระบายสี และทดเลข (รองรับปากกา iPad / นิ้วสัมผัส)",
  backgroundGuideText,
  onDrawingChange,
}: WorksheetDrawingCanvasProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [tool, setTool] = useState<"pen" | "crayon" | "eraser">("pen");
  const [color, setColor] = useState<string>("#2563eb");
  const [strokeSize, setStrokeSize] = useState<number>(5);

  const drawGuideBackground = useCallback((ctx: CanvasRenderingContext2D, width: number, h: number) => {
    // Ruled handwriting lines
    ctx.save();
    ctx.strokeStyle = "#e2e8f0";
    ctx.lineWidth = 1;
    for (let y = 45; y < h; y += 45) {
      ctx.beginPath();
      ctx.setLineDash([4, 4]);
      ctx.moveTo(0, y);
      ctx.lineTo(width, y);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    if (backgroundGuideText) {
      ctx.font = "bold 54px Sarabun, sans-serif";
      ctx.fillStyle = "rgba(148, 163, 184, 0.28)";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(backgroundGuideText, width / 2, h / 2);
    }
    ctx.restore();
  }, [backgroundGuideText]);

  const initCanvas = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    canvas.width = rect.width * dpr;
    canvas.height = height * dpr;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(dpr, dpr);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, rect.width, height);
    drawGuideBackground(ctx, rect.width, height);
  }, [height, drawGuideBackground]);

  useEffect(() => {
    initCanvas();
  }, [initCanvas]);

  const getCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    if (!canvas) return { x: 0, y: 0 };
    const rect = canvas.getBoundingClientRect();
    return {
      x: e.clientX - rect.left,
      y: e.clientY - rect.top,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    setIsDrawing(true);
    const { x, y } = getCoords(e);
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";

    if (tool === "eraser") {
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 22;
      ctx.globalAlpha = 1;
    } else if (tool === "crayon") {
      ctx.strokeStyle = color;
      ctx.lineWidth = 18;
      ctx.globalAlpha = 0.35;
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeSize;
      ctx.globalAlpha = 1;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!isDrawing) return;
    e.preventDefault();
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const { x, y } = getCoords(e);
    ctx.lineTo(x, y);
    ctx.stroke();
  };

  const handlePointerUp = () => {
    if (!isDrawing) return;
    setIsDrawing(false);
    const canvas = canvasRef.current;
    if (canvas && onDrawingChange) {
      onDrawingChange(canvas.toDataURL("image/png"));
    }
  };

  const handleClear = () => {
    initCanvas();
    if (onDrawingChange) onDrawingChange("");
  };

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const link = document.createElement("a");
    link.download = `student-worksheet-drawing-${Date.now()}.png`;
    link.href = canvas.toDataURL("image/png");
    link.click();
  };

  return (
    <div className="bg-white rounded-2xl border-2 border-amber-200 shadow-xs overflow-hidden">
      {/* Toolbar */}
      <div className="bg-gradient-to-r from-amber-50 to-orange-50 px-3.5 py-2.5 border-b border-amber-200 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs font-bold text-amber-950">
          <Sparkles className="w-4 h-4 text-amber-600" />
          <span>{title}</span>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {/* Tools */}
          <button
            type="button"
            onClick={() => setTool("pen")}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
              tool === "pen" ? "bg-amber-600 text-white shadow-2xs" : "bg-white text-slate-700 border hover:bg-amber-50"
            }`}
          >
            <Pencil className="w-3.5 h-3.5" /> ปากกาเขียน
          </button>
          <button
            type="button"
            onClick={() => setTool("crayon")}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
              tool === "crayon" ? "bg-pink-600 text-white shadow-2xs" : "bg-white text-slate-700 border hover:bg-pink-50"
            }`}
          >
            <Highlighter className="w-3.5 h-3.5" /> สีระบาย
          </button>
          <button
            type="button"
            onClick={() => setTool("eraser")}
            className={`px-2.5 py-1 rounded-lg text-xs font-bold flex items-center gap-1 transition-all ${
              tool === "eraser" ? "bg-slate-800 text-white shadow-2xs" : "bg-white text-slate-700 border hover:bg-slate-100"
            }`}
          >
            <Eraser className="w-3.5 h-3.5" /> ยางลบ
          </button>

          {/* Colors */}
          <div className="flex items-center gap-1 px-1.5 py-1 bg-white rounded-lg border">
            {PEN_COLORS.map((c) => (
              <button
                key={c.hex}
                type="button"
                onClick={() => {
                  setColor(c.hex);
                  if (tool === "eraser") setTool("pen");
                }}
                className={`w-5 h-5 rounded-full transition-transform ${
                  color === c.hex && tool !== "eraser" ? "scale-125 ring-2 ring-offset-1 ring-amber-500" : "hover:scale-110"
                }`}
                style={{ backgroundColor: c.hex }}
                title={c.label}
              />
            ))}
          </div>

          {/* Stroke Width */}
          <select
            value={strokeSize}
            onChange={(e) => setStrokeSize(Number(e.target.value))}
            className="text-xs px-2 py-1 rounded-lg border bg-white text-slate-700 font-medium"
            title="ขนาดหัวปากกา"
          >
            <option value={3}>หัวเล็ก</option>
            <option value={5}>หัวกลาง</option>
            <option value={9}>หัวใหญ่</option>
          </select>

          <button
            type="button"
            onClick={handleClear}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white hover:bg-red-50 text-red-600 border border-red-200 flex items-center gap-1 transition-all"
            title="ล้างกระดาน"
          >
            <RotateCcw className="w-3.5 h-3.5" /> ล้าง
          </button>
          <button
            type="button"
            onClick={handleDownloadPng}
            className="px-2.5 py-1 rounded-lg text-xs font-medium bg-white hover:bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center gap-1 transition-all"
            title="บันทึกรูปที่วาด"
          >
            <Download className="w-3.5 h-3.5" /> บันทึกรูป
          </button>
        </div>
      </div>

      {/* Canvas Surface */}
      <div className="relative w-full" style={{ touchAction: "none" }}>
        <canvas
          ref={canvasRef}
          style={{ height: `${height}px` }}
          className="w-full block cursor-crosshair touch-none"
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerLeave={handlePointerUp}
        />
      </div>
    </div>
  );
}
