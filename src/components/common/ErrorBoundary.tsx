"use client";

import React, { Component, ErrorInfo, ReactNode } from "react";
import { AlertTriangle, RotateCcw } from "lucide-react";

interface ErrorBoundaryProps {
  children: ReactNode;
  fallback?: ReactNode;
  featureName?: string;
  onReset?: () => void;
}

interface ErrorBoundaryState {
  hasError: boolean;
  error: Error | null;
}

/**
 * Universal Error Boundary for catching dynamic render errors and API failures.
 * Prevents full-page crashes and renders an accessible, friendly Thai recovery UI.
 */
export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error(`[ErrorBoundary:${this.props.featureName || "Component"}] Caught exception:`, error, errorInfo);
  }

  handleReset = () => {
    this.setState({ hasError: false, error: null });
    if (this.props.onReset) {
      this.props.onReset();
    }
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex flex-col items-center justify-center p-8 text-center bg-amber-50/70 border border-amber-200/80 rounded-3xl shadow-sm my-4 max-w-lg mx-auto">
          <div className="w-14 h-14 rounded-2xl bg-amber-100 flex items-center justify-center text-amber-600 mb-4 shadow-xs">
            <AlertTriangle className="w-7 h-7" strokeWidth={1.75} />
          </div>
          <h3 className="text-lg font-bold text-amber-950 mb-1">
            เกิดข้อผิดพลาดในการแสดงผล {this.props.featureName ? `(${this.props.featureName})` : ""}
          </h3>
          <p className="text-sm text-amber-800/80 mb-5 max-w-sm line-clamp-2">
            {this.state.error?.message || "ระบบพบปัญหาชั่วคราวขณะประมวลผลข้อมูล กรุณาลองใหม่อีกครั้ง"}
          </p>
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={this.handleReset}
              className="inline-flex items-center gap-2 px-4 py-2 bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs rounded-xl shadow-xs transition active:scale-95"
            >
              <RotateCcw className="w-3.5 h-3.5" strokeWidth={2} />
              <span>ลองใหม่อีกครั้ง</span>
            </button>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-4 py-2 bg-white hover:bg-amber-100/60 text-amber-900 border border-amber-200 font-bold text-xs rounded-xl transition active:scale-95"
            >
              รีเฟรชหน้าเว็บ
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
