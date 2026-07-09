# 🚨 CRITICAL FIX - Tables Missing from Supabase

## The Problem
Your console shows:
```
❌ Error fetching bays: Could not find the table 'public.bays' in the schema cache
❌ Error fetching units: Could not find the table 'public.commercial_units' in the schema cache
```

**Solution: Create the tables in Supabase NOW** (takes 30 seconds)

---

## ⚡ COPY-PASTE SOLUTION (Fastest Way)

### Step 1: Open Supabase SQL Editor
```
1. Go to: https://app.supabase.com/
2. Click: Your Project
3. Left sidebar: Click "SQL Editor"
4. Click: "New Query"
```

### Step 2: Copy This Entire SQL Block Below

Copy **EVERYTHING** from `-- START` to `-- END`:

```sql
-- START ========================================================================

-- Create bays table
CREATE TABLE IF NOT EXISTS public.bays (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  x NUMERIC NOT NULL,
  y NUMERIC NOT NULL,
  w NUMERIC NOT NULL,
  h NUMERIC NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  areaSqM INTEGER NOT NULL DEFAULT 0,
  floor TEXT,
  points TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create commercial_units table
CREATE TABLE IF NOT EXISTS public.commercial_units (
  id TEXT PRIMARY KEY,
  code TEXT NOT NULL,
  name TEXT NOT NULL,
  type TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'available',
  area NUMERIC NOT NULL DEFAULT 0,
  pricePerSqM NUMERIC NOT NULL DEFAULT 0,
  ceilingHeight NUMERIC,
  powerCapacity TEXT,
  waterSupply BOOLEAN,
  gasSupply BOOLEAN,
  description TEXT,
  tenantName TEXT,
  leaseStart TEXT,
  leaseEnd TEXT,
  points TEXT,
  center TEXT,
  history TEXT,
  created_at TIMESTAMP WITH TIME ZONE DEFAULT now(),
  updated_at TIMESTAMP WITH TIME ZONE DEFAULT now()
);

-- Create indexes for performance
CREATE INDEX IF NOT EXISTS bays_status_idx ON public.bays(status);
CREATE INDEX IF NOT EXISTS bays_floor_idx ON public.bays(floor);
CREATE INDEX IF NOT EXISTS units_status_idx ON public.commercial_units(status);
CREATE INDEX IF NOT EXISTS units_type_idx ON public.commercial_units(type);

-- Enable Realtime for real-time sync
ALTER TABLE public.bays REPLICA IDENTITY FULL;
ALTER TABLE public.commercial_units REPLICA IDENTITY FULL;

-- END ==========================================================================
```

### Step 3: Paste & Run
1. **Paste** the SQL into the Supabase SQL Editor
2. Click: **"Run"** (or press Ctrl+Enter)
3. Wait for ✅ success message

---

## ⚡ Step 4: Disable RLS (Critical!)

### For `bays` table:
1. Left sidebar: Click "**Tables**"
2. Click: "**bays**" table
3. Click: "**Policies**" tab
4. Toggle: "**Disable Row Level Security**" → OFF (becomes gray)

### For `commercial_units` table:
1. Click: "**commercial_units**" table
2. Click: "**Policies**" tab
3. Toggle: "**Disable Row Level Security**" → OFF (becomes gray)

---

## ✅ Step 5: Refresh & Test

1. **Refresh your app** (F5 or Cmd+R)
2. **Draw a polygon** on the map
3. **Click "Save Now"** button
4. **Check console (F12)** for ✅ success message
5. **Refresh page** - your polygon should still be there!

---

## What Should Happen Now

### ✅ After Tables Are Created:
```javascript
// In browser console (F12), you should see:
✅ Supabase connection successful
✅ Fetched 0 bays        // (empty, ready for data)
✅ Fetched 0 units       // (empty, ready for data)
📡 Setting up real-time subscriptions
```

### ✅ When You Draw & Save:
```javascript
💾 Saving 1 bays...
✅ Saved 1 bays successfully
🎉 Toast says: "SUCCESS: Saved 1 bays"
```

### ✅ After Page Refresh:
- Your polygon should **still exist**
- Data **persists** in Supabase
- App is **working correctly!**

---

## If Still Not Working After SQL

1. **Run this in browser console (F12)**:
   ```javascript
   await supabaseDiagnostics()
   ```
   
2. **Look for these specific messages**:
   - `✅ bays table exists`
   - `✅ commercial_units table exists`
   - `✅ Can write` (write permissions OK)

3. **If you see ❌**:
   - Check RLS is disabled (step 4 above)
   - Check `.env` file has correct credentials
   - Verify you ran the SQL without errors

---

## Quick Checklist

- [ ] Opened Supabase SQL Editor
- [ ] Copied & pasted the SQL above
- [ ] Clicked "Run" 
- [ ] Saw ✅ success message
- [ ] Disabled RLS for both tables
- [ ] Refreshed the app (F5)
- [ ] Ran diagnostics: `await supabaseDiagnostics()` in console
- [ ] All green ✅ checkmarks?
- [ ] Drew a polygon and clicked "Save Now"
- [ ] Saw success toast notification
- [ ] Refreshed page and polygon still exists

**If all checked → YOU'RE DONE! 🎉**

---

## Why This Happened

The app was trying to save to tables that didn't exist yet. The SQL above creates them in your Supabase database. RLS (Row Level Security) was blocking public access, so we disabled it for development.

**Now your saves will work!** 💾✨
