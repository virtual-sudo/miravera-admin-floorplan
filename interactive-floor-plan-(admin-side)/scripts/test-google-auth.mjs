import { chromium } from 'playwright';

const TARGET_URL = 'http://localhost:3000/login';

const browser = await chromium.launch({ headless: true });
const page = await browser.newPage();

console.log('Opening login page...');
await page.goto(TARGET_URL, { waitUntil: 'networkidle', timeout: 30000 });

const googleBtn = page.getByRole('button', { name: /continue with google/i });
await googleBtn.waitFor({ state: 'visible', timeout: 10000 });
console.log('Google button found');

await googleBtn.click();

try {
  await page.waitForURL(/accounts\.google\.com|supabase\.co/, { timeout: 20000 });
} catch {
  // may open in same tab after delay
}

const finalUrl = page.url();
console.log('Redirect URL:', finalUrl);

if (finalUrl.includes('accounts.google.com')) {
  console.log('SUCCESS: Google OAuth redirect works');
} else if (finalUrl.includes('supabase.co')) {
  console.log('SUCCESS: Redirected to Supabase auth');
} else {
  console.log('CHECK: Still on', finalUrl);
}

await browser.close();
