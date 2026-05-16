"use client";

import { Suspense, useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from "@/components/ui/dialog";
import type { Cookbook, Category, Recipe } from "@/lib/types";
import { pluralize } from "@/lib/utils";
import { ArrowLeft, Plus, Loader2, Trash2, ImageIcon, X, GripVertical, Pencil, Save, UtensilsCrossed } from "lucide-react";
import { toast } from "sonner";
import { motion } from "framer-motion";

function EditCookbookContent() {
  const params = useParams();
  const router = useRouter();
  const cookbookId = params.id as string;
  const { user } = useAuth();
  const supabase = createClient();

  const [cookbook, setCookbook] = useState<Cookbook | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingCookbook, setEditingCookbook] = useState(false);
  const [showAddRecipe, setShowAddRecipe] = useState(false);
  const [addRecipeCategoryId, setAddRecipeCategoryId] = useState<string | null>(null);
  const [editingCategory, setEditingCategory] = useState<Category | null>(null);
  const [showAddCategory, setShowAddCategory] = useState(false);

  const fetchData = useCallback(async () => {
    const { data: cb } = await supabase.from("cookbooks").select("*").eq("id", cookbookId).single();
    if (cb) setCookbook(cb);

    const { data: cats } = await supabase.from("categories").select("*").eq("cookbook_id", cookbookId).order("sort_order");
    if (cats) {
      const { data: recipes } = await supabase.from("recipes").select("category_id").eq("cookbook_id", cookbookId);
      const countMap: Record<string, number> = {};
      recipes?.forEach((r) => { countMap[r.category_id] = (countMap[r.category_id] || 0) + 1; });
      setCategories(cats.map((c) => ({ ...c, recipe_count: countMap[c.id] || 0 })));
    }
    setLoading(false);
  }, [cookbookId, supabase]);

  useEffect(() => { fetchData(); }, [fetchData]);

  // Check URL for addRecipe param
  useEffect(() => {
    const urlParams = new URLSearchParams(window.location.search);
    const addRecipe = urlParams.get("addRecipe");
    if (addRecipe) { setAddRecipeCategoryId(addRecipe); setShowAddRecipe(true); }
  }, []);

  const handleDeleteCategory = async (catId: string) => {
    if (!confirm("Delete this category and all its recipes?")) return;
    await supabase.from("categories").delete().eq("id", catId);
    toast.success("Category deleted");
    fetchData();
  };

  if (loading) return <div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>;

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button variant="ghost" size="icon-sm" onClick={() => router.push(`/cookbooks/${cookbookId}`)}>
              <ArrowLeft className="w-4.5 h-4.5" />
            </Button>
            <div>
              <p className="text-xs text-primary font-medium">Editing</p>
              <h1 className="text-sm font-semibold truncate max-w-[180px]">{cookbook?.title}</h1>
            </div>
          </div>
          <Button variant="ghost" size="sm" className="text-xs" onClick={() => setEditingCookbook(true)}>
            <Pencil className="w-3.5 h-3.5" /> Details
          </Button>
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-6 pb-24 space-y-6">
        {/* Categories management */}
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold">Categories</h2>
          <Button variant="secondary" size="sm" onClick={() => setShowAddCategory(true)}>
            <Plus className="w-3.5 h-3.5" /> Add
          </Button>
        </div>

        {categories.length === 0 ? (
          <div className="text-center py-12">
            <UtensilsCrossed className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No categories yet</p>
            <Button variant="secondary" size="sm" className="mt-4" onClick={() => setShowAddCategory(true)}>
              <Plus className="w-3.5 h-3.5" /> Add category
            </Button>
          </div>
        ) : (
          <div className="space-y-3">
            {categories.map((cat) => (
              <CategoryEditCard key={cat.id} category={cat} cookbookId={cookbookId}
                onEdit={() => setEditingCategory(cat)}
                onDelete={() => handleDeleteCategory(cat.id)}
                onAddRecipe={() => { setAddRecipeCategoryId(cat.id); setShowAddRecipe(true); }}
                onRefresh={fetchData}
              />
            ))}
          </div>
        )}
      </main>

      {/* Edit cookbook details dialog */}
      <EditCookbookDialog open={editingCookbook} onOpenChange={setEditingCookbook} cookbook={cookbook} onSaved={fetchData} />

      {/* Add category dialog */}
      <AddCategoryDialog open={showAddCategory} onOpenChange={setShowAddCategory} cookbookId={cookbookId} sortOrder={categories.length} onCreated={fetchData} />

      {/* Edit category dialog */}
      {editingCategory && (
        <EditCategoryDialog open={!!editingCategory} onOpenChange={(o) => !o && setEditingCategory(null)} category={editingCategory} onSaved={fetchData} />
      )}

      {/* Add recipe dialog */}
      <AddRecipeDialog open={showAddRecipe} onOpenChange={(o) => { setShowAddRecipe(o); if (!o) setAddRecipeCategoryId(null); }}
        cookbookId={cookbookId} categoryId={addRecipeCategoryId} categories={categories} onCreated={fetchData} />
    </div>
  );
}

