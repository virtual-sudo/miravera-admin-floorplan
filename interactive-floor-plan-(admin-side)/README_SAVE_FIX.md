# Save & Sync Fix - Complete Guide

## What Was Fixed

Your saves were going "offline" because the save mechanism had three issues:

1. **No Error Visibility** - Saves failed silently, no feedback to user
2. **No Retry Logic** - Single failure = data lost, no recovery
3. **No RLS Configuration** - Database was likely blocking write access

---

## New Features Added

### 1. **Advanced Save with Retry Logic** ✅
- File: [src/utils/supabaseSaveAdvanced.ts](src/utils/supabaseSaveAdvanced.ts)
- Automatically retries failed saves up to 3 times
- Exponential backoff: waits 1s, then 2s, then 3s between attempts
- Validates data structure before saving
- Specific error codes with actionable messages:
  - **406**: Table doesn't exist
  - **403**: RLS policies blocking (disable them!)
  - **401**: Invalid credentials

### 2. **Manual "Save Now" Button** 💾
- Click blue **Save Now** button in toolbar anytime
- Shows real-time save status
- See success/error immediately
- Perfect for testing if save works

### 3. **Auto-Save with Better Feedback** 🔄
- Auto-saves every 3 seconds after changes (previously 2s)
- Shows warning toast if auto-save fails
- Tells you to click "Save Now" to retry
- Never silently fails anymore

### 4. **Comprehensive Diagnostics Tool** 🔍
- File: [src/utils/supabaseDiagnostics.ts](src/utils/supabaseDiagnostics.ts)
- Run in browser console: `await supabaseDiagnostics()`
- Checks:
  - Environment variables
  - Credentials format
  - Network connection
  - Tables exist
  - RLS permissions
  - Real-time subscriptions

### 5. **Real-Time Polygon Sync** 📡
- Polygon points stored in Supabase
- Real-time subscriptions listen for changes
- Multi-user editing synchronized instantly
- Data persists across page refreshes

---

## How to Use

### Quick Start (3 Steps)

