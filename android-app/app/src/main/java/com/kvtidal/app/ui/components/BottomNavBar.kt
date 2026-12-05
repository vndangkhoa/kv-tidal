package com.kvtidal.app.ui.components

import androidx.compose.animation.animateColorAsState
import androidx.compose.animation.core.animateDpAsState
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.interaction.MutableInteractionSource
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.ripple.rememberRipple
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kvtidal.app.ui.theme.AppleCaption2
import com.kvtidal.app.ui.theme.AppleTheme

sealed class NavScreen(
    val route: String,
    val title: String,
    val icon: ImageVector,
    val unselectedIcon: ImageVector = icon
) {
    object Home : NavScreen(
        route = "home",
        title = "Home",
        icon = YtmIcons.HomeFilled,
        unselectedIcon = YtmIcons.HomeOutline
    )

    object Search : NavScreen(
        route = "search",
        title = "Explore",
        icon = YtmIcons.ExploreFilled,
        unselectedIcon = YtmIcons.ExploreOutline
    )

    object Library : NavScreen(
        route = "library",
        title = "Library",
        icon = YtmIcons.LibraryFilled,
        unselectedIcon = YtmIcons.LibraryOutline
    )

    object Settings : NavScreen(
        route = "settings",
        title = "Settings",
        icon = YtmIcons.SettingsGear24,
        unselectedIcon = YtmIcons.SettingsGear24
    )
}

/**
 * Floating Liquid Glass Tab Bar Capsule for Compact Mobile (`tab-bars.md › Phone`).
 */
@Composable
fun BottomNavBar(
    currentRoute: String,
    onNavigate: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    val items = listOf(
        NavScreen.Home,
        NavScreen.Search,
        NavScreen.Library,
        NavScreen.Settings
    )

    Box(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 8.dp),
        contentAlignment = Alignment.Center
    ) {
        LiquidGlassSurface(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = 460.dp)
                .height(62.dp),
            shape = RoundedCornerShape(31.dp),
            elevation = 16.dp
        ) {
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 6.dp, vertical = 5.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                items.forEach { screen ->
                    val isSelected = currentRoute == screen.route
                    val tint by animateColorAsState(
                        targetValue = if (isSelected) colors.accent else colors.labelSecondary,
                        animationSpec = tween(160),
                        label = "tabTint"
                    )
                    val pillBg by animateColorAsState(
                        targetValue = if (isSelected) colors.accentSoft else Color.Transparent,
                        animationSpec = tween(160),
                        label = "tabBg"
                    )
                    val tabIcon = if (isSelected) screen.icon else screen.unselectedIcon
                    val interactionSource = remember { MutableInteractionSource() }

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxHeight()
                            .defaultMinSize(minWidth = 48.dp)
                            .clip(RoundedCornerShape(26.dp))
                            .background(pillBg)
                            .selectable(
                                selected = isSelected,
                                interactionSource = interactionSource,
                                indication = rememberRipple(bounded = true, color = colors.accent.copy(alpha = 0.22f)),
                                role = Role.Tab,
                                onClick = { onNavigate(screen.route) }
                            )
                            .padding(horizontal = 4.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.Center
                    ) {
                        Icon(
                            imageVector = tabIcon,
                            contentDescription = screen.title,
                            tint = tint,
                            modifier = Modifier.size(22.dp)
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = screen.title,
                            style = AppleCaption2.copy(
                                color = tint,
                                fontWeight = if (isSelected) FontWeight.Bold else FontWeight.SemiBold
                            ),
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            textAlign = TextAlign.Center
                        )
                    }
                }
            }
        }
    }
}

/**
 * Leading vertical Liquid Glass NavigationRail for Medium Foldables (`600..839dp`).
 */