function CategoryEditCard({ category, cookbookId, onEdit, onDelete, onAddRecipe, onRefresh }: {
  category: Category; cookbookId: string; onEdit: () => void; onDelete: () => void; onAddRecipe: () => void; onRefresh: () => void;
}) {
  const [recipes, setRecipes] = useState<Recipe[]>([]);
  const [expanded, setExpanded] = useState(false);
  const supabase = createClient();
  const router = useRouter();

  const fetchRecipes = async () => {
    const { data } = await supabase.from("recipes").select("*").eq("category_id", category.id).order("sort_order");
    if (data) setRecipes(data);
  };

  useEffect(() => { if (expanded) fetchRecipes(); }, [expanded]);

  const handleDeleteRecipe = async (recipeId: string) => {
    if (!confirm("Delete this recipe?")) return;
    await supabase.from("recipes").delete().eq("id", recipeId);
    toast.success("Recipe deleted");
    fetchRecipes();
    onRefresh();
  };

  return (
    <div className="rounded-2xl border border-border/60 bg-card overflow-hidden">
      <button onClick={() => setExpanded(!expanded)} className="w-full flex items-center gap-3 p-4 text-left hover:bg-secondary/30 transition-colors">
        <div className="w-10 h-10 rounded-lg bg-secondary flex items-center justify-center flex-shrink-0">
          <UtensilsCrossed className="w-5 h-5 text-muted-foreground/50" />
        </div>
        <div className="flex-1 min-w-0">
          <h3 className="font-medium text-sm">{category.name}</h3>
          <p className="text-xs text-muted-foreground">{pluralize(category.recipe_count || 0, "recipe")}</p>
        </div>
        <div className="flex gap-1">
          <Button variant="ghost" size="icon-sm" onClick={(e) => { e.stopPropagation(); onEdit(); }}><Pencil className="w-3.5 h-3.5" /></Button>
          <Button variant="ghost" size="icon-sm" onClick={(e) => { e.stopPropagation(); onDelete(); }} className="text-destructive"><Trash2 className="w-3.5 h-3.5" /></Button>
        </div>
      </button>

      {expanded && (
        <motion.div initial={{ height: 0 }} animate={{ height: "auto" }} className="border-t border-border/50">
          <div className="p-3 space-y-1.5">
            {recipes.map((recipe) => (
              <div key={recipe.id} className="flex items-center gap-3 p-2.5 rounded-lg hover:bg-secondary/30 transition-colors">
                <span className="text-sm flex-1 truncate">{recipe.title}</span>
                <Button variant="ghost" size="icon-sm" onClick={() => router.push(`/cookbooks/${cookbookId}/recipes/${recipe.id}/edit`)}>
                  <Pencil className="w-3 h-3" />
                </Button>
                <Button variant="ghost" size="icon-sm" className="text-destructive" onClick={() => handleDeleteRecipe(recipe.id)}>
                  <Trash2 className="w-3 h-3" />
                </Button>
              </div>
            ))}
            <Button variant="ghost" size="sm" className="w-full text-primary text-xs" onClick={onAddRecipe}>
              <Plus className="w-3.5 h-3.5" /> Add recipe
            </Button>
          </div>
        </motion.div>
      )}
    </div>
  );
}

