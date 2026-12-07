# Startup Scout Career Compass

Use the uploaded **Mapped.com screenshots and videos as high-level design and UX references** for the Sbox website.

Do **not copy Mapped's branding, colors, layouts, illustrations, content, or visual identity**. Use the references only to understand the level of product quality, spacing, typography, navigation, information hierarchy, interaction design, dashboards, and overall premium experience.

### 1. Sbox Product Identity

Sbox is **not a physical-AI platform like Mapped**.

Sbox is an **AI-powered startup discovery, job application, personalized outreach, application tracking, and career management platform**.

The design should therefore communicate:

**AI intelligence + productivity + career opportunities + professional workflow + automation**

Create an original identity specifically for Sbox.

---

### 2. Modern Color System

Do **not force a predefined color palette**.

Instead, intelligently create a **modern, premium color system that fits Sbox's purpose and brand**.

The color system should:

- Feel contemporary and technically sophisticated
- Work beautifully in both dark and light surfaces where appropriate
- Provide strong accessibility and contrast
- Clearly distinguish primary actions, secondary actions, warnings, success, errors, and informational states
- Use gradients selectively for important visual moments
- Avoid excessive neon, oversaturated colors, or generic AI-purple styling
- Maintain excellent readability for tables, dashboards, forms, charts, and long text
- Create a recognizable Sbox visual identity

You may experiment with modern combinations of cool and neutral tones, subtle gradients, accent colors, and layered surfaces.

**Choose the final palette based on what looks best for the Sbox product rather than following a fixed color specification.**

Create reusable design tokens so the entire application uses the same color system consistently.

---

### 3. Premium Product Experience

The website should feel like a serious, production-ready SaaS product rather than an AI-generated template.

Prioritize:

- Strong typography
- Excellent spacing
- Clear hierarchy
- Refined navigation
- Layered surfaces
- Professional cards and panels
- High-quality tables
- Elegant forms
- Clear status badges
- Consistent icons
- Good empty states
- Useful loading states
- Helpful error states
- Smooth transitions
- Consistent component behavior

Every screen should feel like part of the same product.

---

### 4. Main Sbox Workspace

Create a unified workspace with navigation for:

- Overview
- My Profile
- Discover
- Applications
- Outreach
- Calendar
- Documents
- Analytics

The user should be able to move naturally between discovery, matching, outreach, applications, and follow-ups.

Do **not** create login, signup, OAuth, authentication, or account-management screens.

---

### 5. Profile + Resume Intelligence

Create a powerful profile workspace.

Allow users to manage:

- Personal information
- Skills
- Education
- Experience
- Projects
- Career interests
- Preferred roles
- Preferred industries

Add a polished **Resume Auto-Extraction** frontend experience:

**Upload → Processing → Extracted Information → Review → Edit → Apply to Profile**

Show extraction progress and allow users to correct information before applying it.

The current backend does not provide a resume extraction API, so do not invent one. Make the frontend architecture ready for future integration.

---

### 6. Startup Discovery & Matching

Integrate the existing backend matching workflow.

Use:

`POST /matches`

Display ranked startup opportunities with:

- Startup
- Sector
- Stage
- Founder
- Website
- LinkedIn
- Email
- Verification status
- Match score
- Match reason

Preserve backend ranking exactly.

Add frontend enhancements such as:

- Search
- Filtering
- Sorting
- Saved/favorite startups
- Comparison view
- Quick preview
- Grid/table toggle
- Match-score visualization

Frontend-only features are allowed when they don't interfere with backend functionality.

---

### 7. Startup Intelligence Workspace

Create a detailed startup page that makes research easy.

Use:

`GET /startup/{startup_id}`

Organize the information into clear sections rather than simply displaying raw fields.

Consider frontend enhancements such as:

- Company overview
- Founder profile
- Match explanation
- Opportunity summary
- Contact information
- Quick actions
- Related outreach
- Application status
- Activity timeline

Make the page feel like an intelligent research workspace.

---

### 8. AI Outreach Workspace

Create a complete email workflow using the existing APIs.

Generate personalized outreach through:

`POST /email/generate`

Allow the user to:

- Generate
- Review
- Edit
- Save
- Regenerate
- Copy
- Preview

Save edits through:

`PUT /email/{outreach_id}`

