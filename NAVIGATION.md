# Liquid glass navigation

The navigation is a React/TypeScript island in the existing static app. Application records and storage are unchanged. The component supplied for this task is in `components/ui/liquid-glass-navbar.tsx`, with its CSS extracted into `styles/liquid-glass.css`. Its original author attribution is preserved in the component header. `src/navigation.tsx` connects it to the existing seven pages and ambient themes.

## Development

Run `npm ci`, `npm run typecheck`, `npm test`, then `npm run build`. Serve `dist/` for preview. CSS and JavaScript are bundled locally, including React, so production requires no CDN. `dist/navigation.js` and `dist/navigation.css` must accompany `index.html`.

`components/ui/` is the reusable UI component folder; `@/*` aliases are configured in `tsconfig.json`, and `components.json` supplies the shadcn-compatible folder layout. Tailwind is installed and its optional entry is `styles/tailwind.css`; the supplied component uses separate scoped CSS and does not need a global Tailwind reset. To add utility-based shadcn components later, compile this optional entry using the Tailwind CLI (install `@tailwindcss/cli`) and include its output. No framework migration is needed for this component.

## Integration decisions

Navigation uses the app's existing routes. The desktop sidebar remains available, while the liquid bar replaces the mobile quick dock after React mounts. If the new bundle cannot load, the original controls remain usable. Navigation sound is off so it does not compete with reminder and completion sound settings. Reduced motion, keyboard navigation, CSS fallback, hidden-tab pausing and idle rendering are supported. SVG refraction is disabled to preserve text clarity; the supplied WebGL water highlight remains active where supported.
