"use client";

import { useEffect, useState, useCallback, useRef } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import type { Recipe, RecipeImage } from "@/lib/types";
import { formatDuration, formatDate } from "@/lib/utils";
import {
  ArrowLeft,
  Clock,
  Star,
  Users as UsersIcon,
  Flame,
  CheckCircle2,
  Sparkles,
  Circle,
  ChefHat,
  Pencil,
  Loader2,
  Share2,
  BookOpen,
  X,
  ArrowUp,
  ArrowDown,
  SunMedium,
  Gauge,
  CalendarDays,
  MessageSquare,
  Tag,
  ExternalLink,
} from "lucide-react";
import { toast } from "sonner";

const statusConfig = {
  not_tried: { label: "Not Tried", icon: Circle, color: "text-muted-foreground", bg: "bg-muted" },
  tried: { label: "Tried", icon: CheckCircle2, color: "text-warning", bg: "bg-warning/10" },
  perfected: { label: "Perfected", icon: Sparkles, color: "text-success", bg: "bg-success/10" },
};

const difficultyConfig = {
  easy: { label: "Easy", color: "text-success" },
  medium: { label: "Medium", color: "text-warning" },
  hard: { label: "Hard", color: "text-destructive" },
};

export default function RecipeDetailPage() {
  const params = useParams();
  const router = useRouter();
  const cookbookId = params.id as string;
  const recipeId = params.recipeId as string;
  const supabase = createClient();
  const { user } = useAuth();

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [images, setImages] = useState<RecipeImage[]>([]);
  const [loading, setLoading] = useState(true);
  const [cookingMode, setCookingMode] = useState(false);
  const [currentStep, setCurrentStep] = useState(0);
  const stepsRef = useRef<HTMLDivElement>(null);

  const fetchRecipe = useCallback(async () => {
    const { data } = await supabase
      .from("recipes")
      .select(`
        *,
        creator:created_by(full_name, avatar_url),
        category:category_id(name)
      `)
      .eq("id", recipeId)
      .single();

    if (data) setRecipe(data);

    const { data: imgs } = await supabase
      .from("recipe_images")
      .select("*")
      .eq("recipe_id", recipeId)
      .order("sort_order");

    if (imgs) setImages(imgs);
    setLoading(false);
  }, [recipeId, supabase]);

  useEffect(() => {
    fetchRecipe();
  }, [fetchRecipe]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`recipe-${recipeId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "recipes",
          filter: `id=eq.${recipeId}`,
        },
        () => fetchRecipe()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [recipeId, supabase, fetchRecipe]);

  // Keep screen awake in cooking mode
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    if (cookingMode && "wakeLock" in navigator) {
      (navigator as any).wakeLock
        .request("screen")
        .then((lock: WakeLockSentinel) => {
          wakeLock = lock;
        })
        .catch(() => {});
    }
    return () => {
      if (wakeLock) wakeLock.release();
    };
  }, [cookingMode]);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  if (!recipe) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <p className="text-muted-foreground">Recipe not found</p>
      </div>
    );
  }

  const status = statusConfig[recipe.status];
  const StatusIcon = status.icon;
  const totalTime = (recipe.prep_time || 0) + (recipe.cooking_time || 0);
  const methodSteps = recipe.method
    .split("\n")
    .filter((s) => s.trim().length > 0);
  const ingredientLines = recipe.ingredients
    .split("\n")
    .filter((s) => s.trim().length > 0);

  // Cooking mode view
  if (cookingMode) {
    return (
      <CookingModeView
        recipe={recipe}
        steps={methodSteps}
        ingredients={ingredientLines}
        currentStep={currentStep}
        setCurrentStep={setCurrentStep}
        onExit={() => setCookingMode(false)}
      />
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="min-h-screen bg-background pb-24"
    >
      {/* Header */}
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => router.back()}
          >
            <ArrowLeft className="w-4.5 h-4.5" />
          </Button>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="sm"
              className="text-xs gap-1.5"
              onClick={() => setCookingMode(true)}
            >
              <ChefHat className="w-3.5 h-3.5" />
              Cook
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs gap-1.5"
              onClick={() =>
                router.push(
                  `/cookbooks/${cookbookId}/recipes/${recipeId}/edit`
                )
              }
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto">
        {/* Cover image */}
        {recipe.cover_image_url && (
          <div className="relative aspect-[16/10] overflow-hidden">
            <img
              src={recipe.cover_image_url}
              alt={recipe.title}
              className="w-full h-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent" />
          </div>
        )}

        <div className="px-5 py-6 space-y-6">
          {/* Title & status */}
          <div>
            {recipe.category && (
              <p className="text-xs font-medium text-primary mb-2 uppercase tracking-wide">
                {(recipe.category as any).name}
              </p>
            )}
            <h1
              className="text-2xl font-semibold tracking-tight leading-tight"
              style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
            >
              {recipe.title}
            </h1>

            {/* Meta row */}
            <div className="flex items-center gap-3 mt-3 flex-wrap">
              <span className={`inline-flex items-center gap-1 text-xs font-medium px-2.5 py-1 rounded-full ${status.bg} ${status.color}`}>
                <StatusIcon className="w-3 h-3" />
                {status.label}
              </span>
              {recipe.rating && (
                <span className="flex items-center gap-0.5 text-xs text-muted-foreground">
                  {[...Array(5)].map((_, i) => (
                    <Star
                      key={i}
                      className={`w-3.5 h-3.5 ${
                        i < recipe.rating!
                          ? "fill-warning text-warning"
                          : "text-border"
                      }`}
                    />
                  ))}
                </span>
              )}
              {recipe.difficulty && (
                <span
                  className={`text-xs font-medium ${
                    difficultyConfig[recipe.difficulty].color
                  }`}
                >
                  {difficultyConfig[recipe.difficulty].label}
                </span>
              )}
            </div>
          </div>

          {/* Time & servings cards */}
          {(totalTime > 0 || recipe.servings) && (
            <div className="grid grid-cols-3 gap-3">
              {recipe.prep_time ? (
                <div className="flex flex-col items-center p-3.5 rounded-xl bg-secondary/50">
                  <Clock className="w-4 h-4 text-muted-foreground mb-1.5" />
                  <span className="text-xs text-muted-foreground">Prep</span>
                  <span className="text-sm font-semibold mt-0.5">
                    {formatDuration(recipe.prep_time)}
                  </span>
                </div>
              ) : null}
              {recipe.cooking_time ? (
                <div className="flex flex-col items-center p-3.5 rounded-xl bg-secondary/50">
                  <Flame className="w-4 h-4 text-muted-foreground mb-1.5" />
                  <span className="text-xs text-muted-foreground">Cook</span>
                  <span className="text-sm font-semibold mt-0.5">
                    {formatDuration(recipe.cooking_time)}
                  </span>
                </div>
              ) : null}
              {recipe.servings ? (
                <div className="flex flex-col items-center p-3.5 rounded-xl bg-secondary/50">
                  <UsersIcon className="w-4 h-4 text-muted-foreground mb-1.5" />
                  <span className="text-xs text-muted-foreground">Servings</span>
                  <span className="text-sm font-semibold mt-0.5">
                    {recipe.servings}
                  </span>
                </div>
              ) : null}
            </div>
          )}

          {/* Ingredients */}
          {ingredientLines.length > 0 && (
            <section>
              <h2
                className="text-lg font-semibold mb-4"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                Ingredients
              </h2>
              <div className="space-y-0">
                {ingredientLines.map((line, i) => (
                  <IngredientLine key={i} text={line} />
                ))}
              </div>
            </section>
          )}

          {/* Method */}
          {methodSteps.length > 0 && (
            <section ref={stepsRef}>
              <h2
                className="text-lg font-semibold mb-4"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                Method
              </h2>
              <div className="space-y-5">
                {methodSteps.map((step, i) => (
                  <div key={i} className="flex gap-4">
                    <div className="flex-shrink-0 w-7 h-7 rounded-full bg-primary/10 text-primary text-xs font-semibold flex items-center justify-center mt-0.5">
                      {i + 1}
                    </div>
                    <p className="text-sm leading-relaxed text-foreground/90 flex-1 pt-1">
                      {step}
                    </p>
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Additional images */}
          {images.length > 0 && (
            <section>
              <h2
                className="text-lg font-semibold mb-4"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                Photos
              </h2>
              <div className="grid grid-cols-2 gap-3">
                {images.map((img) => (
                  <div
                    key={img.id}
                    className="aspect-square rounded-xl overflow-hidden bg-secondary"
                  >
                    <img
                      src={img.image_url}
                      alt={img.caption || "Recipe photo"}
                      className="w-full h-full object-cover"
                    />
                  </div>
                ))}
              </div>
            </section>
          )}

          {/* Notes */}
          {recipe.notes && (
            <section className="p-4 rounded-xl bg-secondary/50 border border-border/50">
              <div className="flex items-center gap-2 mb-2">
                <MessageSquare className="w-4 h-4 text-muted-foreground" />
                <h3 className="text-sm font-semibold">Notes</h3>
              </div>
              <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
                {recipe.notes}
              </p>
            </section>
          )}

          {/* Tags */}
          {recipe.tags && recipe.tags.length > 0 && (
            <div className="flex items-center gap-2 flex-wrap">
              <Tag className="w-3.5 h-3.5 text-muted-foreground" />
              {recipe.tags.map((tag) => (
                <span
                  key={tag}
                  className="text-xs px-2.5 py-1 rounded-full bg-secondary text-muted-foreground"
                >
                  {tag}
                </span>
              ))}
            </div>
          )}

          {/* Source */}
          {recipe.source && (
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <ExternalLink className="w-3.5 h-3.5" />
              <span className="truncate">{recipe.source}</span>
            </div>
          )}

          {/* Meta footer */}
          <div className="pt-4 border-t border-border/50 space-y-1.5">
            {recipe.creator && (
              <p className="text-xs text-muted-foreground">
                Added by {(recipe.creator as any).full_name}
              </p>
            )}
            <p className="text-xs text-muted-foreground">
              Created {formatDate(recipe.created_at)}
              {recipe.updated_at !== recipe.created_at &&
                ` · Updated ${formatDate(recipe.updated_at)}`}
            </p>
            {recipe.last_cooked_at && (
              <p className="text-xs text-muted-foreground flex items-center gap-1">
                <CalendarDays className="w-3 h-3" />
                Last cooked {formatDate(recipe.last_cooked_at)}
              </p>
            )}
          </div>
        </div>
      </main>

      {/* Bottom bar - Cook button */}
      <div className="fixed bottom-0 left-0 right-0 z-30 glass border-t border-border/50">
        <div className="max-w-2xl mx-auto px-5 py-3 flex gap-3">
          <Button
            className="flex-1"
            size="lg"
            onClick={() => setCookingMode(true)}
          >
            <ChefHat className="w-4 h-4" />
            Start cooking
          </Button>
        </div>
      </div>
    </motion.div>
  );
}

/* ============================================
   Ingredient Line Component
   ============================================ */
function IngredientLine({ text }: { text: string }) {
  const [checked, setChecked] = useState(false);

  return (
    <button
      onClick={() => setChecked(!checked)}
      className={`w-full text-left flex items-start gap-3 py-2.5 px-3 rounded-lg transition-colors hover:bg-secondary/50 ${
        checked ? "opacity-50" : ""
      }`}
    >
      <div
        className={`w-5 h-5 rounded-full border-2 flex items-center justify-center flex-shrink-0 mt-0.5 transition-colors ${
          checked
            ? "bg-primary border-primary"
            : "border-border"
        }`}
      >
        {checked && (
          <motion.svg
            initial={{ scale: 0 }}
            animate={{ scale: 1 }}
            className="w-3 h-3 text-primary-foreground"
            viewBox="0 0 12 12"
          >
            <path
              d="M2 6l3 3 5-5"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          </motion.svg>
        )}
      </div>
      <span
        className={`text-sm leading-relaxed ${
          checked ? "line-through text-muted-foreground" : ""
        }`}
      >
        {text}
      </span>
    </button>
  );
}

/* ============================================
   Cooking Mode
   ============================================ */
function CookingModeView({
  recipe,
  steps,
  ingredients,
  currentStep,
  setCurrentStep,
  onExit,
}: {
  recipe: Recipe;
  steps: string[];
  ingredients: string[];
  currentStep: number;
  setCurrentStep: (step: number) => void;
  onExit: () => void;
}) {
  const [showIngredients, setShowIngredients] = useState(false);

  return (
    <div className="fixed inset-0 z-50 bg-background cooking-mode flex flex-col">
      {/* Header */}
      <header className="px-5 pt-4 pb-3 flex items-center justify-between border-b border-border/50">
        <div className="flex items-center gap-3">
          <ChefHat className="w-5 h-5 text-primary" />
          <div>
            <p className="text-xs text-muted-foreground">Cooking</p>
            <p className="text-sm font-semibold truncate max-w-[200px]">
              {recipe.title}
            </p>
          </div>
        </div>
        <Button variant="ghost" size="icon-sm" onClick={onExit}>
          <X className="w-5 h-5" />
        </Button>
      </header>

      {/* Step indicator */}
      <div className="px-5 py-3 flex gap-1.5">
        {steps.map((_, i) => (
          <div
            key={i}
            className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
              i <= currentStep ? "bg-primary" : "bg-border"
            }`}
          />
        ))}
      </div>

      {/* Main content */}
      <div className="flex-1 overflow-y-auto px-5 py-6">
        <AnimatePresence mode="wait">
          {showIngredients ? (
            <motion.div
              key="ingredients"
              initial={{ opacity: 0, x: -20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              className="space-y-4"
            >
              <h2
                className="text-xl font-semibold"
                style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
              >
                Ingredients
              </h2>
              <div className="space-y-3">
                {ingredients.map((line, i) => (
                  <p key={i} className="text-base leading-relaxed">
                    {line}
                  </p>
                ))}
              </div>
            </motion.div>
          ) : (
            <motion.div
              key={`step-${currentStep}`}
              initial={{ opacity: 0, x: 20 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: -20 }}
              transition={{ duration: 0.2 }}
            >
              <p className="text-xs text-primary font-semibold mb-4 uppercase tracking-wide">
                Step {currentStep + 1} of {steps.length}
              </p>
              <p className="text-xl leading-relaxed font-medium step-active">
                {steps[currentStep]}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Bottom controls */}
      <div className="px-5 pb-8 pt-4 border-t border-border/50 space-y-4">
        {/* Timer UI (Optional) */}
        <KitchenTimer />

        {/* Ingredients toggle */}
        <Button
          variant="secondary"
          size="sm"
          className="w-full"
          onClick={() => setShowIngredients(!showIngredients)}
        >
          {showIngredients ? "Back to steps" : "View ingredients"}
        </Button>

        {/* Navigation */}
        {!showIngredients && (
          <div className="flex gap-3">
            <Button
              variant="outline"
              size="lg"
              className="flex-1"
              disabled={currentStep === 0}
              onClick={() => setCurrentStep(currentStep - 1)}
            >
              <ArrowUp className="w-4 h-4" />
              Previous
            </Button>
            {currentStep < steps.length - 1 ? (
              <Button
                size="lg"
                className="flex-1"
                onClick={() => setCurrentStep(currentStep + 1)}
              >
                Next
                <ArrowDown className="w-4 h-4" />
              </Button>
            ) : (
              <Button
                size="lg"
                className="flex-1"
                variant="warm"
                onClick={() => {
                  toast.success("Perfectly cooked!", {
                    description: `You've finished ${recipe.title}. Enjoy!`,
                    icon: <Sparkles className="w-4 h-4 text-warning" />,
                  });
                  onExit();
                }}
              >
                <Sparkles className="w-4 h-4" />
                Done!
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

/* ============================================
   Kitchen Timer Component
   ============================================ */
function KitchenTimer() {
  const [seconds, setSeconds] = useState(0);
  const [isActive, setIsActive] = useState(false);
  const [showPicker, setShowPicker] = useState(false);
  const timerRef = useRef<NodeJS.Timeout | null>(null);

  useEffect(() => {
    if (isActive && seconds > 0) {
      timerRef.current = setInterval(() => {
        setSeconds((s) => s - 1);
      }, 1000);
    } else if (seconds === 0 && isActive) {
      setIsActive(false);
      if (timerRef.current) clearInterval(timerRef.current);
      toast.success("Timer finished!", {
        description: "Your kitchen timer has ended.",
        duration: 5000,
      });
      // Play a subtle sound if possible or rely on toast
    }
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [isActive, seconds]);

  const formatTime = (s: number) => {
    const mins = Math.floor(s / 60);
    const secs = s % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const startTimer = (mins: number) => {
    setSeconds(mins * 60);
    setIsActive(true);
    setShowPicker(false);
  };

  if (!isActive && !showPicker) {
    return (
      <Button
        variant="ghost"
        size="sm"
        className="w-full h-12 rounded-xl bg-secondary/30 border border-dashed border-border"
        onClick={() => setShowPicker(true)}
      >
        <Clock className="w-4 h-4 mr-2 text-muted-foreground" />
        Set kitchen timer
      </Button>
    );
  }

  if (showPicker) {
    return (
      <div className="flex gap-2">
        {[1, 5, 10, 15, 30].map((m) => (
          <Button
            key={m}
            variant="secondary"
            size="sm"
            className="flex-1"
            onClick={() => startTimer(m)}
          >
            {m}m
          </Button>
        ))}
        <Button variant="ghost" size="sm" onClick={() => setShowPicker(false)}>
          <X className="w-4 h-4" />
        </Button>
      </div>
    );
  }

  return (
    <div className="flex items-center justify-between p-3 rounded-xl bg-primary/10 border border-primary/20">
      <div className="flex items-center gap-3">
        <div className="w-8 h-8 rounded-full bg-primary/20 flex items-center justify-center">
          <Clock className="w-4 h-4 text-primary animate-pulse" />
        </div>
        <div>
          <p className="text-[10px] font-bold text-primary uppercase tracking-wider">
            Timer Active
          </p>
          <p className="text-xl font-mono font-bold text-primary tabular-nums">
            {formatTime(seconds)}
          </p>
        </div>
      </div>
      <div className="flex gap-2">
        <Button
          size="sm"
          variant="secondary"
          className="h-9 px-3"
          onClick={() => setIsActive(!isActive)}
        >
          {isActive ? "Pause" : "Resume"}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          className="h-9 w-9 p-0 text-destructive"
          onClick={() => {
            setIsActive(false);
            setSeconds(0);
          }}
        >
          <X className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
}
