package com.kvtidal.app.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.shadow
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.Shape
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kvtidal.app.ui.theme.AppleLargeTitle
import com.kvtidal.app.ui.theme.AppleTheme

/**
 * Functional-layer Liquid Glass surface per Apple HIG (`liquid-glass.md`).
 * Reserved exclusively for floating navigation bars, sidebars, toolbars, MiniPlayer pills, and modal sheets.
 * Never use in content cards or list rows.
 */
@Composable
fun LiquidGlassSurface(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(24.dp),
    subtle: Boolean = false,
    tintColor: Color? = null,
    elevation: Dp = 14.dp,
    content: @Composable BoxScope.() -> Unit
) {
    val colors = AppleTheme.colors
    val fill = tintColor ?: if (subtle) colors.glassFillSubtle else colors.glassFill
    val topSpec = if (colors.isDark) Color.White.copy(alpha = 0.08f) else Color.White.copy(alpha = 0.36f)
    val bottomSpec = if (colors.isDark) Color.Black.copy(alpha = 0.08f) else Color.White.copy(alpha = 0.06f)

    Surface(
        modifier = modifier.shadow(
            elevation = elevation,
            shape = shape,
            ambientColor = colors.glassShadow,
            spotColor = colors.glassShadow
        ),
        shape = shape,
        color = fill,
        border = BorderStroke(0.75.dp, colors.glassStroke)
    ) {
        Box(
            modifier = Modifier.background(
                Brush.verticalGradient(listOf(topSpec, Color.Transparent, bottomSpec))
            ),
            content = content
        )
    }
}

/**
 * Scroll edge soft fade beneath floating functional chrome (`layout.md › Visual hierarchy`).
 */
@Composable
fun ScrollEdgeScrim(
    modifier: Modifier = Modifier,
    height: Dp = 112.dp
) {
    val canvas = AppleTheme.colors.canvasPrimary
    Box(
        modifier = modifier
            .fillMaxWidth()
            .height(height)
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.Transparent,
                        canvas.copy(alpha = 0.65f),
                        canvas.copy(alpha = 0.94f)
                    )
                )
            )
    )
}

/**
 * Top safe-area status bar scrim so scrolled content never clashes with clock/signal indicators.
 */
@Composable
fun TopStatusScrim(
    modifier: Modifier = Modifier
) {
    val canvas = AppleTheme.colors.canvasPrimary
    Box(
        modifier = modifier
            .fillMaxWidth()
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        canvas.copy(alpha = 0.94f),
                        canvas.copy(alpha = 0.72f),
                        Color.Transparent
                    )
                )
            )
            .statusBarsPadding()
            .height(14.dp)
    )
}

/**
 * Content-layer Apple Inset Grouped Card (`color.md` + `dark-mode.md`).
 * Solid semantic grouped surface — never blurred or frosted.
 */
@Composable
fun AppleGroupedCard(
    modifier: Modifier = Modifier,
    shape: Shape = RoundedCornerShape(16.dp),
    elevated: Boolean = false,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = AppleTheme.colors
    Surface(
        modifier = modifier,
        shape = shape,
        color = if (elevated) colors.surfaceElevated else colors.surfaceGrouped,
        border = BorderStroke(0.5.dp, colors.separator),
        content = { Column(content = content) }
    )
}

@Composable
fun AppleHairlineDivider(
    modifier: Modifier = Modifier,
    startIndent: Dp = 0.dp
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(start = startIndent)
            .height(0.5.dp)
            .background(AppleTheme.colors.separator)
    )
}

@Composable
fun AppleSheetGrabber(
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(top = 10.dp, bottom = 6.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .width(36.dp)
                .height(4.dp)
                .clip(CircleShape)
                .background(AppleTheme.colors.labelTertiary.copy(alpha = 0.5f))
        )
    }
}

@Composable
fun AppleLargeHeader(
    title: String,
    subtitle: String? = null,
    statusDotColor: Color? = null,
    onSubtitleClick: (() -> Unit)? = null,
    trailing: @Composable RowScope.() -> Unit = {},
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    Row(
        modifier = modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = title,
                style = AppleLargeTitle,
                color = colors.labelPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            if (!subtitle.isNullOrBlank()) {
                Spacer(modifier = Modifier.height(2.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    if (statusDotColor != null) {
                        Box(
                            modifier = Modifier
                                .size(7.dp)
                                .clip(CircleShape)
                                .background(statusDotColor)
                        )
                    }
                    Text(
                        text = subtitle,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Medium,
                        color = colors.labelSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
        Spacer(modifier = Modifier.width(10.dp))
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            content = trailing
        )
    }
}