function EditCookbookDialog({ open, onOpenChange, cookbook, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; cookbook: Cookbook | null; onSaved: () => void; }) {
  const [title, setTitle] = useState(cookbook?.title || "");
  const [description, setDescription] = useState(cookbook?.description || "");
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  useEffect(() => { if (cookbook) { setTitle(cookbook.title); setDescription(cookbook.description || ""); } }, [cookbook]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cookbook) return;
    setLoading(true);
    await supabase.from("cookbooks").update({ title: title.trim(), description: description.trim() || null }).eq("id", cookbook.id);
    toast.success("Cookbook updated");
    onOpenChange(false);
    onSaved();
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent><DialogHeader><DialogTitle>Edit cookbook</DialogTitle><DialogDescription>Update your cookbook details</DialogDescription></DialogHeader>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2"><Label>Title</Label><Input value={title} onChange={(e) => setTitle(e.target.value)} required /></div>
          <div className="space-y-2"><Label>Description</Label><Textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} /></div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save changes"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddCategoryDialog({ open, onOpenChange, cookbookId, sortOrder, onCreated }: { open: boolean; onOpenChange: (o: boolean) => void; cookbookId: string; sortOrder: number; onCreated: () => void; }) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    const { error } = await supabase.from("categories").insert({ cookbook_id: cookbookId, name: name.trim(), sort_order: sortOrder });
    if (error) toast.error("Failed to create"); else { toast.success("Category added"); onOpenChange(false); setName(""); onCreated(); }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent><DialogHeader><DialogTitle>New category</DialogTitle><DialogDescription>Add a category</DialogDescription></DialogHeader>
        <form onSubmit={handleCreate} className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input placeholder="e.g. Breakfast" value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></div>
          <Button type="submit" className="w-full" disabled={loading || !name.trim()}>{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Create"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function EditCategoryDialog({ open, onOpenChange, category, onSaved }: { open: boolean; onOpenChange: (o: boolean) => void; category: Category; onSaved: () => void; }) {
  const [name, setName] = useState(category.name);
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    await supabase.from("categories").update({ name: name.trim() }).eq("id", category.id);
    toast.success("Category updated");
    onOpenChange(false);
    onSaved();
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent><DialogHeader><DialogTitle>Edit category</DialogTitle><DialogDescription>Rename this category</DialogDescription></DialogHeader>
        <form onSubmit={handleSave} className="space-y-4">
          <div className="space-y-2"><Label>Name</Label><Input value={name} onChange={(e) => setName(e.target.value)} required autoFocus /></div>
          <Button type="submit" className="w-full" disabled={loading}>{loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Save"}</Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function AddRecipeDialog({ open, onOpenChange, cookbookId, categoryId, categories, onCreated }: {
  open: boolean; onOpenChange: (o: boolean) => void; cookbookId: string; categoryId: string | null; categories: Category[]; onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [selCat, setSelCat] = useState(categoryId || "");
  const [ingredients, setIngredients] = useState("");
  const [method, setMethod] = useState("");
  const [prepTime, setPrepTime] = useState("");
  const [cookTime, setCookTime] = useState("");
  const [servings, setServings] = useState("");
  const [difficulty, setDifficulty] = useState("");
  const [notes, setNotes] = useState("");
  const [tags, setTags] = useState("");
  const [source, setSource] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const supabase = createClient();

  useEffect(() => { if (categoryId) setSelCat(categoryId); }, [categoryId]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) { setCoverFile(file); setCoverPreview(URL.createObjectURL(file)); }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim() || !selCat) return;
    setLoading(true);

    let coverUrl = null;
    if (coverFile) {
      const ext = coverFile.name.split(".").pop();
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: upErr } = await supabase.storage.from("recipe-images").upload(path, coverFile);
      if (!upErr) { const { data: { publicUrl } } = supabase.storage.from("recipe-images").getPublicUrl(path); coverUrl = publicUrl; }
    }

    const { error } = await supabase.from("recipes").insert({
      cookbook_id: cookbookId, category_id: selCat, title: title.trim(), cover_image_url: coverUrl,
      ingredients: ingredients.trim(), method: method.trim(),
      prep_time: prepTime ? parseInt(prepTime) : null, cooking_time: cookTime ? parseInt(cookTime) : null,
      servings: servings ? parseInt(servings) : null, difficulty: difficulty || null,
      notes: notes.trim() || null, tags: tags ? tags.split(",").map((t) => t.trim()).filter(Boolean) : [],
      source: source.trim() || null, created_by: user.id, status: "not_tried", sort_order: 0,
    });

    if (error) toast.error("Failed to create recipe");
    else {
      toast.success("Recipe added!");
      onOpenChange(false);
      setTitle(""); setIngredients(""); setMethod(""); setPrepTime(""); setCookTime("");
      setServings(""); setDifficulty(""); setNotes(""); setTags(""); setSource("");
      setCoverFile(null); setCoverPreview(null);
      onCreated();
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[500px]">
        <DialogHeader><DialogTitle>New recipe</DialogTitle><DialogDescription>Add a recipe to your cookbook</DialogDescription></DialogHeader>
        <form onSubmit={handleCreate} className="space-y-4">
          {/* Cover image */}
          <div>
            <label htmlFor="recipe-cover" className="block cursor-pointer">
              <div className="relative aspect-[16/9] rounded-xl bg-secondary border-2 border-dashed border-border hover:border-primary/40 transition-colors overflow-hidden">
                {coverPreview ? (
                  <><img src={coverPreview} alt="" className="w-full h-full object-cover" />
                  <button type="button" onClick={(e) => { e.preventDefault(); setCoverFile(null); setCoverPreview(null); }} className="absolute top-2 right-2 w-7 h-7 bg-black/50 text-white rounded-full flex items-center justify-center"><X className="w-3.5 h-3.5" /></button></>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground"><ImageIcon className="w-6 h-6" /><span className="text-xs">Add photo</span></div>
                )}
              </div>
            </label>
            <input id="recipe-cover" type="file" accept="image/*" className="hidden" onChange={handleFileChange} />
          </div>

          <div className="space-y-2"><Label>Title *</Label><Input placeholder="Recipe name" value={title} onChange={(e) => setTitle(e.target.value)} required autoFocus /></div>

          {!categoryId && (
            <div className="space-y-2"><Label>Category *</Label>
              <Select value={selCat} onValueChange={setSelCat}>
                <SelectTrigger><SelectValue placeholder="Select category" /></SelectTrigger>
                <SelectContent>{categories.map((c) => <SelectItem key={c.id} value={c.id}>{c.name}</SelectItem>)}</SelectContent>
              </Select>
            </div>
          )}

          <div className="space-y-2"><Label>Ingredients</Label><Textarea placeholder="One ingredient per line" value={ingredients} onChange={(e) => setIngredients(e.target.value)} rows={5} /></div>
          <div className="space-y-2"><Label>Method</Label><Textarea placeholder="One step per line" value={method} onChange={(e) => setMethod(e.target.value)} rows={5} /></div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-2"><Label>Prep (min)</Label><Input type="number" value={prepTime} onChange={(e) => setPrepTime(e.target.value)} /></div>
            <div className="space-y-2"><Label>Cook (min)</Label><Input type="number" value={cookTime} onChange={(e) => setCookTime(e.target.value)} /></div>
            <div className="space-y-2"><Label>Servings</Label><Input type="number" value={servings} onChange={(e) => setServings(e.target.value)} /></div>
          </div>

          <div className="space-y-2"><Label>Difficulty</Label>
            <Select value={difficulty} onValueChange={setDifficulty}>
              <SelectTrigger><SelectValue placeholder="Select" /></SelectTrigger>
              <SelectContent><SelectItem value="easy">Easy</SelectItem><SelectItem value="medium">Medium</SelectItem><SelectItem value="hard">Hard</SelectItem></SelectContent>
            </Select>
          </div>

          <div className="space-y-2"><Label>Notes</Label><Textarea placeholder="Tips, variations..." value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} /></div>
          <div className="space-y-2"><Label>Tags (comma-separated)</Label><Input placeholder="quick, weeknight, spicy" value={tags} onChange={(e) => setTags(e.target.value)} /></div>
          <div className="space-y-2"><Label>Source</Label><Input placeholder="URL or book name" value={source} onChange={(e) => setSource(e.target.value)} /></div>

          <Button type="submit" className="w-full" size="lg" disabled={loading || !title.trim() || !selCat}>
            {loading ? <><Loader2 className="w-4 h-4 animate-spin" /> Saving...</> : "Add recipe"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export default function EditCookbookPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}>
      <EditCookbookContent />
    </Suspense>
  );
}
