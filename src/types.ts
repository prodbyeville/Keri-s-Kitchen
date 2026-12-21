export interface Ingredient { amount: string; item: string; group?: string }

export interface Recipe {
  id: string;
  title: string;
  description?: string;
  by?: string; // who the recipe came from, e.g. "Mary Neidig"
  course: string;
  category?: string;
  tags: string[];
  servings?: string;
  prepMin?: number;
  cookMin?: number;
  ingredients: Ingredient[];
  steps: string[];
  notes?: string;
  source?: string;
  image?: string; // small JPEG data URL
  favorite: boolean;
  createdAt: number;
  updatedAt?: number;
}

export type RecipeDraft = Omit<Recipe, "id" | "favorite" | "createdAt">;

export interface PlanEntry { id: string; recipeId: string; date: string; meal: string; createdAt: number; updatedAt?: number }

export interface ListItem { id: string; text: string; done: boolean; from?: string }
export interface ShoppingList { id: string; kind?: "pantry"; name: string; meals: string[]; items: ListItem[]; createdAt: number; updatedAt?: number }
