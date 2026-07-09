# Residential Floorplan Setup

## 1. Create a new Supabase project

Create a **separate** Supabase project (do not use your commercial floorplan database).

## 2. Run SQL migrations (in order)

In the Supabase SQL Editor, run:

1. `supabase/residential_schema.sql`
2. `supabase/internal_admin_rls.sql`
3. `supabase/seed_default_tenant.sql`

Copy the `company_id` from the seed output.

## 3. Configure environment

Copy `.env.example` to `.env` in **both** admin and client apps:

```env
VITE_SUPABASE_URL=https://your-residential-project.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=your-anon-key
VITE_INTERNAL_ADMIN=true
VITE_DEFAULT_COMPANY_ID=<uuid-from-seed>
VITE_VIEWER_BASE_URL=http://localhost:5174
```

## 4. Run apps

```bash
# Admin editor
npm run dev

# Client viewer (separate folder)
cd ../interactive-floor-plan-(client-side)
npm run dev
```

## 5. Publish viewer

Upload a floor plan blueprint, trace lots, then click **Save**. Saving uploads blueprint images to Supabase Storage (`floor-plans` bucket) and stores floor metadata in the `floors` table so they reload in the admin editor and client viewer.

After save, click **Publish** in the admin header. Open the viewer at:

`{VITE_VIEWER_BASE_URL}/view/miravera-residential`
