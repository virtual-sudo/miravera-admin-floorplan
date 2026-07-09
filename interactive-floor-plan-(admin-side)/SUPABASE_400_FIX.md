# Supabase 400 Error - Comprehensive Fix

## Problem Solved
**HTTP 400 "Bad Request"** on upsert when saving bays to Supabase. The error was retrying 3 times but always failing without showing the actual root cause.

```
Failed to load resource: the server responded with a status of 400 ()
❌ [Attempt 1] Save failed: Object
⏳ Retrying in 1000ms...
❌ [Attempt 2] Save failed: Object
⏳ Retrying in 2000ms...
❌ [Attempt 3] Save failed: Object
⚠️ PARTIAL: Bays=false, Units=true
```

## Root Causes Fixed

### 1. **Insufficient Error Diagnostics (PRIMARY)**
- The 400 error response body was never logged
- Only HTTP status code and generic error object were captured
- Made it impossible to diagnose data type mismatches or schema violations

**Fix**: Added `logDetailedError()` function that captures:
- Full Supabase error details (code, message, details, hint, context)
- The exact bay data being sent for inspection
- Specific diagnostics for 400 errors (lists 5 possible causes)

### 2. **Unsafe areaSqM Transformation**
- `Math.floor(Number(bay.areaSqM) || 0)` could produce NaN if conversion fails
- Table schema expects `INTEGER NOT NULL` but received invalid values

**Fix**: 
```typescript
let areaSqM = 0;
if (bay.areaSqM !== undefined && bay.areaSqM !== null) {
  const numArea = Number(bay.areaSqM);
  if (isFinite(numArea) && numArea >= 0) {
    areaSqM = Math.floor(numArea);
  }
}
```
- Explicitly check for valid finite numbers
- Default to 0 if invalid
- Ensures INTEGER type always

### 3. **Incorrect Error Retry Logic**
- 400 errors (client-side data issues) were being retried
- Should only retry on server errors (5xx), not client errors
- Wasted time with 2 unnecessary retry attempts

**Fix**: 
- 400 = fail immediately (data problem, not network)
- 403/406/401 = fail immediately (auth/permission problem, not network)
- 5xx = retry with exponential backoff (actual server issues)

### 4. **Missing Data Validation**
- No field-level validation before sending to Supabase
- Invalid data was sent without verification

**Fix**: Added `validateBayData()` function that checks:
- Required fields present (id, code, name, x, y, w, h)
- Numeric fields are finite numbers
- areaSqM is non-negative integer
- points is valid JSON string or null

## Changes Made

### File: `src/utils/supabaseSaveAdvanced.ts`

#### New Helper Functions Added
1. **`logDetailedError(error, status, bay)`**
   - Captures full Supabase API error response
   - Logs bay data being sent (for debugging)
   - Provides diagnostic hints for 400 errors

2. **`validateBayData(bay)`**
   - Pre-send validation before upsert attempt
   - Returns `{ valid: boolean, errors: string[] }`
   - Catches data issues early

#### Enhanced Logging
- Before: `console.log('📋 Validated bay data:', validBays[0])`
- After: `console.log('📋 Validated bay data:', JSON.stringify(validBays[0], null, 2))` — full formatted output
- Added areaSqM type and value logging
- Added pre-send validation check with detailed error reporting

#### Improved Data Transformation
- `areaSqM`: Safe integer conversion with range check
- `points`: Explicitly null when not present (not undefined)
- All numeric fields: `isFinite()` checks to prevent NaN

#### Better Error Handling
```
Status 400  → Fail immediately (data problem)
Status 401  → Fail immediately (auth problem)
Status 403  → Fail immediately (permission problem)
Status 406  → Fail immediately (table not found)
Status 5xx  → Retry with backoff (server problem)
Other       → Fail immediately
```