Add useful frontend-only functionality such as:

- Unsaved changes detection
- Character/word count
- Email preview
- Subject suggestions UI
- Draft state
- Copy-to-clipboard
- Regenerate confirmation

Do not invent backend functionality.

---

### 9. Attachments + Test Mode

Support PDF/DOCX attachments according to the backend rules:

- 5 MB maximum per file
- 10 MB total
- PDF/DOCX only
- Browser-memory handling
- No attachment database

Use:

`POST /outreach/{outreach_id}/send`

for sending.

Sbox is currently a **TEST MODE system**.

The frontend must clearly communicate that emails are actually sent only to the configured `SENDER_EMAIL`.

Do not provide a custom recipient field.

Make TEST MODE visually obvious without making the interface look alarming or unfinished.

---

### 10. Applications, Outreach & Calendar

Create an integrated career-management experience.

Applications can be organized into:

**Saved → Contacted → Applied → Follow-up → Interview → Offer → Closed**

Add useful frontend interactions such as:

- Drag-and-drop Kanban
- Filters
- Search
- Tags
- Priority indicators
- Notes
- Activity timeline
- Quick actions

Create a calendar for:

- Application deadlines
- Follow-ups
- Interviews
- Meetings
- Reminders

Support Month, Week, and Upcoming views.

If the backend does not persist these features yet, do not pretend that it does. Keep them architected for future backend integration.

---

### 11. Dashboard & Analytics

Create a useful overview dashboard using real available data.

Show things such as:

- Matching activity
- Applications
- Outreach
- Follow-ups
- Interviews
- Upcoming events

Add useful visualizations such as:

- Application pipeline
- Outreach activity
- Match-score distribution
- Activity timeline
- Status breakdown
- Progress indicators

Do not fabricate statistics.

When there is no data, create useful empty states instead of fake charts.

---

### 12. Frontend Enhancements

You may add thoughtful frontend-only features that improve usability without changing the backend contract.

Consider:

- Global search
- Command palette
- Keyboard shortcuts
- Favorites/bookmarks
- Recent activity
- Recently viewed startups
- Saved filters
- Sort preferences
- Table/grid switching
- Quick-preview drawers
- Tooltips
- Confirmation dialogs
- Toast notifications
- Clipboard actions
- Draft indicators
- Unsaved-change warnings
- Responsive sidebars
- Collapsible panels
- Onboarding hints
- Contextual help
- Skeleton loading
- Optimistic UI where safe
- Local UI preferences

Only add features that genuinely improve the workflow. Avoid unnecessary complexity.

---

### 13. Motion, Visualization & Visual Polish

Use purposeful animations throughout the product.

Include subtle:

- Page transitions
- Hover states
- Card interactions
- Panel transitions
- Loading animations
- AI-generation animations
- Chart animations
- Progress animations
- Modal/drawer transitions
- Success feedback
- Micro-interactions

Use visualizations where they communicate information, not simply for decoration.

Create polished skeletons, empty states, error states, tooltips, and confirmation feedback.

The result should feel smooth and responsive without becoming flashy.

---

### 14. Technical Rules & Final Standard

Use a clean modern frontend architecture with:

- React
- TypeScript
- Tailwind CSS
- shadcn/ui
- Lucide icons
- Suitable charting library
- Reusable components
- Centralized API layer

Use:

`VITE_API_BASE_URL`

for the existing FastAPI backend.

Existing backend endpoints:

- `GET /`
- `POST /matches`
- `GET /startup/{startup_id}`
- `POST /email/generate`
- `PUT /email/{outreach_id}`
- `POST /outreach/{outreach_id}/send`
- `GET /outreach`

The backend is the **source of truth**.

Do not modify the backend, invent APIs, invent database fields, or duplicate backend logic.

Build the frontend as a **single cohesive Sbox product**.

The final design should take the **quality, structure, and UX discipline** of the Mapped references while creating a completely different and original Sbox identity.

The result should feel:

**Modern, intelligent, premium, fast, focused, visually distinctive, and genuinely useful.**

Use your design judgment to select the best modern colors, gradients, typography, spacing, animations, visualizations, and component treatments for Sbox rather than rigidly following a predefined style.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/54708670-1139-4195-bfaa-29c92a60bea2).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
