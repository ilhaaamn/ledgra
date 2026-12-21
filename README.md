This is a [Next.js](https://nextjs.org) project bootstrapped with [`create-next-app`](https://nextjs.org/docs/app/api-reference/cli/create-next-app).

## Getting Started

First, run the development server:

```bash
npm run dev
# or
yarn dev
# or
pnpm dev
# or
bun dev
```

Open [http://localhost:3000](http://localhost:3000) with your browser to see the result.

You can start editing the page by modifying `app/page.tsx`. The page auto-updates as you edit the file.

This project uses [`next/font`](https://nextjs.org/docs/app/building-your-application/optimizing/fonts) to automatically optimize and load [Geist](https://vercel.com/font), a new font family for Vercel.

## Password recovery

Before deploying, open **Authentication → Email Templates → Reset password** in the hosted Supabase project. Set the subject to **Your Aledgra password reset code** and paste [the recovery template](supabase/templates/recovery.html) into the body. Save it when the new page is available. The default link template does not display the `{{ .Token }}` code this form needs. Local Supabase loads the template from `supabase/config.toml` on startup.

To check delivery, use a test account at `/login`, select **Forgot password?**, and request a code. Enter it with matching new passwords. Confirm the new password works, the old password fails, and the used code is rejected. After a refresh, enter the email and choose **I already have a code** to resume.

Run `node --experimental-strip-types --test tests/password-recovery.test.mjs` on Node 22.6+ for the mocked Auth check.

## Learn More

To learn more about Next.js, take a look at the following resources:

- [Next.js Documentation](https://nextjs.org/docs) - learn about Next.js features and API.
- [Learn Next.js](https://nextjs.org/learn) - an interactive Next.js tutorial.

You can check out [the Next.js GitHub repository](https://github.com/vercel/next.js) - your feedback and contributions are welcome!

## Deploy on Vercel

The easiest way to deploy your Next.js app is to use the [Vercel Platform](https://vercel.com/new?utm_medium=default-template&filter=next.js&utm_source=create-next-app&utm_campaign=create-next-app-readme) from the creators of Next.js.

Check out our [Next.js deployment documentation](https://nextjs.org/docs/app/building-your-application/deploying) for more details.
