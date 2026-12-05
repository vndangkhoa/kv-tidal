## KV Tidal Android v1.1.0

- **Apple HIG & Liquid Glass Redesign**:
  - Applied a disciplined two-layer visual architecture: frosted Liquid Glass chrome exclusively on floating navigation capsules, mini-player pills, convertible sidebars, top transport bars, and modal sheets; crisp solid Inset Grouped surfaces on content cards and lists.
  - Added automatic semantic Light & Dark appearance (`isSystemInDarkTheme()`), P3-balanced cyan studio accent (`#00D4E5`), Apple typography scale (`11sp` minimum floor), hairline separators, and >=44dp touch targets while keeping `FullPlayerScreen` in an immersive permanently dark studio canvas.
- **4-Tier Responsive Form-Factor Layouts**:
  - **Mobile (`<600dp`)**: Floating Liquid Glass capsule bottom tab bar + floating MiniPlayer pill.
  - **Foldable Portrait (`600–839dp`)**: Adaptive `TidalNavigationRail`, hinge-safe even 2-column grids, and 2-pane Now Playing split.
  - **Tablet (`840–1099dp`)**: Convertible `AppleNavigationSidebar` with quick output-stage shortcut and 2-column Settings grid.
  - **Desktop (`>=1100dp`)**: Expanded sidebar + unified `DesktopTopTransportBar` (with zero persistent bottom chrome) and 2-pane `DetailScreen`.
- **Visual QC Polish**:
  - Refined 2-line terminal labels in `OutputDeviceSheet`, wrapped 2-pane EP tracklists on `DetailScreen`, added top safe-area scrim under status bar icons, and deduplicated version badges in `SettingsScreen`.
