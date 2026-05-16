"use client";

import { useEffect, useState, useCallback } from "react";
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
import { Textarea } from "@/components/ui/textarea";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import type { Cookbook } from "@/lib/types";
import { getInitials, pluralize } from "@/lib/utils";
import {
  Plus,
  Search,
  BookOpen,
  Loader2,
  ImageIcon,
  X,
  LogOut,
  User,
  ChefHat,
  MoreHorizontal,
  Pencil,
  Trash2,
  Users,
  Mail,
} from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { toast } from "sonner";

export default function CookbooksPage() {
  const { user, profile, signOut } = useAuth();
  const [cookbooks, setCookbooks] = useState<Cookbook[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [showSearch, setShowSearch] = useState(false);
  const [showCreate, setShowCreate] = useState(false);
  const [showInvites, setShowInvites] = useState(false);
  const [pendingInvites, setPendingInvites] = useState<any[]>([]);
  const supabase = createClient();
  const router = useRouter();

  const fetchCookbooks = useCallback(async () => {
    if (!user) return;

    // Get cookbooks user is a member of
    const { data: memberships } = await supabase
      .from("cookbook_memberships")
      .select("cookbook_id")
      .eq("user_id", user.id);

    if (!memberships?.length) {
      setCookbooks([]);
      setLoading(false);
      return;
    }

    const cookbookIds = memberships.map((m) => m.cookbook_id);

    const { data: cookbooksData } = await supabase
      .from("cookbooks")
      .select(`
        *,
        cookbook_memberships(
          id,
          user_id,
          role,
          users:user_id(id, full_name, avatar_url)
        )
      `)
      .in("id", cookbookIds)
      .order("updated_at", { ascending: false });

    if (cookbooksData) {
      // Get recipe counts
      const { data: recipeCounts } = await supabase
        .from("recipes")
        .select("cookbook_id")
        .in("cookbook_id", cookbookIds);

      const countMap: Record<string, number> = {};
      recipeCounts?.forEach((r) => {
        countMap[r.cookbook_id] = (countMap[r.cookbook_id] || 0) + 1;
      });

      setCookbooks(
        cookbooksData.map((c) => ({
          ...c,
          recipe_count: countMap[c.id] || 0,
        }))
      );
    }
    setLoading(false);
  }, [user, supabase]);

  const fetchInvites = useCallback(async () => {
    if (!profile?.email) return;

    const { data } = await supabase
      .from("cookbook_invites")
      .select(`
        *,
        cookbook:cookbook_id(title, cover_image_url),
        inviter:invited_by(full_name, avatar_url)
      `)
      .eq("invited_email", profile.email)
      .eq("status", "pending");

    setPendingInvites(data || []);
  }, [profile?.email, supabase]);

  useEffect(() => {
    fetchCookbooks();
    fetchInvites();
  }, [fetchCookbooks, fetchInvites]);

  // Realtime subscription
  useEffect(() => {
    if (!user) return;

    const channel = supabase
      .channel("cookbooks-changes")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cookbooks" },
        () => fetchCookbooks()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "cookbook_invites" },
        () => fetchInvites()
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [user, supabase, fetchCookbooks, fetchInvites]);

  const handleAcceptInvite = async (invite: any) => {
    // Add membership
    const { error: memberError } = await supabase
      .from("cookbook_memberships")
      .insert({
        cookbook_id: invite.cookbook_id,
        user_id: user!.id,
        role: "editor",
      });

    if (!memberError) {
      // Update invite status
      await supabase
        .from("cookbook_invites")
        .update({ status: "accepted" })
        .eq("id", invite.id);

      toast.success(`Joined "${invite.cookbook?.title}"!`);
      fetchCookbooks();
      fetchInvites();
    }
  };

  const handleDeclineInvite = async (invite: any) => {
    await supabase
      .from("cookbook_invites")
      .update({ status: "declined" })
      .eq("id", invite.id);

    toast.success("Invite declined");
    fetchInvites();
  };

  const filteredCookbooks = cookbooks.filter((c) =>
    c.title.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Header */}
      <header className="sticky top-0 z-40 glass border-b border-border/50">
        <div className="max-w-2xl mx-auto px-5 h-14 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <BookOpen className="w-5 h-5 text-primary" />
            <h1
              className="text-lg font-semibold tracking-tight"
              style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
            >
              CookBook
            </h1>
          </div>

          <div className="flex items-center gap-1.5">
            {pendingInvites.length > 0 && (
              <Button
                variant="ghost"
                size="icon-sm"
                onClick={() => setShowInvites(true)}
                className="relative"
              >
                <Mail className="w-4 h-4" />
                <span className="absolute -top-0.5 -right-0.5 w-4 h-4 bg-accent text-[10px] font-bold text-white rounded-full flex items-center justify-center">
                  {pendingInvites.length}
                </span>
              </Button>
            )}
            <Button
              variant="ghost"
              size="icon-sm"
              onClick={() => setShowSearch(!showSearch)}
            >
              <Search className="w-4 h-4" />
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button className="focus:outline-none">
                  <Avatar className="w-8 h-8 cursor-pointer hover:opacity-80 transition-opacity">
                    <AvatarImage src={profile?.avatar_url || undefined} />
                    <AvatarFallback className="text-xs">
                      {getInitials(profile?.full_name || "U")}
                    </AvatarFallback>
                  </Avatar>
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-52">
                <div className="px-3 py-2">
                  <p className="text-sm font-medium">{profile?.full_name}</p>
                  <p className="text-xs text-muted-foreground">{profile?.email}</p>
                </div>
                <DropdownMenuSeparator />
                <DropdownMenuItem onClick={signOut} className="text-destructive">
                  <LogOut className="w-4 h-4" />
                  Sign out
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        {/* Search bar */}
        <AnimatePresence>
          {showSearch && (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.2 }}
              className="overflow-hidden border-t border-border/50"
            >
              <div className="max-w-2xl mx-auto px-5 py-3">
                <div className="relative">
                  <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground" />
                  <Input
                    placeholder="Search cookbooks..."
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

      {/* Content */}
      <main className="max-w-2xl mx-auto px-5 py-6 pb-24">
        {loading ? (
          <div className="space-y-4 pt-4">
            {[...Array(3)].map((_, i) => (
              <div key={i} className="skeleton h-48 rounded-2xl" />
            ))}
          </div>
        ) : filteredCookbooks.length === 0 && !searchQuery ? (
          /* Empty state */
          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            className="flex flex-col items-center justify-center text-center pt-20"
          >
            <div className="w-20 h-20 rounded-3xl bg-primary/8 flex items-center justify-center mb-6">
              <ChefHat className="w-10 h-10 text-primary/60" />
            </div>
            <h2
              className="text-xl font-semibold mb-2"
              style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
            >
              Your kitchen awaits
            </h2>
            <p className="text-muted-foreground text-sm max-w-xs mb-8 leading-relaxed">
              Create your first cookbook and start building a recipe collection
              you&apos;ll cherish for years.
            </p>
            <Button onClick={() => setShowCreate(true)} size="lg">
              <Plus className="w-4 h-4" />
              Create cookbook
            </Button>
          </motion.div>
        ) : (
          /* Cookbook grid */
          <div className="space-y-4 stagger-children">
            {filteredCookbooks.map((cookbook) => (
              <CookbookCard
                key={cookbook.id}
                cookbook={cookbook}
                onDelete={() => fetchCookbooks()}
              />
            ))}
          </div>
        )}
      </main>

      {/* FAB */}
      {!loading && cookbooks.length > 0 && (
        <motion.div
          initial={{ scale: 0, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ delay: 0.3 }}
          className="fixed bottom-6 right-5 z-30"
        >
          <Button
            onClick={() => setShowCreate(true)}
            size="icon-lg"
            className="rounded-full shadow-lg shadow-primary/20"
          >
            <Plus className="w-5 h-5" />
          </Button>
        </motion.div>
      )}

      {/* Create cookbook dialog */}
      <CreateCookbookDialog
        open={showCreate}
        onOpenChange={setShowCreate}
        onCreated={fetchCookbooks}
      />

      {/* Pending invites dialog */}
      <Dialog open={showInvites} onOpenChange={setShowInvites}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cookbook invites</DialogTitle>
            <DialogDescription>
              You&apos;ve been invited to join these cookbooks
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            {pendingInvites.map((invite) => (
              <div
                key={invite.id}
                className="flex items-center gap-3 p-3 rounded-xl bg-secondary/50"
              >
                <div className="flex-1 min-w-0">
                  <p className="font-medium text-sm truncate">
                    {invite.cookbook?.title}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    From {invite.inviter?.full_name}
                  </p>
                </div>
                <div className="flex gap-2">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => handleDeclineInvite(invite)}
                  >
                    Decline
                  </Button>
                  <Button
                    size="sm"
                    onClick={() => handleAcceptInvite(invite)}
                  >
                    Join
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}

/* ============================================
   Cookbook Card Component
   ============================================ */
function CookbookCard({
  cookbook,
  onDelete,
}: {
  cookbook: Cookbook;
  onDelete: () => void;
}) {
  const router = useRouter();
  const supabase = createClient();
  const { user } = useAuth();
  const [deleting, setDeleting] = useState(false);

  const members = (cookbook as any).cookbook_memberships || [];
  const isOwner = cookbook.created_by === user?.id;

  const handleDelete = async () => {
    if (!confirm("Delete this cookbook and all its recipes?")) return;
    setDeleting(true);
    await supabase.from("cookbooks").delete().eq("id", cookbook.id);
    toast.success("Cookbook deleted");
    onDelete();
  };

  return (
    <motion.div
      layout
      className="group relative bg-card rounded-2xl border border-border/60 overflow-hidden shadow-sm hover:shadow-md transition-shadow duration-300"
    >
      {/* Cover image area */}
      <Link href={`/cookbooks/${cookbook.id}`}>
        <div className="relative aspect-[16/9] bg-secondary overflow-hidden cursor-pointer">
          {cookbook.cover_image_url ? (
            <img
              src={cookbook.cover_image_url}
              alt={cookbook.title}
              className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-500"
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-primary/5 via-accent/5 to-secondary">
              <BookOpen className="w-12 h-12 text-primary/20" />
            </div>
          )}
          {/* Gradient overlay */}
          <div className="absolute inset-0 bg-gradient-to-t from-black/40 via-transparent to-transparent" />

          {/* Title overlay */}
          <div className="absolute bottom-0 left-0 right-0 p-5">
            <h3
              className="text-white text-xl font-semibold tracking-tight mb-1"
              style={{ fontFamily: "var(--font-lora), Georgia, serif" }}
            >
              {cookbook.title}
            </h3>
            {cookbook.description && (
              <p className="text-white/70 text-sm line-clamp-1">
                {cookbook.description}
              </p>
            )}
          </div>
        </div>
      </Link>

      {/* Bottom info bar */}
      <div className="px-5 py-3.5 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Member avatars */}
          <div className="flex -space-x-2">
            {members.slice(0, 3).map((m: any) => (
              <Avatar key={m.id} className="w-7 h-7 border-2 border-card">
                <AvatarImage src={m.users?.avatar_url} />
                <AvatarFallback className="text-[10px]">
                  {getInitials(m.users?.full_name || "?")}
                </AvatarFallback>
              </Avatar>
            ))}
          </div>
          <span className="text-xs text-muted-foreground">
            {pluralize(cookbook.recipe_count || 0, "recipe")}
          </span>
        </div>

        <div className="flex items-center gap-1">
          <Button
            variant="ghost"
            size="sm"
            className="text-xs"
            onClick={() => router.push(`/cookbooks/${cookbook.id}/edit`)}
          >
            <Pencil className="w-3.5 h-3.5" />
            Edit
          </Button>
          {isOwner && (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon-sm">
                  <MoreHorizontal className="w-4 h-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem
                  className="text-destructive"
                  onClick={handleDelete}
                >
                  <Trash2 className="w-4 h-4" />
                  Delete cookbook
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          )}
        </div>
      </div>
    </motion.div>
  );
}

/* ============================================
   Create Cookbook Dialog
   ============================================ */
function CreateCookbookDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: () => void;
}) {
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [coverFile, setCoverFile] = useState<File | null>(null);
  const [coverPreview, setCoverPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const { user } = useAuth();
  const supabase = createClient();

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      setCoverFile(file);
      setCoverPreview(URL.createObjectURL(file));
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !title.trim()) return;
    setLoading(true);

    let coverUrl = null;

    // Upload cover image
    if (coverFile) {
      const fileExt = coverFile.name.split(".").pop();
      const filePath = `${user.id}/${Date.now()}.${fileExt}`;
      const { error: uploadError } = await supabase.storage
        .from("cookbook-covers")
        .upload(filePath, coverFile);

      if (!uploadError) {
        const {
          data: { publicUrl },
        } = supabase.storage.from("cookbook-covers").getPublicUrl(filePath);
        coverUrl = publicUrl;
      }
    }

    const { error } = await supabase.from("cookbooks").insert({
      title: title.trim(),
      description: description.trim() || null,
      cover_image_url: coverUrl,
      created_by: user.id,
    });

    if (error) {
      toast.error("Failed to create cookbook");
    } else {
      toast.success("Cookbook created!");
      onOpenChange(false);
      setTitle("");
      setDescription("");
      setCoverFile(null);
      setCoverPreview(null);
      onCreated();
    }
    setLoading(false);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-[440px]">
        <DialogHeader>
          <DialogTitle>New cookbook</DialogTitle>
          <DialogDescription>
            Create a new cookbook to start collecting recipes
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleCreate} className="space-y-5">
          {/* Cover image upload */}
          <div>
            <label
              htmlFor="cover-upload"
              className="block cursor-pointer group"
            >
              <div className="relative aspect-[16/9] rounded-xl bg-secondary border-2 border-dashed border-border hover:border-primary/40 transition-colors overflow-hidden">
                {coverPreview ? (
                  <>
                    <img
                      src={coverPreview}
                      alt="Cover preview"
                      className="w-full h-full object-cover"
                    />
                    <button
                      type="button"
                      onClick={(e) => {
                        e.preventDefault();
                        setCoverFile(null);
                        setCoverPreview(null);
                      }}
                      className="absolute top-2 right-2 w-7 h-7 bg-black/50 text-white rounded-full flex items-center justify-center hover:bg-black/70 transition-colors"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-muted-foreground group-hover:text-primary/60 transition-colors">
                    <ImageIcon className="w-8 h-8" />
                    <span className="text-xs font-medium">Add cover photo</span>
                  </div>
                )}
              </div>
            </label>
            <input
              id="cover-upload"
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleFileChange}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cookbook-title">Title</Label>
            <Input
              id="cookbook-title"
              placeholder="Our Family Recipes"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              autoFocus
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="cookbook-desc">Description (optional)</Label>
            <Textarea
              id="cookbook-desc"
              placeholder="A collection of our favorite meals..."
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={2}
            />
          </div>

          <Button
            type="submit"
            className="w-full"
            size="lg"
            disabled={loading || !title.trim()}
          >
            {loading ? (
              <>
                <Loader2 className="w-4 h-4 animate-spin" />
                Creating...
              </>
            ) : (
              "Create cookbook"
            )}
          </Button>
        </form>
      </DialogContent>
    </Dialog>
  );
}
