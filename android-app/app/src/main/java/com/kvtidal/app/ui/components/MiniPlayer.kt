package com.kvtidal.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.snap
import androidx.compose.animation.core.tween
import androidx.compose.animation.slideInVertically
import androidx.compose.animation.slideOutVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectHorizontalDragGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.clipToBounds
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.player.AudioOutputManager
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.theme.*
import kotlin.math.roundToInt

/**
 * Floating Liquid Glass MiniPlayer capsule for Phone, Foldable, and Tablet (`tab-bars.md` + `liquid-glass.md`).
 */
@Composable
fun MiniPlayer(
    track: Track?,
    isPlaying: Boolean,
    progressFraction: Float,
    onTogglePlay: () -> Unit,
    onSkipNext: () -> Unit,
    onClickExpand: () -> Unit,
    modifier: Modifier = Modifier
) {
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors
    val likedIds by PlayerManager.likedTrackIds.collectAsState()
    val isBuffering by PlayerManager.isBuffering.collectAsState()
    val selectedTerminal by AudioOutputManager.selectedTerminal.collectAsState()
    val bitPerfectEnabled by AudioOutputManager.bitPerfectEnabled.collectAsState()
    val isBtSafe by AudioOutputManager.isBluetoothSafePcmActive.collectAsState()

    AnimatedVisibility(
        visible = track != null,
        enter = slideInVertically(initialOffsetY = { it }),
        exit = slideOutVertically(targetOffsetY = { it }),
        modifier = modifier
    ) {
        if (track == null) return@AnimatedVisibility

        val isWide = windowState.isWide
        val isLiked = likedIds.contains(track.id)
        var isDragging by remember(track.id) { mutableStateOf(false) }
        var dragOffsetPx by remember(track.id) { mutableFloatStateOf(0f) }
        val animatedOffsetPx by animateFloatAsState(
            targetValue = dragOffsetPx,
            animationSpec = if (isDragging) snap() else tween(durationMillis = 180),
            label = "miniPlayerSwipeOffset"
        )
        val swipeThresholdPx = with(LocalDensity.current) { 72.dp.toPx() }

        Box(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = if (isWide) 24.dp else 14.dp),
            contentAlignment = Alignment.Center
        ) {
            LiquidGlassSurface(
                modifier = Modifier
                    .fillMaxWidth()
                    .widthIn(max = 680.dp)
                    .height(64.dp)
                    .clip(RoundedCornerShape(22.dp))
                    .clickable { onClickExpand() },
                shape = RoundedCornerShape(22.dp),
                elevation = 14.dp
            ) {
                Box(modifier = Modifier.fillMaxSize()) {
                    Row(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(start = 10.dp, end = 6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Box(
                            modifier = Modifier
                                .weight(1f)
                                .fillMaxHeight()
                                .clipToBounds()
                                .pointerInput(track.id) {
                                    var totalDrag = 0f
                                    detectHorizontalDragGestures(
                                        onDragStart = {
                                            isDragging = true
                                            totalDrag = 0f
                                        },
                                        onHorizontalDrag = { change, dragAmount ->
                                            change.consume()
                                            totalDrag += dragAmount
                                            dragOffsetPx = (dragOffsetPx + dragAmount)
                                                .coerceIn(-swipeThresholdPx * 1.4f, swipeThresholdPx * 1.4f)
                                        },
                                        onDragEnd = {
                                            when {
                                                totalDrag <= -swipeThresholdPx -> onSkipNext()
                                                totalDrag >= swipeThresholdPx -> PlayerManager.playPrevious()
                                            }
                                            isDragging = false
                                            dragOffsetPx = 0f
                                        },
                                        onDragCancel = {
                                            isDragging = false
                                            dragOffsetPx = 0f
                                        }
                                    )
                                },
                            contentAlignment = Alignment.CenterStart
                        ) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .offset { IntOffset(animatedOffsetPx.roundToInt(), 0) },
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                AsyncImage(
                                    model = track.coverUrl,
                                    contentDescription = track.title,
                                    contentScale = ContentScale.Crop,
                                    modifier = Modifier
                                        .size(44.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(colors.surfaceElevated)
                                )

                                Spacer(modifier = Modifier.width(11.dp))

                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .padding(end = 6.dp)
                                ) {
                                    Text(
                                        text = track.title,
                                        style = AppleHeadline.copy(fontSize = 15.sp),
                                        color = colors.labelPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Spacer(modifier = Modifier.height(1.dp))
                                    Row(verticalAlignment = Alignment.CenterVertically) {
                                        QualityBadgePill(
                                            text = track.qualityBadge,
                                            isMax = track.isMaxQuality
                                        )
                                        Spacer(modifier = Modifier.width(6.dp))
                                        Text(
                                            text = track.artist,
                                            style = AppleFootnote,
                                            color = colors.labelSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }

                        if (isWide) {
                            QualityBadgePill(
                                text = if (isBtSafe) "BT SAFE" else selectedTerminal.shortBadge,
                                isMax = !isBtSafe && selectedTerminal.isBitPerfectCapable && bitPerfectEnabled,
                                modifier = Modifier.padding(end = 6.dp)
                            )
                            IconButton(
                                onClick = { PlayerManager.toggleLike(track.id) },
                                modifier = Modifier.size(44.dp)
                            ) {
                                Icon(
                                    imageVector = if (isLiked) YtmIcons.ThumbUpFilled else YtmIcons.ThumbUpOutline,
                                    contentDescription = "Like",
                                    tint = if (isLiked) colors.accent else colors.labelPrimary,
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                            IconButton(
                                onClick = { PlayerManager.playPrevious() },
                                modifier = Modifier.size(44.dp)
                            ) {
                                Icon(
                                    imageVector = YtmIcons.SkipPrevious24,
                                    contentDescription = "Previous track",
                                    tint = colors.labelPrimary,
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                        }

                        IconButton(
                            onClick = onTogglePlay,
                            modifier = Modifier
                                .size(44.dp)
                                .clip(CircleShape)
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                if (isBuffering) {
                                    CircularProgressIndicator(
                                        color = colors.accent,
                                        strokeWidth = 2.dp,
                                        modifier = Modifier.size(28.dp)
                                    )
                                }
                                Icon(
                                    imageVector = if (isPlaying) YtmIcons.Pause24 else YtmIcons.Play24,
                                    contentDescription = if (isPlaying) "Pause" else "Play",
                                    tint = colors.labelPrimary,
                                    modifier = Modifier.size(24.dp)
                                )
                            }
                        }

                        IconButton(
                            onClick = onSkipNext,
                            modifier = Modifier.size(44.dp)
                        ) {
                            Icon(
                                imageVector = YtmIcons.SkipNext24,
                                contentDescription = "Next track",
                                tint = colors.labelPrimary,
                                modifier = Modifier.size(22.dp)
                            )
                        }
                    }

                    // Inset hairline progress trace at bottom of glass capsule
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .padding(horizontal = 20.dp)
                            .height(2.dp)
                            .clip(CircleShape)
                            .background(colors.separator)
                    ) {
                        Box(
                            modifier = Modifier
                                .fillMaxHeight()
                                .fillMaxWidth(fraction = progressFraction.coerceIn(0f, 1f))
                                .background(colors.accent)
                        )
                    }
                }
            }
        }
    }
}

/**
 * Apple Music macOS-inspired top unified transport bar for Desktop windows (>= 1100dp).
 * Avoids bottom-edge persistent chrome (`layout.md › Desktop`).
 */
@Composable
fun DesktopTopTransportBar(
    track: Track?,
    isPlaying: Boolean,
    progressFraction: Float,
    outputBadge: String,
    isBtSafe: Boolean,
    onTogglePlay: () -> Unit,
    onPrevious: () -> Unit,
    onSkipNext: () -> Unit,
    onClickExpand: () -> Unit,
    onOpenOutput: () -> Unit,
    onOpenSearch: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    val isBuffering by PlayerManager.isBuffering.collectAsState()
    val isShuffle by PlayerManager.isShuffle.collectAsState()
    val isRepeat by PlayerManager.isRepeat.collectAsState()

    Column(
        modifier = modifier
            .fillMaxWidth()
            .background(colors.glassFill)
            .statusBarsPadding()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .height(62.dp)
                .padding(horizontal = 20.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            // Leading monochrome transport cluster
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(2.dp)
            ) {
                IconButton(
                    onClick = { PlayerManager.toggleShuffle() },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.Shuffle24,
                        contentDescription = "Shuffle",
                        tint = if (isShuffle) colors.accent else colors.labelSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                }
                IconButton(
                    onClick = onPrevious,
                    enabled = track != null,
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.SkipPrevious24,
                        contentDescription = "Previous",
                        tint = if (track != null) colors.labelPrimary else colors.labelTertiary,
                        modifier = Modifier.size(22.dp)
                    )
                }
                IconButton(
                    onClick = onTogglePlay,
                    enabled = track != null,
                    modifier = Modifier.size(44.dp)
                ) {
                    if (isBuffering) {
                        CircularProgressIndicator(
                            color = colors.accent,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(22.dp)
                        )
                    } else {
                        Icon(
                            imageVector = if (isPlaying) YtmIcons.Pause24 else YtmIcons.Play24,
                            contentDescription = if (isPlaying) "Pause" else "Play",
                            tint = if (track != null) colors.labelPrimary else colors.labelTertiary,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                }
                IconButton(
                    onClick = onSkipNext,
                    enabled = track != null,
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.SkipNext24,
                        contentDescription = "Next",
                        tint = if (track != null) colors.labelPrimary else colors.labelTertiary,
                        modifier = Modifier.size(22.dp)
                    )
                }
                IconButton(
                    onClick = { PlayerManager.toggleRepeat() },
                    modifier = Modifier.size(40.dp)
                ) {
                    Icon(
                        imageVector = if (isRepeat) YtmIcons.RepeatOne24 else YtmIcons.Repeat24,
                        contentDescription = "Repeat",
                        tint = if (isRepeat) colors.accent else colors.labelSecondary,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            // Center Apple Music LCD Now Playing Module
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = colors.surfaceElevated,
                border = BorderStroke(0.5.dp, colors.separator),
                modifier = Modifier
                    .weight(1f, fill = false)
                    .widthIn(min = 300.dp, max = 520.dp)
                    .padding(horizontal = 16.dp)
                    .height(46.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .clickable(enabled = track != null) { onClickExpand() }
            ) {
                Box(modifier = Modifier.fillMaxSize()) {
                    if (track != null) {
                        Row(
                            modifier = Modifier
                                .fillMaxSize()
                                .padding(horizontal = 8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            AsyncImage(
                                model = track.coverUrl,
                                contentDescription = track.title,
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .size(34.dp)
                                    .clip(RoundedCornerShape(7.dp))
                                    .background(colors.surfaceFill)
                            )
                            Spacer(modifier = Modifier.width(10.dp))
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = track.title,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.SemiBold,
                                    color = colors.labelPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = track.artist,
                                    fontSize = 11.sp,
                                    color = colors.labelSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Spacer(modifier = Modifier.width(8.dp))
                            QualityBadgePill(
                                text = track.qualityBadge,
                                isMax = track.isMaxQuality
                            )
                        }
                        Box(
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .fillMaxWidth()
                                .height(2.dp)
                                .background(colors.separator)
                        ) {
                            Box(
                                modifier = Modifier
                                    .fillMaxHeight()
                                    .fillMaxWidth(progressFraction.coerceIn(0f, 1f))
                                    .background(colors.accent)
                            )
                        }
                    } else {
                        Row(
                            modifier = Modifier.fillMaxSize(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.Center
                        ) {
                            KvTidalBrandMark(modifier = Modifier.size(20.dp))
                            Spacer(modifier = Modifier.width(8.dp))
                            Text(
                                text = "KV Tidal Studio • Select a track to play Hi-Res FLAC",
                                fontSize = 13.sp,
                                fontWeight = FontWeight.Medium,
                                color = colors.labelSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }
            }

            // Trailing Output Device & Quick Search
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Surface(
                    shape = CircleShape,
                    color = colors.surfaceElevated,
                    border = BorderStroke(0.5.dp, colors.separator),
                    modifier = Modifier
                        .defaultMinSize(minHeight = 38.dp)
                        .clip(CircleShape)
                        .clickable { onOpenOutput() }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.Headset24,
                            contentDescription = "Output Stage",
                            tint = if (isBtSafe) colors.hiResGold else colors.accent,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = if (isBtSafe) "BT SAFE" else outputBadge,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.labelPrimary,
                            maxLines = 1
                        )
                    }
                }
                IconButton(
                    onClick = onOpenSearch,
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.SearchOutline,
                        contentDescription = "Explore & Search",
                        tint = colors.labelPrimary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
        }
        AppleHairlineDivider()
    }
}
