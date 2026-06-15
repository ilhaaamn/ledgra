Feature:
1. Account & Authentication Management
Seamless Onboarding: Secure sign-up and login utilizing Supabase Auth (supports Magic Links, Google/Apple OAuth, and standard email/password).

Row-Level Security (RLS): Strict database-level isolation ensuring a user's financial data and receipt images are completely inaccessible to other accounts.

Profile Configuration: Users can set their default fiat currency and primary timezone for accurate monthly reporting.

2. Custom Budget Envelopes
Envelope Creation: Users can define fully custom budget categories (e.g., "Jajan," "Groceries," "Utilities") without being restricted to pre-set lists.

Target Allocations: Ability to assign specific monthly spending limits to each custom envelope (e.g., 50 BHD).

Dynamic Adjustments: Users can edit envelope names, update monthly limits, or delete categories dynamically. Deleting a category prompts the user to reassign historical transactions.

Rollover Logic (Optional Toggle): Users can choose whether leftover balances in a specific envelope roll over to the next month or reset to zero.

3. AI Receipt Capture & Asynchronous Processing
Cross-Device Image Upload: Users can snap photos via their mobile camera or upload image files from their laptop file system.

Edge Function Orchestration: Uploading an image to Supabase Storage triggers an asynchronous background Edge Function, preventing browser UI freezing during the 5–10 second AI processing window.

Vision-Language Extraction: The AI model strictly parses the image to extract:

Merchant Name

Transaction Date & Time

Total Amount & Tax

Individual Line Items

Smart Auto-Categorization: The AI evaluates the extracted merchant and items to recommend the most logical match from the user's custom budget envelopes.

Human-in-the-Loop Confirmation: A pre-filled confirmation screen allows the user to review the AI's extraction, manually override the suggested category or amount, and approve the deduction.

4. Real-Time Dashboard & Analytics
Income vs. Spending Overview: A centralized, top-level summary showing total incoming cash flow against total outgoing expenses for the current month.

Visual Progress Bars: Each custom budget envelope displays a real-time progress indicator (e.g., visually showing 40 / 50 BHD utilized).

Instant Deductions: Upon approving a receipt scan, the parsed total is immediately deducted from the assigned envelope, reflecting globally across all synced devices.

Historical Trends: Line graphs and breakdown charts generated using a React charting library (like Recharts) to visualize month-over-month spending habits.

5. Streamlined Wallet & Asset System
Single-Currency Architecture: The application operates strictly on a single primary fiat currency (e.g., BHD), simplifying the database schema and ensuring the dashboard instantly reflects exact, unified totals without requiring conversion calculations.

Physical Asset Tracking: Allows users to maintain ledgers of physical holdings alongside their daily cash budget. The application logic standardizes specific asset valuations (e.g., explicitly tracking physical Dinar coins at a strict 4.25-gram standard weight per unit) to ensure accurate portfolio tracking.

Manual Entry Fallback: Alternative input mechanisms allowing users to manually type out expenses when a physical receipt is unavailable or illegible.

6. Progressive Web App (PWA) Capabilities
Cross-Platform Installation: Configured with a Web App Manifest, allowing users to "Install" the Next.js app directly to their iOS/Android home screen or desktop taskbar via a Chrome/Edge browser.

Responsive UI Design: Built with Tailwind CSS and an optimized component library (like Shadcn UI) to ensure the interface automatically adapts from an expansive desktop dashboard to a compact, thumb-friendly mobile layout.

Service Worker Caching: Caches core UI assets to ensure the app loads instantly, even on unstable mobile networks, providing a native-like launch experience.
