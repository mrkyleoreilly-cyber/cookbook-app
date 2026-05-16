"use client";

import { useEffect, useState, useCallback } from "react";
import { useParams, useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/components/providers/auth-provider";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import type { Cookbook, Category } from "@/lib/types";
import { getInitials, pluralize } from "@/lib/utils";
import {
  ArrowLeft,
  Plus,
  BookOpen,
  Search,
  Loader2,
  UtensilsCrossed,
  Pencil,
  X,
  Users,
  ImageIcon,
  ChevronRight,
} from "lucide-react";
import Link from "next/link";
import { toast } from "sonner";

export default function CookbookDetailPage() {
  const params = useParams();
  const router = useRouter();
  const cookbookId = params.id as string;
  const { user } = useAuth();
  const supabase = createClient();

  const [cookbook, setCookbook] = useState<Cookbook | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCover, setShowCover] = useState(true);
  const [coverReady, setCoverReady] = useState(false);
  const [showCreateCategory, setShowCreateCategory] = useState(false);
  const [showInvite, setShowInvite] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);

  const fetchCookbook = useCallback(async () => {
    const { data } = await supabase
      .from("cookbooks")
      .select(`
        *,
        cookbook_memberships(
          id, user_id, role,
          users:user_id(id, full_name, email, avatar_url)
        )
      `)
      .eq("id", cookbookId)
      .single();

    if (data) setCookbook(data);
  }, [cookbookId, supabase]);

  const fetchCategories = useCallback(async () => {
    const { data } = await supabase
      .from("categories")
      .select("*")
      .eq("cookbook_id", cookbookId)
      .order("sort_order", { ascending: true });

    if (data) {
      // Get recipe counts per category
      const { data: recipes } = await supabase
        .from("recipes")
        .select("category_id")
        .eq("cookbook_id", cookbookId);

      const countMap: Record<string, number> = {};
      recipes?.forEach((r) => {
        countMap[r.category_id] = (countMap[r.category_id] || 0) + 1;
      });

      setCategories(
        data.map((c) => ({ ...c, recipe_count: countMap[c.id] || 0 }))
      );
    }
    setLoading(false);
  }, [cookbookId, supabase]);

  useEffect(() => {
    fetchCookbook();
    fetchCategories();
  }, [fetchCookbook, fetchCategories]);

  // Realtime
  useEffect(() => {
    const channel = supabase
      .channel(`cookbook-${cookbookId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "categories",
          filter: `cookbook_id=eq.${cookbookId}`,
        },
        () => fetchCategories()
      )
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "recipes",
          filter: `cookbook_id=eq.${cookbookId}`,
        },
        () => fetchCategories()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [cookbookId, supabase, fetchCategories]);

  // Show cover animation
  useEffect(() => {
    const timer = setTimeout(() => setCoverReady(true), 100);
    return () => clearTimeout(timer);
  }, []);

  const filteredCategories = categories.filter((c) =>
    c.name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const members = (cookbook as any)?.cookbook_memberships || [];

  // Full-screen cover view
  if (showCover && cookbook) {
    return (
      <AnimatePresence>
        <motion.div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center bg-background cursor-pointer"
          onClick={() => setShowCover(false)}
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
        >
          {/* Cover background */}
          <div className="absolute inset-0 overflow-hidden">
            {cookbook.cover_image_url ? (
              <>
                <img
                  src={cookbook.cover_image_url}
                  alt=""
                  className="w-full h-full object-cover blur-xl scale-110 opacity-30"
                />
                <div className="absolute inset-0 bg-background/60" />
              </>
            ) : (
              <div className="absolute inset-0 bg-gradient-to-b from-primary/5 to-background" />
            )}
          </div>

          {/* Cover card */}
          <motion.div
            initial={{ scale: 0.9, opacity: 0, y: 20 }}
            animate={
              coverReady
                ? { scale: 1, opacity: 1, y: 0 }
                : { scale: 0.9, opacity: 0, y: 20 }
            }
            transition={{ duration: 0.6, ease: [0.25, 0.46, 0.45, 0.94] }}
            className="relative z-10 w-full max-w-xs mx-auto px-5"
          >
            <div className="aspect-[3/4] rounded-2xl overflow-hidden shadow-2xl shadow-primary/15 bg-card border border-border/50">
              {cookbook.cover_image_url ? (
                <img
                  src={cookbook.cover_image_url}
                  alt={cookbook.title}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-secondary via-muted to-secondary p-8">
                  <BookOpen className="w-16 h-16 text-primary/20 mb-6" />
                  <h2
                    className="text-xl font-semibold text-center text-foreground/80 leading-tight"
                    style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                  >
                    {cookbook.title}
                  </h2>
                  {cookbook.description && (
                    <p className="text-sm text-muted-foreground text-center mt-3 line-clamp-2">
                      {cookbook.description}
                    </p>
                  )}
                </div>
              )}
            </div>

            {cookbook.cover_image_url && (
              <div className="text-center mt-6">
                <h2
                  className="text-xl font-semibold text-foreground"
                  style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
                >
                  {cookbook.title}
                </h2>
              </div>
            )}
          </motion.div>

          {/* Tap hint */}
          <motion.p
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ delay: 0.8 }}
            className="relative z-10 text-xs text-muted-foreground mt-8"
          >
            Tap anywhere to open
          </motion.p>
        </motion.div>
      </AnimatePresence>
    );
  }

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      transition={{ duration: 0.3 }}
      className="min-h-screen bg-background"
    >
      {/* Header */}
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => router.push("/cookbooks")}
            >
              <ArrowLeft className="w-4.5 h-4.5" />
            </Button>
            <h1 className="text-base font-semibold truncate max-w-[180px]">
              {cookbook?.title}
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSearch(!showSearch)}
            >
              <Search className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowInvite(true)}
            >
              <Users className="w-4 h-4" />
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="text-xs"
              onClick={() => router.push(`/cookbooks/${cookbookId}/edit`)}
            >
              <Pencil className="w-3.5 h-3.5" />
              Edit
            </Button>
          </div>
        </div>

        {/* Search */}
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
                    placeholder="Search categories..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="pl-10 bg-secondary/50 border-0"
                    autoFocus
                  />
                </div>
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </header>

      {/* Categories */}
      <main className="max-w-2xl mx-auto px-5 py-6 pb-24">
        {/* Members strip */}
        {members.length > 1 && (
          <div className="flex items-center gap-2 mb-6 pb-5 border-b border-border/50">
            <div className="flex -space-x-2">
              {members.slice(0, 5).map((m: any) => (
                <Avatar key={m.id} className="w-7 h-7 border-2 border-background">
                  <AvatarImage src={m.users?.avatar_url} />
                  <AvatarFallback className="text-[10px]">
                    {getInitials(m.users?.full_name || "?")}
                  </AvatarFallback>
                </Avatar>
              ))}
            </div>
            <span className="text-xs text-muted-foreground">
              {pluralize(members.length, "member")}
            </span>
          </div>
        )}

        {categories.length === 0 ? (
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center text-center pt-16"
          >
            <div className="w-16 h-16 rounded-2xl bg-primary/8 flex items-center justify-center mb-5">
              <UtensilsCrossed className="w-8 h-8 text-primary/50" />
            </div>
            <h2 className="text-lg font-semibold mb-1.5">No categories yet</h2>
            <p className="text-sm text-muted-foreground max-w-xs mb-6">
              Organize your recipes into categories like Breakfast, Pasta, or
              Desserts.
            </p>
            <Button onClick={() => setShowCreateCategory(true)}>
              <Plus className="w-4 h-4" />
              Add category
            </Button>
          </motion.div>
        ) : (
          <div className="space-y-3 stagger-children">
            {filteredCategories.map((category) => (
              <Link
                key={category.id}
                href={`/cookbooks/${cookbookId}/categories/${category.id}`}
              >
                <motion.div
                  className="flex items-center gap-4 p-4 rounded-2xl bg-card border border-border/60 hover:bg-secondary/30 transition-colors touch-feedback cursor-pointer"
                  whileTap={{ scale: 0.98 }}
                >
                  {/* Category image */}
                  <div className="w-14 h-14 rounded-xl bg-secondary overflow-hidden flex-shrink-0">
                    {category.image_url ? (
                      <img
                        src={category.image_url}
                        alt={category.name}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <div className="w-full h-full flex items-center justify-center">
                        <UtensilsCrossed className="w-6 h-6 text-muted-foreground/40" />
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h3 className="font-medium text-sm">{category.name}</h3>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      {pluralize(category.recipe_count || 0, "recipe")}
                    </p>
                  </div>

                  <ChevronRight className="w-4 h-4 text-muted-foreground/50" />
                </motion.div>
              </Link>
            ))}
          </div>
        )}
      </main>

      {/* FAB for adding category */}
      {categories.length > 0 && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="fixed bottom-6 right-5 z-30"
        >
          <Button
            onClick={() => setShowCreateCategory(true)}
            size="icon-lg"
            className="rounded-full shadow-lg shadow-primary/20"
          >
            <Plus className="w-5 h-5" />
          </Button>
        </motion.div>
      )}

      {/* Create category dialog */}
      <CreateCategoryDialog
        open={showCreateCategory}
        onOpenChange={setShowCreateCategory}
        cookbookId={cookbookId}
        onCreated={fetchCategories}
        sortOrder={categories.length}
      />

      {/* Invite dialog */}
      <InviteDialog
        open={showInvite}
        onOpenChange={setShowInvite}
        cookbookId={cookbookId}
        members={members}
      />
    </motion.div>
  );
}

/* ============================================
   Create Category Dialog
   ============================================ */
function CreateCategoryDialog({
  open,
  onOpenChange,
  cookbookId,
  onCreated,
  sortOrder,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cookbookId: string;
  onCreated: () => void;
  sortOrder: number;
}) {
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const supabase = createClient();

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setLoading(true);

    const { error } = await supabase.from("categories").insert({
      cookbook_id: cookbookId,
      name: name.trim(),
      sort_order: sortOrder,
    });

    if (error) {
      toast.error("Failed to create category");
    } else {
      toast.success("Category created");
      onOpenChange(false);
      setName("");
      onCreated();
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[400px]">
        <DialogHeader>
          <DialogTitle>New category</DialogTitle>
          <DialogDescription>
            Add a category to organize your recipes
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleCreate} className="space-y-5">
          <div className="space-y-2">
            <Label htmlFor="cat-name">Name</Label>
            <Input
              id="cat-name"
              placeholder="e.g. Breakfast, Pasta, BBQ..."
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              autoFocus
            />
          </div>
          <Button
            type="submit"
            className="w-full"
            disabled={loading || !name.trim()}
          >
            {loading ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              "Create category"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/* ============================================
   Invite Dialog
   ============================================ */
function InviteDialog({
  open,
  onOpenChange,
  cookbookId,
  members,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  cookbookId: string;
  members: any[];
}) {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [invites, setInvites] = useState<any[]>([]);
  const { user } = useAuth();
  const supabase = createClient();

  useEffect(() => {
    if (open) {
      fetchInvites();
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const fetchInvites = async () => {
    const { data } = await supabase
      .from("cookbook_invites")
      .select("*")
      .eq("cookbook_id", cookbookId)
      .eq("status", "pending");
    setInvites(data || []);
  };

  const handleInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim() || !user) return;
    setLoading(true);

    const { error } = await supabase.from("cookbook_invites").insert({
      cookbook_id: cookbookId,
      invited_email: email.trim().toLowerCase(),
      invited_by: user.id,
    });

    if (error) {
      if (error.code === "23505") {
        toast.error("Already invited");
      } else {
        toast.error("Failed to send invite");
      }
    } else {
      toast.success(`Invite sent to ${email}`);
      setEmail("");
      fetchInvites();
    }
    setLoading(false);
  };

  const handleRevokeInvite = async (inviteId: string) => {
    await supabase.from("cookbook_invites").delete().eq("id", inviteId);
    toast.success("Invite revoked");
    fetchInvites();
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>Members & Invites</DialogTitle>
          <DialogDescription>
            Manage who has access to this cookbook
          </DialogDescription>
        </DialogHeader>

        {/* Current members */}
        <div className="space-y-2">
          <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
            Members
          </p>
          {members.map((m: any) => (
            <div key={m.id} className="flex items-center gap-3 py-2">
              <Avatar className="w-8 h-8">
                <AvatarImage src={m.users?.avatar_url} />
                <AvatarFallback className="text-xs">
                  {getInitials(m.users?.full_name || "?")}
                </AvatarFallback>
              </Avatar>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium truncate">
                  {m.users?.full_name}
                </p>
                <p className="text-xs text-muted-foreground">{m.role}</p>
              </div>
            </div>
          ))}
        </div>

        {/* Pending invites */}
        {invites.length > 0 && (
          <div className="space-y-2">
            <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide">
              Pending
            </p>
            {invites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center justify-between py-2"
              >
                <p className="text-sm text-muted-foreground truncate">
                  {invite.invited_email}
                </p>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => handleRevokeInvite(invite.id)}
                  className="text-destructive text-xs"
                >
                  Revoke
                </Button>
              </div>
            ))}
          </div>
        )}

        {/* Invite form */}
        <form onSubmit={handleInvite} className="flex gap-2">
          <Input
            placeholder="Email address"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            className="flex-1"
          />
          <Button type="submit" disabled={loading || !email.trim()}>
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : "Invite"}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
