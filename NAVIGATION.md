# Liquid-glass navigation

The glass bar is the primary navigation for Home, Deadlines, Calendar, Capture, Resources, Insights, and Settings. It integrates with the existing dashboard through a navigation event and follows the ambient theme selected in Settings.

- `components/ui/liquid-glass-navbar.tsx` contains the React component and its original author attribution.
- `styles/liquid-glass.css` contains the navigation styles.
- `src/navigation.tsx` connects the component to the workspace views.

On small screens the navigation sits at the bottom. The HTML fallback provides navigation if the React bundle cannot load. The active indicator has a CSS fallback when WebGL is unavailable. The navigation respects reduced-motion preferences and supports keyboard access.

Run `npm ci`, `npm run typecheck`, `npm test`, and `npm run build` to check and rebuild the UI. See the [README](README.md#development) for the runtime requirements.
