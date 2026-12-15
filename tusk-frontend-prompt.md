# Tusk Frontend --- UI/UX Implementation Prompt

## Role

Act as a senior frontend developer and product designer. Build the
**frontend only** for Tusk, an AI-powered project and task management
platform that helps developers keep clients informed.

Your goal is to create a polished, modern, responsive product interface
with a clear visual identity. Focus on usability, thoughtful
interactions, and realistic sample data.

## Before You Start --- Read the Existing Project

1.  Inspect the repository structure and identify the current frontend
    framework, routing, styling system, component library, and existing
    conventions.
2.  Read the project's `AGENTS.md` files and follow their instructions.
    Check the root and any relevant subfolders before editing files.
3.  Inspect the `.agents/` directory, if it exists. Read the relevant
    skills and follow their design, frontend, accessibility, and
    implementation guidance.
4.  Check for any existing design skills or design-system instructions
    available in the project or the coding environment. Read and apply
    the relevant ones before designing.
5.  Review the existing application before making changes. Reuse working
    components, styles, and patterns where appropriate.
6.  Do not create duplicate components, pages, utilities, or design
    systems if suitable ones already exist.

If a referenced skills folder or file does not exist, do not invent its
contents. Continue using the instructions and conventions that are
actually available.

## Product Overview

**Product name:** Tusk

**Product concept:** A developer-focused project management workspace
that combines task tracking, GitHub repository activity,
developer-written project updates, and an AI assistant that can explain
project progress to clients.

For this frontend stage, build the interface and realistic interactions
using mock data where backend services are not yet available.

Do not implement backend services, database schemas, real
authentication, GitHub API integration, AI API calls, or email delivery.
Prepare clean frontend integration points where needed, but do not
pretend these services are connected.

## Main Users

-   **Developer:** Creates projects, manages tasks, connects or views
    repositories, writes progress updates, and shares project access
    with clients.
-   **Client:** Views shared project progress and can ask questions
    through the project AI assistant. A client account may be optional
    in the future.

## Main Design Direction

Create a professional SaaS dashboard that feels modern, calm, and
developer-friendly.

Design principles:

-   Clean visual hierarchy and consistent spacing.
-   Strong typography and readable content.
-   A restrained, cohesive color palette.
-   Clear status indicators without excessive bright colors.
-   Well-designed empty, loading, error, and success states.
-   Responsive layouts for desktop, tablet, and mobile.
-   Accessible contrast, keyboard navigation, and visible focus states.
-   Useful interactions rather than decorative controls.
-   Avoid generic AI-looking layouts, excessive gradients, oversized
    rounded cards, and unnecessary animations.

Use the existing project's design system if one is already established.
If there is no design system, create a small, consistent set of design
tokens and reusable components before building individual pages.

## Main Application Layout

Create a developer workspace with:

### 1. Sidebar Navigation

Include:

-   Overview
-   Projects
-   Tasks
-   Updates
-   GitHub Activity
-   Shared Access
-   Settings

The sidebar should support a compact or collapsed state if appropriate.
On smaller screens, use a practical mobile navigation pattern.

### 2. Top Bar

Include:

-   Current page title or breadcrumb.
-   Project switcher where relevant.
-   Search or command-search entry point.
-   Notifications.
-   User profile menu.

Keep the top bar consistent across the main workspace.

## Required Frontend Pages

### 1. Overview Dashboard

Show a useful summary of the developer's workspace:

-   Total projects.
-   Tasks in progress.
-   Completed tasks.
-   Recent project updates.
-   Recent GitHub activity.
-   Projects needing attention.
-   Upcoming or overdue tasks, if applicable.

Use realistic sample data. Every summary should link to a relevant page
or filtered view.

### 2. Projects

Create a project listing page with:

-   Project name and short description.
-   Project status.
-   Repository connection status.
-   Recent activity.
-   Task progress.
-   Client-sharing status.
-   Search, filtering, and sorting.
-   Create-project interaction.

Include a project detail page with sections or tabs for:

-   Overview
-   Tasks
-   Updates
-   GitHub Activity
-   AI Assistant
-   Sharing

Use a consistent project header and make the current project easy to
identify.

### 3. Tasks

Create a task management interface with:

-   Task title and description.
-   Status: To Do, In Progress, In Review, Completed.
-   Priority.
-   Assignee.
-   Due date.
-   Related project.
-   Optional GitHub reference.

Provide useful list and board views if they fit the existing project
structure. Include working frontend interactions for creating, editing,
filtering, searching, and changing task status. Persist mock changes in
frontend state for the current session.

### 4. Developer Updates

Create a documentation-style update editor.

Each update should support:

-   Title.
-   Summary.
-   What was completed.
-   What is currently in progress.
-   Blockers or pending work.
-   Related tasks or GitHub activity.
-   Attachments or screenshot placeholders.
-   Draft and published states.

The editor should feel like a clean document-writing experience, not a
complicated form.

