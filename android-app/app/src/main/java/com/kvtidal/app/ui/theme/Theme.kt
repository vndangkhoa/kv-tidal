package com.kvtidal.app.ui.theme

import android.app.Activity
import androidx.compose.foundation.isSystemInDarkTheme
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

val TidalDarkColorScheme = darkColorScheme(
    primary = DarkAppleColors.accent,
    onPrimary = DarkAppleColors.onAccent,
    primaryContainer = DarkAppleColors.surfaceElevated,
    onPrimaryContainer = DarkAppleColors.labelPrimary,
    secondary = DarkAppleColors.accent,
    onSecondary = DarkAppleColors.onAccent,
    tertiary = DarkAppleColors.hiResGold,
    onTertiary = DarkAppleColors.onAccent,
    background = DarkAppleColors.canvasPrimary,
    onBackground = DarkAppleColors.labelPrimary,
    surface = DarkAppleColors.surfaceGrouped,
    onSurface = DarkAppleColors.labelPrimary,
    surfaceVariant = DarkAppleColors.surfaceElevated,
    onSurfaceVariant = DarkAppleColors.labelSecondary,
    outline = DarkAppleColors.separator,
    error = DarkAppleColors.destructive,
    onError = DarkAppleColors.labelPrimary
)

val TidalLightColorScheme = lightColorScheme(
    primary = LightAppleColors.accent,
    onPrimary = LightAppleColors.onAccent,
    primaryContainer = LightAppleColors.surfaceElevated,
    onPrimaryContainer = LightAppleColors.labelPrimary,
    secondary = LightAppleColors.accent,
    onSecondary = LightAppleColors.onAccent,
    tertiary = LightAppleColors.hiResGold,
    onTertiary = LightAppleColors.onAccent,
    background = LightAppleColors.canvasPrimary,
    onBackground = LightAppleColors.labelPrimary,
    surface = LightAppleColors.surfaceGrouped,
    onSurface = LightAppleColors.labelPrimary,
    surfaceVariant = LightAppleColors.surfaceElevated,
    onSurfaceVariant = LightAppleColors.labelSecondary,
    outline = LightAppleColors.separator,
    error = LightAppleColors.destructive,
    onError = LightAppleColors.onAccent
)

@Composable
fun KVTidalTheme(
    darkTheme: Boolean = isSystemInDarkTheme(),
    content: @Composable () -> Unit
) {
    val applePalette = if (darkTheme) DarkAppleColors else LightAppleColors
    val colorScheme = if (darkTheme) TidalDarkColorScheme else TidalLightColorScheme

    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            window.statusBarColor = android.graphics.Color.TRANSPARENT
            window.navigationBarColor = android.graphics.Color.TRANSPARENT
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = !darkTheme
                isAppearanceLightNavigationBars = !darkTheme
            }
        }
    }

    CompositionLocalProvider(LocalAppleColors provides applePalette) {
        MaterialTheme(
            colorScheme = colorScheme,
            typography = Typography,
            content = content
        )
    }
}