**Step 1: Setup Supabase**
1. Go to [Supabase Dashboard](https://app.supabase.com/)
2. Copy-paste the SQL from [SUPABASE_SETUP.md](SUPABASE_SETUP.md) into SQL Editor
3. Run it - creates tables and enables Realtime

**Step 2: Disable RLS**
1. Go to **Tables** → **bays**
2. Click **Policies** → **Disable Row Level Security** (toggle)
3. Repeat for **commercial_units** table

**Step 3: Test the App**
1. Run `npm run dev`
2. Draw a polygon/bay
3. Click **Save Now** button
4. Check browser console (F12) for ✅ success message
5. Refresh page - your data should still be there!

---

## Troubleshooting

### Issue: Still says "offline" after save
1. **Open browser console** (F12)
2. **Run**: `await supabaseDiagnostics()`
3. **Check output** for which step is failing
4. **See SUPABASE_SETUP.md** for solutions

### Issue: "Save Now" button shows error
**Error Message** → **Solution**:
- "TABLE NOT FOUND" → Create tables in Supabase (see step 1 above)
- "PERMISSION DENIED" → Disable RLS policies (see step 2 above)
- "UNAUTHORIZED" → Check `.env` file has correct credentials
- "Retrying..." → Normal, wait a few seconds, will retry

### Issue: Auto-save not working
1. Make a change to a bay/polygon
2. Wait 3 seconds
3. Check browser console (F12)
4. Should see `💾 Auto-saving to Supabase...` message
5. If not, click **Save Now** to trigger manual save

### Issue: Changes don't persist after refresh
1. Click **Save Now** before refreshing
2. Wait for toast notification saying ✅ saved
3. Then refresh page
4. Your changes should reappear

---

## File Structure

```
New/Updated Files:
├── src/utils/supabaseSaveAdvanced.ts      ← Advanced save with retries
├── src/utils/supabaseRealtime.ts          ← Real-time subscriptions
├── src/utils/supabaseDiagnostics.ts       ← Diagnostic tool (new)
├── src/utils/supabaseInit.ts              ← Table setup helpers
├── src/utils/supabaseQueries.ts           ← Updated with better errors
├── src/App.tsx                             ← Updated with Save Now button & retry logic
├── SUPABASE_SETUP.md                      ← Complete setup guide (new)
└── README_SAVE_FIX.md                     ← This file
```

---

## Real-Time Sync Details

### How It Works
1. **You edit a polygon** → State updates locally
2. **Wait 3 seconds** → Auto-save triggers
3. **Data sent to Supabase** → Stored in database
4. **Real-time subscription fires** → Other users/tabs notified
5. **Data refetches** → Your UI shows latest from database

### Multi-User Example
1. User A draws a bay
2. User A clicks "Save Now"
3. User B's browser notified via real-time subscription
4. User B's screen updates with new bay automatically
5. Both users synchronized! ⚡

### Polygon Data Storage
- Points stored as JSON string: `[[x1,y1],[x2,y2],[x3,y3]...]`
- Area, status, unit info all stored together
- History tracked for changes
- Timestamp for audit trail

---

## Error Messages Explained

| Message | Meaning | Action |
|---------|---------|--------|
| ✅ Saved X bays | Success! Data in Supabase | None, you're good |
| ⚠️ Auto-save failed | Network hiccup or RLS issue | Click "Save Now" to retry |
| ❌ TABLE NOT FOUND | Forgot to create table | Create tables in Supabase |
| ❌ PERMISSION DENIED | RLS is blocking writes | Disable RLS in Supabase |
| ❌ UNAUTHORIZED | Bad credentials | Check `.env` file |
| 📡 Retrying in Xms | Temporary failure, retrying | Wait, it will retry |

---

## Console Logging

The app logs everything to help debug:
- `💾` = Saving data
- `✅` = Success
- `❌` = Error
- `⚠️` = Warning
- `🔄` = Syncing/Refreshing
- `📡` = Real-time event
- `🔍` = Diagnostic check

**Pro Tip**: Watch the console while you work to see what's happening!

---

## Testing Checklist

Before going to production:

- [ ] Create tables in Supabase (SUPABASE_SETUP.md)
- [ ] Disable RLS or set up policies
- [ ] Start `npm run dev`
- [ ] Run `await supabaseDiagnostics()` in console
- [ ] All checks should show ✅
- [ ] Draw a bay/polygon
- [ ] Click "Save Now"
- [ ] See ✅ success in console AND toast
- [ ] Refresh page
- [ ] Your bay should still exist
- [ ] Open in 2 browser tabs
- [ ] Edit in Tab 1
- [ ] Tab 2 should update within 3 seconds (real-time!)

---

## Performance Tuning

### Save Timing
- **Auto-save debounce**: 3000ms (3 seconds)
- **Retry attempts**: 3
- **Retry backoff**: 1s → 2s → 3s

**Need faster?** Edit [App.tsx](src/App.tsx) line with `3000` for debounce

### Data Validation
- All numbers validated (x, y, w, h must be numeric)
- JSON strings properly escaped for points/history
- Empty saves skipped automatically
- Upsert conflict key: `id` (insert or update based on ID)

---

## Next Steps

1. ✅ **Read SUPABASE_SETUP.md** - Complete setup guide
2. ✅ **Run diagnostics** - `await supabaseDiagnostics()` in console
3. ✅ **Test manually** - Draw bay, click "Save Now", verify
4. ✅ **Check persistence** - Refresh page, confirm data remains
5. ✅ **Test real-time** - Open 2 tabs, edit in one, watch other

Your app should now save and sync reliably! 🚀

---

## Still Having Issues?

1. **Check browser console (F12)** - Most errors logged there
2. **Run diagnostics** - `await supabaseDiagnostics()` shows what's wrong
3. **Read error message** - They're specific and actionable
4. **Check SUPABASE_SETUP.md** - Most common issues covered there

If stuck on a specific error code, the diagnostic tool tells you exactly what to fix! 💡
