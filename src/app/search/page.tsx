"use client";

import { Suspense } from "react";
import { useEffect, useState, useCallback } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import type { Recipe } from "@/lib/types";
import { formatDuration } from "@/lib/utils";
import { ArrowLeft, Search, Loader2, Clock, Star, CheckCircle2, Sparkles, Circle, UtensilsCrossed, X } from "lucide-react";
import Link from "next/link";
import { motion } from "framer-motion";

function SearchContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { user } = useAuth();
  const supabase = createClient();
  const [query, setQuery] = useState(searchParams.get("q") || "");
  const [results, setResults] = useState<(Recipe & { cookbook_title?: string })[]>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [filter, setFilter] = useState<string>("all");

  const doSearch = useCallback(async (q: string) => {
    if (!q.trim() || !user) { setResults([]); return; }
    setLoading(true);
    setSearched(true);

    const { data: memberships } = await supabase.from("cookbook_memberships").select("cookbook_id").eq("user_id", user.id);
    if (!memberships?.length) { setResults([]); setLoading(false); return; }
    const cbIds = memberships.map((m) => m.cookbook_id);

    let queryBuilder = supabase.from("recipes").select("*, cookbook:cookbook_id(title)").in("cookbook_id", cbIds).ilike("title", `%${q}%`);
    if (filter === "perfected") queryBuilder = queryBuilder.eq("status", "perfected");
    if (filter === "tried") queryBuilder = queryBuilder.eq("status", "tried");

    const { data } = await queryBuilder.limit(50);
    setResults((data || []).map((r: any) => ({ ...r, cookbook_title: r.cookbook?.title })));
    setLoading(false);
  }, [user, supabase, filter]);

  useEffect(() => {
    const timer = setTimeout(() => { if (query.trim()) doSearch(query); }, 300);
    return () => clearTimeout(timer);
  }, [query, doSearch]);

  const statusIcon = { not_tried: Circle, tried: CheckCircle2, perfected: Sparkles };
  const statusColor = { not_tried: "text-muted-foreground", tried: "text-warning", perfected: "text-success" };

  return (
    <div className="min-h-screen bg-background">
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center gap-3">
          <Button variant="ghost" size="icon-sm" onClick={() => router.back()}><ArrowLeft className="w-4.5 h-4.5" /></Button>
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
            <Input placeholder="Search all recipes..." value={query} onChange={(e) => setQuery(e.target.value)} className="pl-10 bg-secondary/50 border-0" autoFocus />
            {query && <button onClick={() => { setQuery(""); setResults([]); setSearched(false); }} className="absolute right-3 top-1/2 -translate-y-1/2"><X className="w-4 h-4 text-muted-foreground" /></button>}
          </div>
        </div>
        <div className="max-w-2xl mx-auto px-5 pb-3 flex gap-2">
          {[{ val: "all", label: "All" }, { val: "tried", label: "Tried" }, { val: "perfected", label: "Perfected" }].map((f) => (
            <button key={f.val} onClick={() => setFilter(f.val)}
              className={`text-xs px-3 py-1.5 rounded-full transition-colors ${filter === f.val ? "bg-primary text-primary-foreground" : "bg-secondary text-muted-foreground"}`}>
              {f.label}
            </button>
          ))}
        </div>
      </header>

      <main className="max-w-2xl mx-auto px-5 py-5">
        {loading ? (
          <div className="flex justify-center py-16"><Loader2 className="w-5 h-5 animate-spin text-primary" /></div>
        ) : results.length === 0 && searched ? (
          <div className="text-center py-16">
            <UtensilsCrossed className="w-10 h-10 text-muted-foreground/30 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">No recipes found for &ldquo;{query}&rdquo;</p>
          </div>
        ) : !searched ? (
          <div className="text-center py-16">
            <Search className="w-10 h-10 text-muted-foreground/20 mx-auto mb-3" />
            <p className="text-sm text-muted-foreground">Search across all your cookbooks</p>
          </div>
        ) : (
          <div className="space-y-3">
            {results.map((recipe) => {
              const Icon = statusIcon[recipe.status];
              const totalTime = (recipe.prep_time || 0) + (recipe.cooking_time || 0);
              return (
                <Link key={recipe.id} href={`/cookbooks/${recipe.cookbook_id}/recipes/${recipe.id}`}>
                  <motion.div className="flex gap-4 p-4 rounded-2xl bg-card border border-border/60 hover:bg-secondary/30 transition-colors" whileTap={{ scale: 0.98 }}>
                    <div className="w-16 h-16 rounded-xl bg-secondary overflow-hidden flex-shrink-0">
                      {recipe.cover_image_url ? <img src={recipe.cover_image_url} alt="" className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center"><UtensilsCrossed className="w-5 h-5 text-muted-foreground/30" /></div>}
                    </div>
                    <div className="flex-1 min-w-0">
                      <h3 className="font-medium text-sm truncate">{recipe.title}</h3>
                      <p className="text-xs text-muted-foreground mt-0.5">{recipe.cookbook_title}</p>
                      <div className="flex items-center gap-3 mt-1.5">
                        {totalTime > 0 && <span className="flex items-center gap-1 text-xs text-muted-foreground"><Clock className="w-3 h-3" />{formatDuration(totalTime)}</span>}
                        <span className={`flex items-center gap-1 text-xs ${statusColor[recipe.status]}`}><Icon className="w-3 h-3" /></span>
                      </div>
                    </div>
                  </motion.div>
                </Link>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}

export default function SearchPage() {
  return (
    <Suspense fallback={<div className="min-h-screen flex items-center justify-center"><Loader2 className="w-6 h-6 animate-spin text-primary" /></div>}>
      <SearchContent />
    </Suspense>
  );
}
