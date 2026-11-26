"use client";

import React, { useState } from "react";
import { LiveUpcomingClassBanner } from "./LiveUpcomingClassBanner";
import { WeeklyTimetableModal } from "@/components/schedule/WeeklyTimetableModal";

export function DashboardLiveScheduleWidget() {
  const [isScheduleOpen, setIsScheduleOpen] = useState(false);

  return (
    <>
      <LiveUpcomingClassBanner onOpenScheduleModal={() => setIsScheduleOpen(true)} />
      <WeeklyTimetableModal
        isOpen={isScheduleOpen}
        onClose={() => setIsScheduleOpen(false)}
      />
    </>
  );
}
