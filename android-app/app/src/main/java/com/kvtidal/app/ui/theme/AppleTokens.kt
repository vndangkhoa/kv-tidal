package com.kvtidal.app.ui.theme

import androidx.compose.runtime.Composable
import androidx.compose.runtime.ReadOnlyComposable
import androidx.compose.runtime.staticCompositionLocalOf
import androidx.compose.ui.graphics.Color

data class AppleColorPalette(
    val isDark: Boolean,
    val canvasPrimary: Color,
    val surfaceGrouped: Color,
    val surfaceElevated: Color,
    val surfaceFill: Color,
    val labelPrimary: Color,
    val labelSecondary: Color,
    val labelTertiary: Color,
    val accent: Color,
    val onAccent: Color,
    val accentSoft: Color,
    val hiResGold: Color,
    val hiResGoldSoft: Color,
    val signalGreen: Color,
    val signalGreenSoft: Color,
    val destructive: Color,
    val destructiveSoft: Color,
    val separator: Color,
    val glassFill: Color,
    val glassFillSubtle: Color,
    val glassStroke: Color,
    val glassShadow: Color
)

val DarkAppleColors = AppleColorPalette(
    isDark = true,
    canvasPrimary = Color(0xFF000000),
    surfaceGrouped = Color(0xFF1C1C1E),
    surfaceElevated = Color(0xFF2C2C2E),
    surfaceFill = Color(0xFF3A3A3C),
    labelPrimary = Color(0xFFF5F5F7),
    labelSecondary = Color(0xFFA1A1A6),
    labelTertiary = Color(0xFF8E8E93),
    accent = Color(0xFF00D4E5),
    onAccent = Color(0xFF000000),
    accentSoft = Color(0x2400D4E5),
    hiResGold = Color(0xFFF5B731),
    hiResGoldSoft = Color(0x24F5B731),
    signalGreen = Color(0xFF30D158),
    signalGreenSoft = Color(0x2430D158),
    destructive = Color(0xFFFF453A),
    destructiveSoft = Color(0x24FF453A),
    separator = Color(0x26FFFFFF),
    glassFill = Color(0xD21E1E22),
    glassFillSubtle = Color(0xB818181B),
    glassStroke = Color(0x29FFFFFF),
    glassShadow = Color(0x70000000)
)

val LightAppleColors = AppleColorPalette(
    isDark = false,
    canvasPrimary = Color(0xFFF2F2F7),
    surfaceGrouped = Color(0xFFFFFFFF),
    surfaceElevated = Color(0xFFE5E5EA),
    surfaceFill = Color(0xFFD1D1D6),
    labelPrimary = Color(0xFF1D1D1F),
    labelSecondary = Color(0xFF636366),
    labelTertiary = Color(0xFF6E6E73),
    accent = Color(0xFF007A8C),
    onAccent = Color(0xFFFFFFFF),
    accentSoft = Color(0x1C007A8C),
    hiResGold = Color(0xFF9A6700),
    hiResGoldSoft = Color(0x1C9A6700),
    signalGreen = Color(0xFF1E7E34),
    signalGreenSoft = Color(0x1C1E7E34),
    destructive = Color(0xFFD70015),
    destructiveSoft = Color(0x1CD70015),
    separator = Color(0x1A000000),
    glassFill = Color(0xDCFBFBFD),
    glassFillSubtle = Color(0xC8F5F5F7),
    glassStroke = Color(0x1A000000),
    glassShadow = Color(0x24000000)
)

val LocalAppleColors = staticCompositionLocalOf { DarkAppleColors }

object AppleTheme {
    val colors: AppleColorPalette
        @Composable
        @ReadOnlyComposable
        get() = LocalAppleColors.current
}