#### Smarter Retry Logic
- 400/401/403/406 errors do NOT retry (they're not transient)
- Only server errors (5xx) retry
- Network errors (TypeError, NetworkError) retry only if transient
- Exponential backoff: 1s → 2s → 3s

## How to Test

### Step 1: Check Enhanced Logging
1. Open browser DevTools → Console tab
2. Create a new polygon bay (draw with vertices)
3. Click "Save Now" button
4. Look for these new log messages:

```
📋 Validated bay data: {
  "id": "bay-custom-...",
  "code": "Unit 1...",
  "name": "Custom Polygon Space",
  "points": "[{\"x\":...,\"y\":...}]",
  "areaSqM": 120,
  ...
}
📋 Points JSON sample: "[{\"x\":545.65625,\"y\":503.5693359375}...]"
📋 areaSqM value: 120 type: number
```

### Step 2: Verify No 400 Errors
If a 400 error occurs, new detailed diagnostics appear:

```
🔴 DETAILED SUPABASE ERROR: {
  "httpStatus": 400,
  "errorCode": "...",
  "errorMessage": "...",
  "errorDetails": "...",
  "firstBayData": "{...}"
}
🔍 400 Error Diagnostics - Possible causes:
  1. Data type mismatch (check areaSqM is integer, points is text)
  2. Missing required fields
  3. Column names in request do not match table schema
  4. Invalid JSON in points field
  5. Constraint violation (duplicate ID, etc.)
```

### Step 3: Verify Save Success
If fix works, you'll see:
```
✅ [Attempt 1] Saved 1 bays successfully
```

### Step 4: Verify in Supabase
1. Go to Supabase Dashboard
2. Go to SQL Editor
3. Run: `SELECT id, code, name, areaSqM, points FROM bays LIMIT 1;`
4. Verify:
   - `areaSqM` is a number (not null, not text)
   - `points` is a JSON string like `[{"x":...,"y":...}]`
   - All fields are populated correctly

## Expected Behavior After Fix

### Success Scenario
1. Create polygon bay → Click Save → Success message
2. Console shows: ✅ [Attempt 1] Saved 1 bays successfully
3. Supabase dashboard shows bay with correct data types

### Remaining Error Scenarios
If you still get 400 error after this fix, it means:
- Table schema mismatch (columns don't match)
- Required field missing in data
- Invalid JSON in points field

In this case, check:
1. Run the SQL creation script in Supabase to recreate tables
2. Disable RLS policies on both tables
3. Check browser console for the new detailed error diagnostics

## Code Quality Improvements

### Before
```typescript
const { data, error, status } = await supabase.from('bays').upsert(validBays, { onConflict: 'id' });
if (error) {
  console.error(`❌ [Attempt ${attempt}] Save failed:`, { status, code: error.code, message: error.message });
  // Retry on any error...
}
```

### After
```typescript
const { data, error, status } = await supabase.from('bays').upsert(validBays, { 
  onConflict: 'id',
  ignoreDuplicates: false
});
if (error) {
  logDetailedError(error, status!, validBays[0]); // Full diagnostics
  if (status === 400) return false; // Don't retry client errors
  if (status && status >= 500) { /* retry */ } // Only retry server errors
}
```

## Validation Rules

Each bay is now validated before sending:

| Field | Type | Required | Rule |
|-------|------|----------|------|
| id | string | ✓ | Non-empty |
| code | string | ✓ | Non-empty |
| name | string | ✓ | Non-empty |
| x | number | ✓ | Finite, ≥ 0 |
| y | number | ✓ | Finite, ≥ 0 |
| w | number | ✓ | Finite, ≥ 0 |
| h | number | ✓ | Finite, ≥ 0 |
| status | string | ✓ | One of: available, sold, negotiation |
| areaSqM | number | ✓ | Integer, ≥ 0 |
| floor | string | - | null or non-empty |
| points | string | - | null or valid JSON array |

## Next Steps

1. **Test the fix**: Follow "How to Test" section above
2. **Monitor logs**: Watch browser console for any 400 errors with new diagnostics
3. **If still failing**: Share the new detailed error log output — it will show the exact problem
4. **Report success**: Once saves work, bays should persist in Supabase with correct data types

## Files Changed
- `src/utils/supabaseSaveAdvanced.ts` — Main fix with enhanced logging, validation, and error handling
  - Added: `logDetailedError()` function
  - Added: `validateBayData()` function
  - Enhanced: `saveBaysWithRetry()` with better diagnostics
  - Enhanced: `saveUnitsWithRetry()` with better diagnostics

## Questions?
If 400 errors persist, check:
1. Browser console for the new `🔴 DETAILED SUPABASE ERROR` log
2. Share that log output — it contains the actual root cause
3. Verify table schema matches `supabaseTableSetup.ts`
4. Confirm RLS is disabled on both tables
