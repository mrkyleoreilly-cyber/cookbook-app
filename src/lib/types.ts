export type RecipeStatus = "not_tried" | "tried" | "perfected";
export type RecipeDifficulty = "easy" | "medium" | "hard";
export type InviteStatus = "pending" | "accepted" | "declined";

export interface User {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
  created_at: string;
  updated_at: string;
}

export interface Cookbook {
  id: string;
  title: string;
  description: string | null;
  cover_image_url: string | null;
  created_by: string;
  created_at: string;
  updated_at: string;
  // Computed
  recipe_count?: number;
  members?: CookbookMember[];
}

export interface CookbookMember {
  id: string;
  cookbook_id: string;
  user_id: string;
  role: "owner" | "editor";
  joined_at: string;
  // Joined
  user?: User;
}

export interface Category {
  id: string;
  cookbook_id: string;
  name: string;
  image_url: string | null;
  sort_order: number;
  created_at: string;
  updated_at: string;
  // Computed
  recipe_count?: number;
}

export interface Recipe {
  id: string;
  cookbook_id: string;
  category_id: string;
  title: string;
  cover_image_url: string | null;
  ingredients: string;
  method: string;
  prep_time: number | null;
  cooking_time: number | null;
  servings: number | null;
  rating: number | null;
  status: RecipeStatus;
  difficulty: RecipeDifficulty | null;
  notes: string | null;
  tags: string[];
  source: string | null;
  last_cooked_at: string | null;
  created_by: string;
  sort_order: number;
  created_at: string;
  updated_at: string;
  // Joined
  creator?: User;
  images?: RecipeImage[];
  category?: Category;
}

export interface RecipeImage {
  id: string;
  recipe_id: string;
  image_url: string;
  caption: string | null;
  sort_order: number;
  created_at: string;
}

export interface CookbookInvite {
  id: string;
  cookbook_id: string;
  invited_email: string;
  invited_by: string;
  status: InviteStatus;
  created_at: string;
  updated_at: string;
  // Joined
  cookbook?: Cookbook;
  inviter?: User;
}

// Form types
export interface CookbookFormData {
  title: string;
  description?: string;
  cover_image?: File;
}

export interface CategoryFormData {
  name: string;
  image?: File;
}

export interface RecipeFormData {
  title: string;
  category_id: string;
  cover_image?: File;
  ingredients: string;
  method: string;
  prep_time?: number;
  cooking_time?: number;
  servings?: number;
  rating?: number;
  status: RecipeStatus;
  difficulty?: RecipeDifficulty;
  notes?: string;
  tags?: string[];
  source?: string;
}
