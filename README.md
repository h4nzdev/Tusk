Add a new “Tools” page to the Tusk web app that lets users draw, edit, and save basic shapes (rectangle, circle, line) with simple styling options.

**Implementation requirements**
- Create a route `/tools` in the Express server and a corresponding controller stub (if needed for future persistence).
- Add a navigation item in the main menu/sidebar that links to the new Tools page, preserving the existing navigation layout.
- Build a React page component `ToolsPage.jsx` (or `.tsx`) under the appropriate UI folder.
- Integrate a drawing library (e.g., fabric.js or konva) to provide a canvas where users can:
  - Select shape type (rectangle, circle, line) from a toolbar.
  - Click‑and‑drag to place the shape on the canvas.
  - Select a shape to move, resize, or delete it.
  - Adjust basic styling: fill color, stroke color, stroke width.
- Implement a “Save” button that serializes the canvas state (JSON) and sends it to a new API endpoint `/api/tools/save` (POST). Create a simple Mongoose model `ToolCanvas` with fields `userId`, `name`, `data` (JSON), and timestamps.
- Ensure the API validates the payload (must be valid JSON, non‑empty) and returns success/failure status.
- On page load, fetch any saved canvas data for the logged‑in user (GET `/api/tools/:userId`) and populate the canvas.
- Add unit tests for the new controller and integration tests for the front‑end shape actions (using React Testing Library / Jest).

**Constraints**
- Keep modifications localized: only add new files or extend existing navigation/menu components; do not alter unrelated routes or UI.
- Preserve current UI/UX behavior; the new page must not break existing navigation or state management.
- Validate all user inputs (color strings, numeric stroke widths) and handle edge cases (e.g., empty canvas on save).
- Follow the project’s coding style (ESLint rules, TypeScript if used, functional React components, hooks).

**Done when**
- The Tools page is reachable from the main navigation and loads without errors.
- Users can draw rectangles, circles, and lines, move/resize/delete them, and change fill/border colors and widths.
- The “Save” button persists the canvas state to MongoDB and reloads it correctly on subsequent visits.
- All new API endpoints have proper validation and return appropriate responses.
- No existing tests fail; new tests for the Tools feature pass.