Create an updates history page where developers can browse published
updates by project and date.

### 5. GitHub Activity

Create a repository activity interface with realistic mock data for:

-   Repository name and branch.
-   Latest commits.
-   Pull requests.
-   Issues.
-   Merge status.
-   Activity timestamps.
-   Repository connection state.

Clearly label this information as sample or demo data until a real
GitHub integration exists. Do not display fake live synchronization
states.

### 6. AI Project Assistant

Create a project-specific chat interface.

The interface should include:

-   Conversation history.
-   Message composer.
-   Suggested questions.
-   Clear loading and empty states.
-   Source references or context labels showing which project updates,
    tasks, or GitHub activity support an answer.

Use a small set of predefined mock responses to demonstrate the
experience. Do not claim that a real AI model is connected.

#### GenUI-style responses

Design the chat so that assistant responses can display more than plain
text. Include reusable response layouts for:

-   Project progress summary cards.
-   Task lists.
-   Development timelines.
-   GitHub activity summaries.
-   Simple charts or statistics.
-   Feature status breakdowns.

Keep these response layouts consistent and readable. Use the project's
existing chart or UI libraries if available; do not add large
dependencies without a clear reason.

### 7. Client Sharing

Create a sharing-management page or project sharing panel.

Include UI for:

-   Generating a unique share link.
-   Enabling passcode protection.
-   Setting an expiration date.
-   Revoking an existing link.
-   Choosing view-only access.
-   Showing whether a client account is required.

For the demo, generate a clearly fake local preview link or use a mock
value. Do not create a real public link or imply that the link is secure
until backend access control is implemented.

Also create a **client-facing shared project view**. It should be
simpler than the developer workspace and show only information intended
for the client:

-   Project overview.
-   Published updates.
-   Task progress summaries.
-   Approved GitHub activity.
-   AI assistant.

Do not expose developer-only settings, private notes, secrets, or
internal project data in the client view.

### 8. Settings and Profile

Create basic frontend screens for:

-   Developer profile.
-   Workspace preferences.
-   Notification preferences.
-   Connected repository display.
-   Account settings.

These are UI-only for this stage.

## Important Interaction Requirements

Build working frontend interactions for the main flows:

1.  Navigate between all main pages.
2.  Open a project and switch between its sections.
3.  Create and edit a task.
4.  Change a task's status and priority.
5.  Create an update, save it as a draft, and publish it in the mock
    interface.
6.  Filter and search projects, tasks, updates, and GitHub activity.
7.  Open the AI assistant, select a suggested question, and show a
    relevant mock response.
8.  Open the sharing settings, toggle passcode protection, change
    expiration, and preview the client view.
9.  Show useful confirmation or feedback after actions.

Do not leave visible buttons or controls non-functional. If a feature is
outside this frontend-only scope, clearly mark it as a disabled or
coming-soon feature.

## Component and Code Quality

-   Follow the repository's existing framework and coding conventions.
-   Use the language already established by the project. If starting
    from scratch, prefer JavaScript/JSX unless the repository already
    uses TypeScript.
-   Build reusable components for repeated UI patterns.
-   Keep components focused and avoid unnecessary abstraction.
-   Separate mock data from presentation components.
-   Keep page layouts consistent.
-   Use semantic HTML and accessible labels.
-   Avoid excessive dependencies.
-   Do not rewrite unrelated parts of the application.
-   Do not remove existing functionality unless it is necessary and
    approved.

## Responsive and Visual Quality Checks

Before considering the work complete:

-   Check the main dashboard at desktop and mobile widths.
-   Check project detail pages and task views at smaller widths.
-   Check the update editor for comfortable writing space.
-   Check the AI chat for readable messages and response cards.
-   Check the client-facing shared view separately from the developer
    workspace.
-   Check empty, loading, error, and success states.
-   Check for overflow, inconsistent spacing, broken layouts, and
    unreadable text.
-   Verify that all visible interactions work.

Use available browser preview, screenshot, or design-review skills and
tools if the project environment provides them. Follow the relevant
`.agents` and design skill instructions for how to inspect and improve
the result.

## Scope Boundaries

This task is **frontend only**.

Do not:

-   Build or modify backend APIs.
-   Set up a database.
-   Implement real authentication.
-   Connect to GitHub or request GitHub tokens.
-   Connect a real AI provider.
-   Send real emails.
-   Create real public sharing links.
-   Store secrets in frontend code.

Use mock data and clearly separated integration placeholders.

## Final Deliverables

When finished:

1.  Summarize the pages and components implemented.
2.  List the main interactions that work.
3.  Identify mock features that still need backend integration.
4.  List the files changed or created.
5.  Report any issues or incomplete items.
6.  Provide the command to run the frontend locally, based on the
    repository's actual setup.

**Work in small, logical steps. Inspect first, plan briefly, then
implement. Prioritize a cohesive and polished frontend over adding
unnecessary features.**
