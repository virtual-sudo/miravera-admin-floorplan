# Deployment Guide - Interactive Floor Plan (Admin Side)

## Local Development

### Prerequisites
- Node.js 18+ and npm 9+
- A Gemini API key from [Google AI Studio](https://aistudio.google.com/app/apikey)

### Setup
1. Install dependencies:
   ```bash
   npm install
   ```

2. Create `.env` file with required environment variables:
   ```bash
   GEMINI_API_KEY=your_actual_api_key_here
   APP_URL=http://localhost:3000
   ```

3. Start development server:
   ```bash
   npm run dev
   ```
   The server will start at `http://localhost:3000`

## Netlify Deployment

### Prerequisites
- Netlify account (free tier available)
- GitHub repository connected to Netlify
- Environment variables configured

### Automatic Deployment
The project includes `netlify.toml` configuration for automatic Netlify deployments:

1. Push your code to GitHub
2. Connect your repository to Netlify:
   - Go to [app.netlify.com](https://app.netlify.com)
   - Click "New site from Git"
   - Select your GitHub repository
   - Netlify will auto-detect the build configuration from `netlify.toml`

3. Set environment variables in Netlify UI:
   - Go to Site Settings → Build & deploy → Environment
   - Add `GEMINI_API_KEY` with your actual API key
   - `APP_URL` will be automatically set (use Netlify domain)

### Build Configuration
- **Build Command:** `npm run build`
- **Publish Directory:** `dist`
- **Node Version:** 18

### What the Build Does
1. Builds React app with Vite
2. Bundles server.ts with esbuild
3. Outputs to `dist/` directory with:
   - `index.html` - SPA frontend
   - `server.cjs` - Node.js server bundle
   - Static assets

### Production Considerations
- Ensure `GEMINI_API_KEY` is set in Netlify environment variables
- `APP_URL` should match your Netlify domain (e.g., `https://your-app.netlify.app`)
- Database file (`db_store.json`) will be created automatically on first run
- For persistent data, consider using a database service instead of file storage

### Manual Build & Test
```bash
npm run build        # Create production build
npm run start        # Run production build locally
npm run preview      # Preview production build with Vite
```

### Troubleshooting
- If build fails, check `npm run lint` for TypeScript errors
- Ensure all environment variables are set
- Check Netlify deploy logs for detailed error messages
- Test locally with `npm run dev` before pushing

## File Structure
```
.
├── src/                 # React frontend
├── server.ts           # Express backend
├── vite.config.ts      # Vite configuration
├── tsconfig.json       # TypeScript configuration
├── netlify.toml        # Netlify configuration ✓
├── .env                # Local environment (not committed)
├── .env.example        # Environment template (committed)
├── package.json        # Dependencies
└── dist/               # Build output (generated)
```

## Database
The app uses a local JSON file (`db_store.json`) for storage:
- Auto-created on first run
- Stores floor plans, bays, and unit data
- Persists across server restarts
- **Note:** For multi-instance deployments, migrate to a proper database (MongoDB, PostgreSQL, etc.)

## Security Notes
- Never commit `.env` with real API keys
- Store `GEMINI_API_KEY` securely in Netlify secrets
- Use strong authentication for admin access
- Validate all uploaded images and data on the backend
