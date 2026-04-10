# SHOGUN Deployment Guide

## 1. Supabase Setup

```bash
# Install Supabase CLI
brew install supabase/tap/supabase

# Link to your project
supabase link --project-ref <your-project-ref>

# Apply migrations
supabase db push
```

### Required environment variables (Supabase Dashboard → Settings → API):
- `SUPABASE_URL`
- `SUPABASE_ANON_KEY`
- `SUPABASE_SERVICE_ROLE_KEY`

### Enable Google OAuth:
1. Supabase Dashboard → Authentication → Providers → Google
2. Set Client ID + Secret from Google Cloud Console

## 2. Stripe Setup

1. Create products in Stripe Dashboard:
   - Monthly: $62/month
   - Annual: $588/year ($49/month)
2. Copy Price IDs to env vars:
   - `STRIPE_PRICE_MONTHLY`
   - `STRIPE_PRICE_ANNUAL`
3. Create webhook endpoint pointing to `https://api.syogun.com/billing/webhook`
4. Set `STRIPE_WEBHOOK_SECRET`

## 3. API Deployment (Cloud Run)

### Manual:
```bash
cd api
docker build -t shogun-api .
docker tag shogun-api gcr.io/<PROJECT_ID>/shogun-api
docker push gcr.io/<PROJECT_ID>/shogun-api
gcloud run deploy shogun-api \
  --image gcr.io/<PROJECT_ID>/shogun-api \
  --region asia-northeast1 \
  --allow-unauthenticated
```

### Automated (GitHub Actions):
Set these GitHub Secrets:
- `GCP_PROJECT_ID`
- `GCP_WORKLOAD_IDENTITY_PROVIDER`
- `GCP_SERVICE_ACCOUNT`

Then push to `main` — the API deploys automatically.

### Cloud Run env vars (set via Secret Manager):
```
SUPABASE_URL, SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY,
OPENAI_API_KEY, STRIPE_SECRET_KEY, STRIPE_WEBHOOK_SECRET,
STRIPE_PRICE_MONTHLY, STRIPE_PRICE_ANNUAL, APP_URL
```

## 4. Desktop App Release

### Code signing (macOS):
Set GitHub Secrets:
- `APPLE_CERTIFICATE` (base64 .p12)
- `APPLE_CERTIFICATE_PASSWORD`
- `APPLE_SIGNING_IDENTITY`
- `APPLE_ID`, `APPLE_PASSWORD`, `APPLE_TEAM_ID`

### Create a release:
```bash
git tag v0.1.0
git push origin v0.1.0
```
GitHub Actions builds, signs, notarizes, and creates a draft release.

### Updater:
Generate signing keys:
```bash
pnpm tauri signer generate -w ~/.tauri/shogun.key
```
Set the public key in `tauri.conf.json` → `plugins.updater.pubkey`.

## 5. Mobile App

```bash
cd mobile
npx eas build --platform ios
npx eas submit --platform ios
```

### Required env vars (in `.env` or EAS secrets):
```
EXPO_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-key
EXPO_PUBLIC_API_URL=https://api.syogun.com
```
