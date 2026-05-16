"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Category, Recipe } from "@/lib/types";
import { formatDuration, pluralize } from "@/lib/utils";
import {
  ArrowLeft,
  Plus,
  Search,
  Loader2,
  Clock,
  Star,
  CheckCircle2,
  Sparkles,
  Circle,
  X,
  ChevronRight,
  UtensilsCrossed,
} from "lucide-react";
import Link from "next/link";

const statusConfig = {
  not_tried: { label: "Not tried", icon: Circle, color: "text-muted-foreground" },
  tried: { label: "Tried", icon: CheckCircle2, color: "text-warning" },
  perfected: { label: "Perfected", icon: Sparkles, color: "text-success" },
};

export default function CategoryPage() {
  const params = useParams();
  const router = useRouter();
  const cookbookId = params.id as string;
  const categoryId = params.categoryId as string;
  const supabase = createClient();

  const [category, setCategory] = useState<Category | null>(null);
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const fetchCategory = useCallback(async () => {
    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("id", categoryId)
      .single();
    if (data) setCategory(data);
  }, [categoryId, supabase]);

  const fetchRecipes = useCallback(async () => {
    const { data } = await supabase
      .from("recipes")
      .select("*")
      .eq("category_id", categoryId)
      .order("sort_order", { ascending: true });

    if (data) setRecipes(data);
    setLoading(false);
  }, [categoryId, supabase]);

  useEffect(() => {
    fetchCategory();
    fetchRecipes();
  }, [fetchCategory, fetchRecipes]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`category-${categoryId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "recipes",
          filter: `category_id=eq.${categoryId}`,
        },
        () => fetchRecipes()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [categoryId, supabase, fetchRecipes]);

  const filteredRecipes = recipes.filter(
    (r) =>
      r.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
      r.tags?.some((t) => t.toLowerCase().includes(searchQuery.toLowerCase()))
  );

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => router.push(`/cookbooks/${cookbookId}`)}
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </Button>
            <h1 className="text-base font-semibold truncate max-w-[200px]">
              {category?.name}
            </h1>
            <span className="text-xs text-muted-foreground">
              {pluralize(recipes.length, "recipe")}
            </span>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSearch(!showSearch)}
            >
              <Search className="w-4 h-4" />
            </Button>
          </div>
        </div>

        <AnimatePresence>
          {showSearch && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              className="overflow-hidden border-t border-border/50"
            >
              <div className="max-w-2xl mx-auto px-5 py-3">
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search recipes..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 bg-secondary/50 border-0"
                    autoFocus
                  />
                  {searchQuery && (
                    <button
                      onClick={() => setSearchQuery("")}
                      className="absolute right-3 top-1/2 -translate-y-1/2"
                    >
                      <X className="w-4 h-4 text-muted-foreground" />
                    </button>
                  )}
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Recipe List */}
      <main className="max-w-2xl mx-auto px-5 py-5 pb-24">
        {recipes.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center text-center pt-16"
          >
            <div className="w-16 h-16 rounded-2xl bg-primary/8 flex items-center justify-center mb-5">
              <UtensilsCrossed className="w-8 h-8 text-primary/50" />
            </div>
            <h2 className="text-lg font-semibold mb-1.5">No recipes yet</h2>
            <p className="text-sm text-muted-foreground max-w-xs mb-6">
              Add your first recipe to this category.
            </p>
            <Button
              onClick={() =>
                router.push(
                  `/cookbooks/${cookbookId}/edit?addRecipe=${categoryId}`
                )
              }
            >
              <Plus className="w-4 h-4" />
              Add recipe
            </Button>
          </motion.div>
        ) : (
          <div className="space-y-3 stagger-children">
            {filteredRecipes.map((recipe) => (
              <RecipeCard
                key={recipe.id}
                recipe={recipe}
                cookbookId={cookbookId}
              />
            ))}
          </div>
        )}
      </main>

      {/* FAB */}
      {recipes.length > 0 && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="fixed bottom-6 right-5 z-30"
        >
          <Button
            onClick={() =>
              router.push(
                `/cookbooks/${cookbookId}/edit?addRecipe=${categoryId}`
              )
            }
            size="icon-lg"
            className="rounded-full shadow-lg shadow-primary/20"
          >
            <Plus className="w-5 h-5" />
          </Button>
        </motion.div>
      )}
    </div>
  );
}

function RecipeCard({
  recipe,
  cookbookId,
}: {
  recipe: Recipe;
  cookbookId: string;
}) {
  const status = statusConfig[recipe.status];
  const StatusIcon = status.icon;
  const totalTime =
    (recipe.prep_time || 0) + (recipe.cooking_time || 0);

  return (
    <Link
      href={`/cookbooks/${cookbookId}/recipes/${recipe.id}`}
    >
      <motion.div
        className="flex gap-4 p-4 rounded-2xl bg-card border border-border/60 hover:bg-secondary/30 transition-colors touch-feedback cursor-pointer"
        whileTap={{ scale: 0.98 }}
      >
        {/* Recipe image */}
        <div className="w-20 h-20 rounded-xl bg-secondary overflow-hidden flex-shrink-0">
          {recipe.cover_image_url ? (
            <img
              src={recipe.cover_image_url}
              alt={recipe.title}
              className="w-full h-full object-cover"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <UtensilsCrossed className="w-6 h-6 text-muted-foreground/30" />
            </div>
          )}
        </div>

        {/* Info */}
        <div className="flex-1 min-w-0 flex flex-col justify-center">
          <h3 className="font-medium text-sm leading-snug line-clamp-2">
            {recipe.title}
          </h3>

          <div className="flex items-center gap-3 mt-2">
            {totalTime > 0 && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground">
                <Clock className="w-3 h-3" />
                {formatDuration(totalTime)}
              </span>
            )}
            {recipe.rating && (
              <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                <Star className="w-3 h-3 fill-warning text-warning" />
                {recipe.rating}
              </span>
            )}
            <span className={`flex items-center gap-1 text-xs ${status.color}`}>
              <StatusIcon className="w-3 h-3" />
              {status.label}
            </span>
          </div>

          {/* Tags */}
          {recipe.tags && recipe.tags.length > 0 && (
            <div className="flex gap-1.5 mt-2 flex-wrap">
              {recipe.tags.slice(0, 3).map((tag) => (
                <span
                  key={tag}
                  className="text-[10px] px-2 py-0.5 rounded-full bg-secondary text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}
        </div>

        <ChevronRight className="w-4 h-4 text-muted-foreground/40 self-center flex-shrink-0" />
      </motion.div>
    </Link>
  );
}
