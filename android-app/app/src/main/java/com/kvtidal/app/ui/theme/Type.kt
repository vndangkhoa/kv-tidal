package com.kvtidal.app.ui.theme

import androidx.compose.material3.Typography
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.Font
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.em
import androidx.compose.ui.unit.sp
import com.kvtidal.app.R

val TidalDisplayFontFamily = FontFamily(
    Font(R.font.yt_sans_medium, FontWeight.Medium),
    Font(R.font.yt_sans_medium, FontWeight.SemiBold),
    Font(R.font.yt_sans_bold, FontWeight.Bold),
    Font(R.font.yt_sans_bold, FontWeight.Black)
)

val YouTubeSansFontFamily = TidalDisplayFontFamily

// Apple HIG Type Scale (Strict >= 11.sp minimum floor)
val AppleLargeTitle = TextStyle(
    fontFamily = TidalDisplayFontFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 32.sp,
    lineHeight = 38.sp,
    letterSpacing = (-0.025).em
)

val AppleTitle1 = TextStyle(
    fontFamily = TidalDisplayFontFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 24.sp,
    lineHeight = 30.sp,
    letterSpacing = (-0.02).em
)

val AppleTitle2 = TextStyle(
    fontFamily = TidalDisplayFontFamily,
    fontWeight = FontWeight.Bold,
    fontSize = 20.sp,
    lineHeight = 25.sp,
    letterSpacing = (-0.015).em
)

val AppleTitle3 = TextStyle(
    fontFamily = TidalDisplayFontFamily,
    fontWeight = FontWeight.SemiBold,
    fontSize = 18.sp,
    lineHeight = 23.sp,
    letterSpacing = (-0.01).em
)

val AppleHeadline = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.SemiBold,
    fontSize = 16.sp,
    lineHeight = 21.sp,
    letterSpacing = (-0.01).em
)

val AppleBody = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Normal,
    fontSize = 15.sp,
    lineHeight = 20.sp
)

val AppleSubhead = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Normal,
    fontSize = 14.sp,
    lineHeight = 19.sp
)

val AppleFootnote = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Medium,
    fontSize = 13.sp,
    lineHeight = 17.sp
)

val AppleCaption1 = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.Medium,
    fontSize = 12.sp,
    lineHeight = 16.sp
)

val AppleCaption2 = TextStyle(
    fontFamily = FontFamily.SansSerif,
    fontWeight = FontWeight.SemiBold,
    fontSize = 11.sp,
    lineHeight = 14.sp
)

// Compatibility aliases mapped cleanly onto Apple scale
val YtmDisplay01 = AppleLargeTitle.copy(color = TidalWhite)
val YtmDisplay02 = AppleTitle1.copy(color = TidalWhite)
val YtmEntityHeaderTitle = AppleTitle1.copy(color = TidalWhite)
val YtmTitle03 = AppleTitle3.copy(color = TidalWhite)
val YtmTitle02 = AppleHeadline.copy(fontSize = 15.sp, lineHeight = 20.sp, color = TidalWhite)
val YtmSubtitle01 = AppleSubhead.copy(color = TidalWhite67)
val YtmCaption02 = AppleCaption1.copy(color = TidalWhite67)
val YtmCaption03 = AppleCaption2.copy(color = TidalWhite67)

val Typography = Typography(
    displayLarge = AppleLargeTitle.copy(color = Color.Unspecified),
    headlineLarge = AppleLargeTitle.copy(color = Color.Unspecified),
    headlineMedium = AppleTitle1.copy(color = Color.Unspecified),
    titleLarge = AppleTitle2.copy(color = Color.Unspecified),
    titleMedium = AppleHeadline.copy(color = Color.Unspecified),
    bodyLarge = AppleBody.copy(color = Color.Unspecified),
    bodyMedium = AppleSubhead.copy(color = Color.Unspecified),
    labelLarge = AppleHeadline.copy(color = Color.Unspecified),
    labelMedium = AppleCaption1.copy(color = Color.Unspecified),
    labelSmall = AppleCaption2.copy(color = Color.Unspecified)
)