@Composable
fun TidalNavigationRail(
    currentRoute: String,
    onNavigate: (String) -> Unit,
    onOpenOutput: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    val items = listOf(
        NavScreen.Home,
        NavScreen.Search,
        NavScreen.Library,
        NavScreen.Settings
    )

    Row(modifier = modifier.fillMaxHeight()) {
        Column(
            modifier = Modifier
                .width(82.dp)
                .fillMaxHeight()
                .background(colors.glassFillSubtle)
                .windowInsetsPadding(WindowInsets.systemBars.only(WindowInsetsSides.Start + WindowInsetsSides.Top + WindowInsetsSides.Bottom))
                .padding(vertical = 14.dp, horizontal = 8.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            KvTidalBrandMark(modifier = Modifier.size(34.dp))
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = "TIDAL",
                fontSize = 11.sp,
                fontWeight = FontWeight.Bold,
                letterSpacing = 1.1.sp,
                color = colors.accent
            )
            Spacer(modifier = Modifier.height(20.dp))

            items.forEach { screen ->
                val isSelected = currentRoute == screen.route
                val tint = if (isSelected) colors.accent else colors.labelSecondary
                val tabIcon = if (isSelected) screen.icon else screen.unselectedIcon

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 52.dp)
                        .padding(vertical = 3.dp)
                        .clip(RoundedCornerShape(14.dp))
                        .background(if (isSelected) colors.accentSoft else Color.Transparent)
                        .clickable(
                            interactionSource = remember { MutableInteractionSource() },
                            indication = rememberRipple(color = colors.accent.copy(alpha = 0.2f)),
                            role = Role.Tab,
                            onClick = { onNavigate(screen.route) }
                        )
                        .padding(vertical = 8.dp, horizontal = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(
                        imageVector = tabIcon,
                        contentDescription = screen.title,
                        tint = tint,
                        modifier = Modifier.size(22.dp)
                    )
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = screen.title,
                        fontSize = 11.sp,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        color = tint,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        textAlign = TextAlign.Center
                    )
                }
            }

            if (onOpenOutput != null) {
                Spacer(modifier = Modifier.height(14.dp))
                AppleHairlineDivider()
                Spacer(modifier = Modifier.height(10.dp))
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .defaultMinSize(minHeight = 48.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onOpenOutput() }
                        .padding(vertical = 8.dp, horizontal = 4.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Icon(
                        imageVector = YtmIcons.Headset24,
                        contentDescription = "Audio Output",
                        tint = colors.labelSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.height(3.dp))
                    Text(
                        text = "DAC",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.labelSecondary
                    )
                }
            }
        }

        Box(
            modifier = Modifier
                .width(0.5.dp)
                .fillMaxHeight()
                .background(colors.separator)
        )
    }
}

/**
 * Apple Music style convertible Sidebar for Expanded Tablets & Desktop (`sidebars.md`).
 * Supports collapsing to an 80.dp compact rail without placing critical actions at the bottom edge.
 */
