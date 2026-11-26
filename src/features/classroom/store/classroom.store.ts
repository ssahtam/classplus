import { create } from "zustand";
import type {
  ClassroomViewMode,
  AttendanceFilter,
  StudentSortMode,
  SeatingLayoutConfig,
} from "../types";

interface ClassroomGlobalState {
  // Active context
  selectedRoomId: string;
  viewMode: ClassroomViewMode;
  activeFilter: AttendanceFilter;
  studentSortMode: StudentSortMode;
  searchQuery: string;
  soundEnabled: boolean;
  seatingLayout: SeatingLayoutConfig;

  // Actions
  setSelectedRoomId: (id: string) => void;
  setViewMode: (mode: ClassroomViewMode) => void;
  setActiveFilter: (filter: AttendanceFilter) => void;
  setStudentSortMode: (sort: StudentSortMode) => void;
  setSearchQuery: (query: string) => void;
  toggleSound: () => void;
  setSoundEnabled: (enabled: boolean) => void;
  setSeatingLayout: (layout: SeatingLayoutConfig) => void;
  resetFilters: () => void;
}

export const useClassroomStore = create<ClassroomGlobalState>((set) => ({
  selectedRoomId: "demo-room-1",
  viewMode: "seating",
  activeFilter: "all",
  studentSortMode: "number",
  searchQuery: "",
  soundEnabled: true,
  seatingLayout: { rows: 4, cols: 6 },

  setSelectedRoomId: (id) => set({ selectedRoomId: id }),
  setViewMode: (viewMode) => set({ viewMode }),
  setActiveFilter: (activeFilter) => set({ activeFilter }),
  setStudentSortMode: (studentSortMode) => set({ studentSortMode }),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  toggleSound: () => set((state) => ({ soundEnabled: !state.soundEnabled })),
  setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
  setSeatingLayout: (seatingLayout) => set({ seatingLayout }),
  resetFilters: () => set({ activeFilter: "all", searchQuery: "" }),
}));
