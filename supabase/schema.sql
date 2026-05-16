-- ============================================
-- CookBook Database Schema
-- Supabase PostgreSQL
-- ============================================

-- Enable necessary extensions
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- ============================================
-- USERS TABLE (extends Supabase auth.users)
-- ============================================
CREATE TABLE public.users (
  id UUID REFERENCES auth.users(id) ON DELETE CASCADE PRIMARY KEY,
  email TEXT NOT NULL,
  full_name TEXT,
  avatar_url TEXT,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

-- Auto-create user profile on signup
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.users (id, email, full_name, avatar_url)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
    NEW.raw_user_meta_data->>'avatar_url'
  );
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE OR REPLACE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================
-- COOKBOOKS TABLE
-- ============================================
CREATE TABLE public.cookbooks (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  title TEXT NOT NULL,
  description TEXT,
  cover_image_url TEXT,
  created_by UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_cookbooks_created_by ON public.cookbooks(created_by);

-- ============================================
-- COOKBOOK MEMBERSHIPS TABLE
-- ============================================
CREATE TABLE public.cookbook_memberships (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  cookbook_id UUID REFERENCES public.cookbooks(id) ON DELETE CASCADE NOT NULL,
  user_id UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  role TEXT CHECK (role IN ('owner', 'editor')) DEFAULT 'editor' NOT NULL,
  joined_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(cookbook_id, user_id)
);

CREATE INDEX idx_memberships_user ON public.cookbook_memberships(user_id);
CREATE INDEX idx_memberships_cookbook ON public.cookbook_memberships(cookbook_id);

-- ============================================
-- CATEGORIES TABLE
-- ============================================
CREATE TABLE public.categories (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  cookbook_id UUID REFERENCES public.cookbooks(id) ON DELETE CASCADE NOT NULL,
  name TEXT NOT NULL,
  image_url TEXT,
  sort_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_categories_cookbook ON public.categories(cookbook_id);
CREATE INDEX idx_categories_sort ON public.categories(cookbook_id, sort_order);

-- ============================================
-- RECIPES TABLE
-- ============================================
CREATE TABLE public.recipes (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  cookbook_id UUID REFERENCES public.cookbooks(id) ON DELETE CASCADE NOT NULL,
  category_id UUID REFERENCES public.categories(id) ON DELETE CASCADE NOT NULL,
  title TEXT NOT NULL,
  cover_image_url TEXT,
  ingredients TEXT DEFAULT '' NOT NULL,
  method TEXT DEFAULT '' NOT NULL,
  prep_time INTEGER,
  cooking_time INTEGER,
  servings INTEGER,
  rating INTEGER CHECK (rating IS NULL OR (rating >= 1 AND rating <= 5)),
  status TEXT CHECK (status IN ('not_tried', 'tried', 'perfected')) DEFAULT 'not_tried' NOT NULL,
  difficulty TEXT CHECK (difficulty IS NULL OR difficulty IN ('easy', 'medium', 'hard')),
  notes TEXT,
  tags TEXT[] DEFAULT '{}',
  source TEXT,
  last_cooked_at TIMESTAMPTZ,
  created_by UUID REFERENCES public.users(id) ON DELETE SET NULL,
  sort_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_recipes_cookbook ON public.recipes(cookbook_id);
CREATE INDEX idx_recipes_category ON public.recipes(category_id);
CREATE INDEX idx_recipes_status ON public.recipes(cookbook_id, status);
CREATE INDEX idx_recipes_tags ON public.recipes USING GIN(tags);
CREATE INDEX idx_recipes_title ON public.recipes USING GIN(to_tsvector('english', title));
CREATE INDEX idx_recipes_sort ON public.recipes(category_id, sort_order);

-- ============================================
-- RECIPE IMAGES TABLE
-- ============================================
CREATE TABLE public.recipe_images (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  recipe_id UUID REFERENCES public.recipes(id) ON DELETE CASCADE NOT NULL,
  image_url TEXT NOT NULL,
  caption TEXT,
  sort_order INTEGER DEFAULT 0 NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL
);

CREATE INDEX idx_recipe_images_recipe ON public.recipe_images(recipe_id);

-- ============================================
-- COOKBOOK INVITES TABLE
-- ============================================
CREATE TABLE public.cookbook_invites (
  id UUID DEFAULT uuid_generate_v4() PRIMARY KEY,
  cookbook_id UUID REFERENCES public.cookbooks(id) ON DELETE CASCADE NOT NULL,
  invited_email TEXT NOT NULL,
  invited_by UUID REFERENCES public.users(id) ON DELETE CASCADE NOT NULL,
  status TEXT CHECK (status IN ('pending', 'accepted', 'declined')) DEFAULT 'pending' NOT NULL,
  created_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  updated_at TIMESTAMPTZ DEFAULT NOW() NOT NULL,
  UNIQUE(cookbook_id, invited_email)
);

CREATE INDEX idx_invites_email ON public.cookbook_invites(invited_email);
CREATE INDEX idx_invites_cookbook ON public.cookbook_invites(cookbook_id);
CREATE INDEX idx_invites_status ON public.cookbook_invites(status);

-- ============================================
-- AUTO-UPDATE TIMESTAMPS
-- ============================================
CREATE OR REPLACE FUNCTION public.update_updated_at()
RETURNS TRIGGER AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

CREATE TRIGGER update_cookbooks_updated_at
  BEFORE UPDATE ON public.cookbooks
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_categories_updated_at
  BEFORE UPDATE ON public.categories
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_recipes_updated_at
  BEFORE UPDATE ON public.recipes
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

CREATE TRIGGER update_invites_updated_at
  BEFORE UPDATE ON public.cookbook_invites
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at();

-- ============================================
-- ROW LEVEL SECURITY (RLS)
-- ============================================

-- Enable RLS on all tables
ALTER TABLE public.users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cookbooks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cookbook_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recipe_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.cookbook_invites ENABLE ROW LEVEL SECURITY;

-- Users: can read all, update own
CREATE POLICY "Users can view all users" ON public.users
  FOR SELECT USING (true);

CREATE POLICY "Users can update own profile" ON public.users
  FOR UPDATE USING (auth.uid() = id);

-- Cookbooks: members can read, creator can manage
CREATE POLICY "Members can view cookbooks" ON public.cookbooks
  FOR SELECT USING (
    id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Authenticated users can create cookbooks" ON public.cookbooks
  FOR INSERT WITH CHECK (auth.uid() = created_by);

CREATE POLICY "Members can update cookbooks" ON public.cookbooks
  FOR UPDATE USING (
    id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Owner can delete cookbooks" ON public.cookbooks
  FOR DELETE USING (auth.uid() = created_by);

-- Memberships: members can view, owners manage
CREATE POLICY "Members can view memberships" ON public.cookbook_memberships
  FOR SELECT USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "System can create memberships" ON public.cookbook_memberships
  FOR INSERT WITH CHECK (auth.uid() = user_id OR auth.uid() IN (
    SELECT created_by FROM public.cookbooks WHERE id = cookbook_id
  ));

CREATE POLICY "Owner can delete memberships" ON public.cookbook_memberships
  FOR DELETE USING (
    user_id = auth.uid() OR
    cookbook_id IN (
      SELECT id FROM public.cookbooks WHERE created_by = auth.uid()
    )
  );

-- Categories: members can manage
CREATE POLICY "Members can view categories" ON public.categories
  FOR SELECT USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create categories" ON public.categories
  FOR INSERT WITH CHECK (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can update categories" ON public.categories
  FOR UPDATE USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can delete categories" ON public.categories
  FOR DELETE USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

-- Recipes: members can manage
CREATE POLICY "Members can view recipes" ON public.recipes
  FOR SELECT USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create recipes" ON public.recipes
  FOR INSERT WITH CHECK (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can update recipes" ON public.recipes
  FOR UPDATE USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can delete recipes" ON public.recipes
  FOR DELETE USING (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

-- Recipe images: same as recipes
CREATE POLICY "Members can view recipe images" ON public.recipe_images
  FOR SELECT USING (
    recipe_id IN (
      SELECT id FROM public.recipes WHERE cookbook_id IN (
        SELECT cookbook_id FROM public.cookbook_memberships
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Members can create recipe images" ON public.recipe_images
  FOR INSERT WITH CHECK (
    recipe_id IN (
      SELECT id FROM public.recipes WHERE cookbook_id IN (
        SELECT cookbook_id FROM public.cookbook_memberships
        WHERE user_id = auth.uid()
      )
    )
  );

CREATE POLICY "Members can delete recipe images" ON public.recipe_images
  FOR DELETE USING (
    recipe_id IN (
      SELECT id FROM public.recipes WHERE cookbook_id IN (
        SELECT cookbook_id FROM public.cookbook_memberships
        WHERE user_id = auth.uid()
      )
    )
  );

-- Invites: members can view cookbook invites, anyone can view own invites
CREATE POLICY "Members can view cookbook invites" ON public.cookbook_invites
  FOR SELECT USING (
    invited_email = (SELECT email FROM public.users WHERE id = auth.uid()) OR
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Members can create invites" ON public.cookbook_invites
  FOR INSERT WITH CHECK (
    cookbook_id IN (
      SELECT cookbook_id FROM public.cookbook_memberships
      WHERE user_id = auth.uid()
    )
  );

CREATE POLICY "Invite recipients can update invites" ON public.cookbook_invites
  FOR UPDATE USING (
    invited_email = (SELECT email FROM public.users WHERE id = auth.uid()) OR
    invited_by = auth.uid()
  );

CREATE POLICY "Inviters can delete invites" ON public.cookbook_invites
  FOR DELETE USING (
    invited_by = auth.uid() OR
    cookbook_id IN (
      SELECT id FROM public.cookbooks WHERE created_by = auth.uid()
    )
  );

-- ============================================
-- STORAGE BUCKETS
-- ============================================
-- Run these in the Supabase Dashboard under Storage:
-- 1. Create bucket "cookbook-covers" (public)
-- 2. Create bucket "recipe-images" (public)
-- 3. Create bucket "category-images" (public)
-- 4. Create bucket "avatars" (public)

-- Storage policies (run in SQL Editor):
INSERT INTO storage.buckets (id, name, public) VALUES ('cookbook-covers', 'cookbook-covers', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('recipe-images', 'recipe-images', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('category-images', 'category-images', true);
INSERT INTO storage.buckets (id, name, public) VALUES ('avatars', 'avatars', true);

-- Allow authenticated users to upload to all buckets
CREATE POLICY "Authenticated users can upload" ON storage.objects
  FOR INSERT WITH CHECK (auth.role() = 'authenticated');

CREATE POLICY "Anyone can view public bucket objects" ON storage.objects
  FOR SELECT USING (bucket_id IN ('cookbook-covers', 'recipe-images', 'category-images', 'avatars'));

CREATE POLICY "Users can update own uploads" ON storage.objects
  FOR UPDATE USING (auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Users can delete own uploads" ON storage.objects
  FOR DELETE USING (auth.uid()::text = (storage.foldername(name))[1]);

-- ============================================
-- REALTIME
-- ============================================
-- Enable realtime for collaborative tables
ALTER PUBLICATION supabase_realtime ADD TABLE public.cookbooks;
ALTER PUBLICATION supabase_realtime ADD TABLE public.categories;
ALTER PUBLICATION supabase_realtime ADD TABLE public.recipes;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cookbook_memberships;
ALTER PUBLICATION supabase_realtime ADD TABLE public.cookbook_invites;

-- ============================================
-- HELPER FUNCTION: Auto-add creator as owner
-- ============================================
CREATE OR REPLACE FUNCTION public.auto_add_cookbook_owner()
RETURNS TRIGGER AS $$
BEGIN
  INSERT INTO public.cookbook_memberships (cookbook_id, user_id, role)
  VALUES (NEW.id, NEW.created_by, 'owner');
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

CREATE TRIGGER on_cookbook_created
  AFTER INSERT ON public.cookbooks
  FOR EACH ROW EXECUTE FUNCTION public.auto_add_cookbook_owner();