@Composable
fun AppleNavigationSidebar(
    currentRoute: String,
    collapsed: Boolean,
    outputBadge: String,
    isServerOnline: Boolean,
    onToggleCollapse: () -> Unit,
    onNavigate: (String) -> Unit,
    onOpenOutput: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    val targetWidth by animateDpAsState(
        targetValue = if (collapsed) 80.dp else 244.dp,
        animationSpec = tween(200),
        label = "sidebarWidth"
    )

    Row(modifier = modifier.fillMaxHeight()) {
        Column(
            modifier = Modifier
                .width(targetWidth)
                .fillMaxHeight()
                .background(colors.glassFillSubtle)
                .windowInsetsPadding(WindowInsets.systemBars.only(WindowInsetsSides.Start + WindowInsetsSides.Top + WindowInsetsSides.Bottom))
                .padding(horizontal = if (collapsed) 8.dp else 14.dp, vertical = 14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = if (collapsed) Arrangement.Center else Arrangement.SpaceBetween
            ) {
                if (!collapsed) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        KvTidalBrandMark(modifier = Modifier.size(30.dp))
                        Column {
                            Text(
                                text = "KV Tidal",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.Bold,
                                color = colors.labelPrimary,
                                maxLines = 1
                            )
                            Text(
                                text = if (isServerOnline) "NAS Studio" else "Offline",
                                fontSize = 11.sp,
                                color = if (isServerOnline) colors.signalGreen else colors.labelSecondary,
                                maxLines = 1
                            )
                        }
                    }
                }
                IconButton(
                    onClick = onToggleCollapse,
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.Sidebar24,
                        contentDescription = if (collapsed) "Expand sidebar" else "Hide sidebar labels",
                        tint = colors.labelSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }

            Spacer(modifier = Modifier.height(14.dp))

            if (!collapsed) {
                SidebarSectionLabel("DISCOVER")
            }
            SidebarNavRow(
                screen = NavScreen.Home,
                selected = currentRoute == NavScreen.Home.route,
                collapsed = collapsed,
                onClick = { onNavigate(NavScreen.Home.route) }
            )
            SidebarNavRow(
                screen = NavScreen.Search,
                selected = currentRoute == NavScreen.Search.route,
                collapsed = collapsed,
                onClick = { onNavigate(NavScreen.Search.route) }
            )

            Spacer(modifier = Modifier.height(14.dp))
            if (!collapsed) {
                SidebarSectionLabel("COLLECTION")
            } else {
                AppleHairlineDivider(modifier = Modifier.padding(vertical = 6.dp))
            }
            SidebarNavRow(
                screen = NavScreen.Library,
                selected = currentRoute == NavScreen.Library.route,
                collapsed = collapsed,
                onClick = { onNavigate(NavScreen.Library.route) }
            )
            SidebarNavRow(
                screen = NavScreen.Settings,
                selected = currentRoute == NavScreen.Settings.route,
                collapsed = collapsed,
                onClick = { onNavigate(NavScreen.Settings.route) }
            )

            Spacer(modifier = Modifier.height(14.dp))
            if (!collapsed) {
                SidebarSectionLabel("AUDIO ENGINE")
            } else {
                AppleHairlineDivider(modifier = Modifier.padding(vertical = 6.dp))
            }

            Surface(
                shape = RoundedCornerShape(12.dp),
                color = colors.surfaceElevated.copy(alpha = 0.65f),
                border = BorderStroke(0.5.dp, colors.separator),
                modifier = Modifier
                    .fillMaxWidth()
                    .defaultMinSize(minHeight = 46.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .clickable { onOpenOutput() }
            ) {
                if (collapsed) {
                    Column(
                        modifier = Modifier.padding(vertical = 8.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Icon(
                            imageVector = YtmIcons.Headset24,
                            contentDescription = "Audio Output",
                            tint = colors.accent,
                            modifier = Modifier.size(20.dp)
                        )
                        Spacer(modifier = Modifier.height(2.dp))
                        Text(
                            text = outputBadge.take(7),
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.labelPrimary,
                            maxLines = 1
                        )
                    }
                } else {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            Icon(
                                imageVector = YtmIcons.Headset24,
                                contentDescription = "Audio Output",
                                tint = colors.accent,
                                modifier = Modifier.size(19.dp)
                            )
                            Text(
                                text = "Output Stage",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.labelPrimary,
                                maxLines = 1
                            )
                        }
                        QualityBadgePill(text = outputBadge, isMax = false)
                    }
                }
            }
        }

        Box(
            modifier = Modifier
                .width(0.5.dp)
                .fillMaxHeight()
                .background(colors.separator)
        )
    }
}

@Composable
private fun SidebarSectionLabel(text: String) {
    Text(
        text = text,
        fontSize = 11.sp,
        fontWeight = FontWeight.SemiBold,
        letterSpacing = 0.8.sp,
        color = AppleTheme.colors.labelTertiary,
        modifier = Modifier.padding(start = 10.dp, bottom = 6.dp)
    )
}

@Composable
private fun SidebarNavRow(
    screen: NavScreen,
    selected: Boolean,
    collapsed: Boolean,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    val tint = if (selected) colors.accent else colors.labelSecondary
    val icon = if (selected) screen.icon else screen.unselectedIcon

    Surface(
        shape = RoundedCornerShape(12.dp),
        color = if (selected) colors.accentSoft else Color.Transparent,
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 46.dp)
            .padding(vertical = 2.dp)
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() }
    ) {
        if (collapsed) {
            Column(
                modifier = Modifier.padding(vertical = 8.dp, horizontal = 4.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = screen.title,
                    tint = tint,
                    modifier = Modifier.size(21.dp)
                )
                Spacer(modifier = Modifier.height(3.dp))
                Text(
                    text = screen.title,
                    fontSize = 11.sp,
                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                    color = tint,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        } else {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = screen.title,
                    tint = tint,
                    modifier = Modifier.size(21.dp)
                )
                Text(
                    text = screen.title,
                    fontSize = 15.sp,
                    fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                    color = if (selected) colors.labelPrimary else colors.labelSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}
