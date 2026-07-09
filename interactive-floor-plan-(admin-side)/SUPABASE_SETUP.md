# Supabase Setup Guide - Complete Configuration

## ⚠️ CRITICAL: RLS (Row Level Security) Configuration

For the app to save data properly, you MUST disable or configure RLS policies. Follow these steps:

### Option 1: Disable RLS (Development - Fastest)

1. Go to **Supabase Dashboard** → **Authentication** → **Policies**
2. For table **`bays`**: Click **RLS Off** (or disable all policies)
3. For table **`commercial_units`**: Click **RLS Off** (or disable all policies)
4. Test the app - saves should now work

### Option 2: Configure RLS for Public Access (Better for Dev)

For table **`bays`**:
```sql
-- Allow anon role to read and write
CREATE POLICY "Enable read access for all users" ON bays
  FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users" ON bays
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for all users" ON bays
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Enable delete for all users" ON bays
  FOR DELETE USING (true);
```

For table **`commercial_units`**:
```sql
-- Allow anon role to read and write
CREATE POLICY "Enable read access for all users" ON commercial_units
  FOR SELECT USING (true);

CREATE POLICY "Enable insert for all users" ON commercial_units
  FOR INSERT WITH CHECK (true);

CREATE POLICY "Enable update for all users" ON commercial_units
  FOR UPDATE USING (true) WITH CHECK (true);

CREATE POLICY "Enable delete for all users" ON commercial_units
  FOR DELETE USING (true);
```

---

## Complete Table Creation SQL

Run this in **Supabase SQL Editor**:

```sql
-- Create bays table
CREATE TABLE IF NOT EXISTS bays (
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
  points TEXT, -- JSON string of polygon points
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- Create commercial_units table
CREATE TABLE IF NOT EXISTS commercial_units (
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
  points TEXT, -- JSON string of polygon points
  center TEXT, -- JSON string of center coordinates
  history TEXT, -- JSON string of change history
  created_at TIMESTAMP DEFAULT now(),
  updated_at TIMESTAMP DEFAULT now()
);

-- Enable Realtime for both tables (important for live sync)
ALTER TABLE bays REPLICA IDENTITY FULL;
ALTER TABLE commercial_units REPLICA IDENTITY FULL;

-- Create indexes for faster queries
CREATE INDEX IF NOT EXISTS bays_status_idx ON bays(status);
CREATE INDEX IF NOT EXISTS bays_floor_idx ON bays(floor);
CREATE INDEX IF NOT EXISTS units_status_idx ON commercial_units(status);
CREATE INDEX IF NOT EXISTS units_type_idx ON commercial_units(type);
```

Then enable Realtime:
1. Go to **Supabase Dashboard** → **Tables** → **bays**
2. Click **Replication** button → Toggle **ON**
3. Repeat for **commercial_units** table

---

## Verify Setup is Working

### Step 1: Check Browser Console
1. Open your app at `http://localhost:3000`
2. Press **F12** to open Developer Console
3. Look for messages like:
   - ✅ `Supabase connection successful`
   - ✅ `Fetched X bays`
   - ✅ `Fetched X units`

### Step 2: Try Manual Save
1. Create or modify a bay/polygon
2. Click **Save Now** button (blue button with disk icon)
3. Check console for success/error messages
4. Look for detailed error info if save fails

### Step 3: Check Supabase Data
1. Go to **Supabase Dashboard** → **Table Editor**
2. Click on **bays** table → should see your saved data
3. Click on **commercial_units** → should see units data

---

## Common Error Messages & Solutions

### ❌ "TABLE NOT FOUND"
- **Problem**: Tables don't exist yet
- **Solution**: Create tables using SQL above

### ❌ "PERMISSION DENIED" (403)
- **Problem**: RLS is blocking public access
- **Solution**: Disable RLS or create policies as shown above

### ❌ "UNAUTHORIZED" (401)
- **Problem**: Invalid credentials in `.env`
- **Solution**: Check `.env` file:
  - `VITE_SUPABASE_URL` is correct
  - `VITE_SUPABASE_PUBLISHABLE_KEY` is correct (with `sb_publishable_` prefix)

### ⚠️ "Retrying in Xms..."
- **Problem**: Network timeout, normal on slow connections
- **Solution**: App retries automatically (3 attempts with exponential backoff)

### 📭 "Tables are empty"
- **Problem**: Tables exist but have no data
- **Solution**: Normal! Create/edit bays and they'll save on "Save Now"

---

## Real-Time Sync Setup

After tables are created and RLS is configured:

1. The app auto-saves every **3 seconds** after you make changes
2. Click **"Save Now"** button for instant save
3. Real-time subscriptions listen for changes from other users
4. Multi-user editing now works - changes appear instantly!

---

## .env File Check

Make sure your `.env` has:
```
VITE_SUPABASE_URL=https://ecddxmoakjqfjlxpmkzn.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_r7U4Xc51-_FIXY5qpqTDZg_ixetP-GT
```

⚠️ **Important**: The `VITE_` prefix is required for Vite to expose these to the frontend!

---

## Testing Flow

1. **Create a Bay**
   - Open app
   - Draw a rectangle or polygon
   - Click "Save Now"
   - Check console for ✅ success
   - Refresh page → bay should still exist

2. **Edit a Bay**
   - Move or resize an existing bay
   - Auto-save should trigger after 3s
   - Check console for sync status
   - Refresh page → changes should persist

3. **Real-Time Collaboration**
   - Open app in 2 browser tabs
   - Edit bay in Tab 1
   - Tab 2 should show changes within seconds (real-time subscription)

---

## Troubleshooting Checklist

- [ ] Tables created in Supabase
- [ ] RLS disabled or policies configured
- [ ] `.env` file has correct credentials with `VITE_` prefix
- [ ] App loads without "offline" message
- [ ] Browser console shows ✅ messages on startup
- [ ] "Save Now" button works and shows success
- [ ] Data persists after page refresh
- [ ] Realtime flag enabled on both tables

If issues persist, check the browser console (F12) for detailed error messages and share them for debugging.
