"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import type { Recipe, Category } from "@/lib/types";
import { ArrowLeft, Loader2, ImageIcon, X, Star, Save } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

const statusOptions = [
  { value: "not_tried", label: "Not Tried" },
  { value: "tried", label: "Tried" },
  { value: "perfected", label: "Perfected" },
];

export default function EditRecipePage() {
  const params = useParams();
  const router = useRouter();
  const cookbookId = params.id as string;
  const recipeId = params.recipeId as string;
  const { user } = useAuth();
  const supabase = createClient();

  const [recipe, setRecipe] = useState<Recipe | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  // Form state
  const [title, setTitle] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [method, setMethod] = useState("");
  const [prepTime, setPrepTime] = useState("");
  const [cookTime, setCookTime] = useState("");
  const [servings, setServings] = useState("");
  const [rating, setRating] = useState(0);
  const [status, setStatus] = useState("not_tried");
  const [difficulty, setDifficulty] = useState("");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [source, setSource] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);

  const fetchData = useCallback(async () => {
    const [{ data: recipeData }, { data: catsData }] = await Promise.all([
      supabase.from("recipes").select("*").eq("id", recipeId).single(),
      supabase.from("categories").select("*").eq("cookbook_id", cookbookId).order("sort_order"),
    ]);

    if (recipeData) {
      setRecipe(recipeData);
      setTitle(recipeData.title);
      setCategoryId(recipeData.category_id);
      setIngredients(recipeData.ingredients);
      setMethod(recipeData.method);
      setPrepTime(recipeData.prep_time?.toString() || "");
      setCookTime(recipeData.cooking_time?.toString() || "");
      setServings(recipeData.servings?.toString() || "");
      setRating(recipeData.rating || 0);
      setStatus(recipeData.status);
      setDifficulty(recipeData.difficulty || "");
      setNotes(recipeData.notes || "");
      setTags(recipeData.tags?.join(", ") || "");
      setSource(recipeData.source || "");
      setCoverPreview(recipeData.cover_image_url);
    }
    if (catsData) setCategories(catsData);
    setLoading(false);
  }, [recipeId, cookbookId, supabase]);

  useEffect(() => { fetchData(); }, [fetchData]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setCoverFile(file); setCoverPreview(URL.createObjectURL(file)); }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !recipe) return;
    setSaving(true);

    let coverUrl = recipe.cover_image_url;

    if (coverFile) {
      const ext = coverFile.name.split(".").pop();
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("recipe-images").upload(path, coverFile);
      if (!upErr) {
        const { data: { publicUrl } } = supabase.storage.from("recipe-images").getPublicUrl(path);
        coverUrl = publicUrl;
      }
    }

    const { error } = await supabase.from("recipes").update({
      title: title.trim(),
      category_id: categoryId,
      cover_image_url: coverUrl,
      ingredients: ingredients.trim(),
      method: method.trim(),
      prep_time: prepTime ? parseInt(prepTime) : null,
      cooking_time: cookTime ? parseInt(cookTime) : null,
      servings: servings ? parseInt(servings) : null,
      rating: rating || null,
      status,
      difficulty: difficulty || null,
      notes: notes.trim() || null,
      tags: tags ? tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
      source: source.trim() || null,
    }).eq("id", recipeId);

    if (error) {
      toast.error("Failed to save");
    } else {
      toast.success("Recipe saved!");
      router.back();
    }
    setSaving(false);
  };

  const handleMarkLastCooked = async () => {
    await supabase.from("recipes").update({ last_cooked_at: new Date().toISOString() }).eq("id", recipeId);
    toast.success("Marked as cooked today");
  };

  if (loading) {
    return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;
  }

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={() => router.back()}>
              <ArrowLeft className="w-4.5 h-4.5" />
            </Button>
            <div>
              <p className="text-xs text-primary font-medium">Editing</p>
              <h1 className="text-sm font-semibold truncate max-w-[180px]">{recipe?.title}</h1>
            </div>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" size="sm" className="text-xs" onClick={handleMarkLastCooked}>
              Cooked today
            </Button>
            <Button size="sm" className="text-xs" onClick={handleSave} disabled={saving}>
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              Save
            </Button>
          </div>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-6 pb-24">
        <form onSubmit={handleSave} className="space-y-5">
          {/* Cover image */}
          <div>
            <label htmlFor="edit-cover" className="block cursor-pointer">
              <div className="relative aspect-[16/9] rounded-xl bg-secondary border-2 border-dashed border-border hover:border-primary/40 transition-colors overflow-hidden">
                {coverPreview ? (
                  <>
                    <img src={coverPreview} alt="" className="w-full h-full object-cover" />
                    <button type="button" onClick={(e) => { e.preventDefault(); setCoverFile(null); setCoverPreview(null); }}
                      className="absolute top-2 right-2 w-7 h-7 bg-black/50 text-white rounded-full flex items-center justify-center">
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground">
                    <ImageIcon className="w-6 h-6" /><span className="text-xs">Add photo</span>
                  </div>
                )}
              </div>
            </label>
            <input id="edit-cover" type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </div>

          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} required /></div>

          <div className="space-y-2"><Label>Category</Label>
            <Select value={categoryId} onValueChange={setCategoryId}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
            </Select>
          </div>

          {/* Status & Rating */}
          <div className="grid grid-cols-2 gap-4">
            <div className="space-y-2"><Label>Status</Label>
              <Select value={status} onValueChange={setStatus}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>{statusOptions.map((s) => <SelectItem key={s.value} value={s.value}>{s.label}</SelectItem>)}</SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label>Rating</Label>
              <div className="flex gap-1 pt-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button key={star} type="button" onClick={() => setRating(rating === star ? 0 : star)}>
                    <Star className={`w-6 h-6 transition-colors ${star <= rating ? "fill-warning text-warning" : "text-border hover:text-warning/50"}`} />
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="space-y-2"><Label>Ingredients</Label><Textarea value={ingredients} onChange={(e) => setIngredients(e.target.value)} rows={6} placeholder="One per line" /></div>
          <div className="space-y-2"><Label>Method</Label><Textarea value={method} onChange={(e) => setMethod(e.target.value)} rows={8} placeholder="One step per line" /></div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2"><Label>Prep (min)</Label><Input type="number" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} /></div>
            <div className="space-y-2"><Label>Cook (min)</Label><Input type="number" value={cookTime} onChange={(e) => setCookTime(e.target.value)} /></div>
            <div className="space-y-2"><Label>Servings</Label><Input type="number" value={servings} onChange={(e) => setServings(e.target.value)} /></div>
          </div>

          <div className="space-y-2"><Label>Difficulty</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="easy">Easy</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="hard">Hard</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2"><Label>Notes</Label><Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Tips, variations..." /></div>
          <div className="space-y-2"><Label>Tags (comma-separated)</Label><Input value={tags} onChange={(e) => setTags(e.target.value)} placeholder="quick, weeknight, spicy" /></div>
          <div className="space-y-2"><Label>Source</Label><Input value={source} onChange={(e) => setSource(e.target.value)} placeholder="URL or book name" /></div>

          <Button type="submit" className="w-full" size="lg" disabled={saving || !title.trim()}>
            {saving ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : "Save recipe"}
          </Button>
        </form>
      </main>
    </div>
  );
}
