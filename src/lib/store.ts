import { create } from "zustand";

interface AppState {
  // Edit mode
  isEditMode: boolean;
  toggleEditMode: () => void;
  setEditMode: (value: boolean) => void;

  // Cooking mode
  isCookingMode: boolean;
  currentStep: number;
  setCookingMode: (value: boolean) => void;
  setCurrentStep: (step: number) => void;

  // Search
  searchQuery: string;
  setSearchQuery: (query: string) => void;
  isSearchOpen: boolean;
  setSearchOpen: (open: boolean) => void;

  // UI state
  isCreateCookbookOpen: boolean;
  setCreateCookbookOpen: (open: boolean) => void;
  isCreateCategoryOpen: boolean;
  setCreateCategoryOpen: (open: boolean) => void;
  isCreateRecipeOpen: boolean;
  setCreateRecipeOpen: (open: boolean) => void;
  isInviteOpen: boolean;
  setInviteOpen: (open: boolean) => void;
}

export const useAppStore = create<AppState>((set) => ({
  // Edit mode
  isEditMode: false,
  toggleEditMode: () => set((state) => ({ isEditMode: !state.isEditMode })),
  setEditMode: (value) => set({ isEditMode: value }),

  // Cooking mode
  isCookingMode: false,
  currentStep: 0,
  setCookingMode: (value) => set({ isCookingMode: value, currentStep: 0 }),
  setCurrentStep: (step) => set({ currentStep: step }),

  // Search
  searchQuery: "",
  setSearchQuery: (query) => set({ searchQuery: query }),
  isSearchOpen: false,
  setSearchOpen: (open) => set({ isSearchOpen: open }),

  // UI state
  isCreateCookbookOpen: false,
  setCreateCookbookOpen: (open) => set({ isCreateCookbookOpen: open }),
  isCreateCategoryOpen: false,
  setCreateCategoryOpen: (open) => set({ isCreateCategoryOpen: open }),
  isCreateRecipeOpen: false,
  setCreateRecipeOpen: (open) => set({ isCreateRecipeOpen: open }),
  isInviteOpen: false,
  setInviteOpen: (open) => set({ isInviteOpen: open }),
}));
