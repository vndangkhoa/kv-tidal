package com.kvtidal.app.ui.components

import android.content.Context
import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kvtidal.app.KVTidalApp
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Locale

internal fun formatDuration(durationSeconds: Int): String {
    if (durationSeconds <= 0) return ""
    val hours = durationSeconds / 3600
    val minutes = (durationSeconds % 3600) / 60
    val seconds = durationSeconds % 60
    return if (hours > 0) {
        String.format(Locale.getDefault(), "%d:%02d:%02d", hours, minutes, seconds)
    } else {
        String.format(Locale.getDefault(), "%d:%02d", minutes, seconds)
    }
}

private fun shareTrack(context: Context, track: Track) {
    val sendIntent = Intent(Intent.ACTION_SEND).apply {
        putExtra(
            Intent.EXTRA_TEXT,
            "Listen to '${track.title}' by ${track.artist} (${track.qualityBadge}) on KV Tidal"
        )
        type = "text/plain"
    }
    context.startActivity(Intent.createChooser(sendIntent, "Share Track"))
}

@Composable
fun TrackListItem(
    track: Track,
    onTrackClick: () -> Unit,
    rankNumber: Int? = null,
    isLiked: Boolean = false,
    onLikeClick: (() -> Unit)? = null,
    modifier: Modifier = Modifier,
    queue: List<Track> = emptyList(),
    onPlayNext: (() -> Unit)? = null,
    showDivider: Boolean = false,
    contentPadding: PaddingValues = PaddingValues(horizontal = 16.dp, vertical = 8.dp)
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val colors = AppleTheme.colors
    val currentTrack by PlayerManager.currentTrack.collectAsState()
    val isPlayerPlaying by PlayerManager.isPlaying.collectAsState()
    val downloadedIds by PlayerManager.downloadedTrackIds.collectAsState()
    val downloadProgress by PlayerManager.downloadProgress.collectAsState()
    val likedIds by PlayerManager.likedTrackIds.collectAsState()

    val isCurrentTrack = currentTrack?.id == track.id
    val isCurrentPlaying = isCurrentTrack && isPlayerPlaying
    val isDownloaded = downloadedIds.contains(track.id)
    val trackDownloadProgress = downloadProgress[track.id]

    var likedOverride by remember(track.id, isLiked) { mutableStateOf<Boolean?>(null) }
    val effectiveLiked = likedOverride ?: (isLiked || likedIds.contains(track.id))

    var showMenuSheet by remember { mutableStateOf(false) }

    val formattedDuration = formatDuration(track.duration)
    val subtitleText = buildString {
        if (track.artist.isNotBlank()) append(track.artist)
        if (formattedDuration.isNotEmpty()) {
            if (isNotEmpty()) append(" • ")
            append(formattedDuration)
        }
    }

    val toggleLikeAction: () -> Unit = {
        val nextLiked = !effectiveLiked
        if (onLikeClick != null) onLikeClick() else PlayerManager.toggleLike(track.id)
        likedOverride = nextLiked
        Toast.makeText(
            context,
            if (nextLiked) "Saved '${track.title}' to library" else "Removed '${track.title}' from library",
            Toast.LENGTH_SHORT
        ).show()
    }

    Column(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .defaultMinSize(minHeight = 68.dp)
                .clickable { onTrackClick() }
                .padding(contentPadding),
            verticalAlignment = Alignment.CenterVertically
        ) {
            if (rankNumber != null) {
                Text(
                    text = "$rankNumber",
                    style = AppleHeadline.copy(fontSize = 15.sp),
                    color = if (rankNumber <= 3) colors.accent else colors.labelSecondary,
                    textAlign = TextAlign.Center,
                    modifier = Modifier.width(26.dp)
                )
                Spacer(modifier = Modifier.width(8.dp))
            }

            Box(
                modifier = Modifier
                    .size(52.dp)
                    .clip(RoundedCornerShape(9.dp))
                    .background(colors.surfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                AsyncImage(
                    model = track.coverUrl,
                    contentDescription = track.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                if (isCurrentPlaying) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(TidalBlackAt50),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = YtmIcons.WaveformMusic18,
                            contentDescription = "Playing",
                            tint = colors.accent,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }
            }

            Column(
                modifier = Modifier
                    .weight(1f)
                    .padding(start = 14.dp, end = 6.dp)
            ) {
                Text(
                    text = track.title,
                    style = AppleHeadline,
                    color = if (isCurrentTrack) colors.accent else colors.labelPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Spacer(modifier = Modifier.height(3.dp))
                Row(verticalAlignment = Alignment.CenterVertically) {
                    if (trackDownloadProgress != null) {
                        CircularProgressIndicator(
                            color = colors.accent,
                            strokeWidth = 1.5.dp,
                            modifier = Modifier.size(12.dp)
                        )
                        Spacer(modifier = Modifier.width(6.dp))
                    } else if (isDownloaded) {
                        Icon(
                            imageVector = YtmIcons.Downloaded24,
                            contentDescription = "Downloaded",
                            tint = colors.signalGreen,
                            modifier = Modifier.size(14.dp)
                        )
                        Spacer(modifier = Modifier.width(5.dp))
                    }
                    QualityBadgePill(
                        text = track.qualityBadge,
                        isMax = track.isMaxQuality
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = subtitleText,
                        style = AppleSubhead,
                        color = colors.labelSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            IconButton(
                onClick = { showMenuSheet = true },
                modifier = Modifier.size(48.dp)
            ) {
                Icon(
                    imageVector = YtmIcons.OverflowVertical24,
                    contentDescription = "Track options",
                    tint = colors.labelSecondary,
                    modifier = Modifier.size(22.dp)
                )
            }
        }

        if (showDivider) {
            AppleHairlineDivider(
                startIndent = if (rankNumber != null) 104.dp else 82.dp
            )
        }
    }

    if (showMenuSheet) {
        TrackMenuBottomSheet(
            track = track,
            isLiked = effectiveLiked,
            isDownloaded = isDownloaded,
            downloadProgress = trackDownloadProgress,
            onDismiss = { showMenuSheet = false },
            onPlayNext = {
                if (onPlayNext != null) {
                    onPlayNext()
                } else {
                    PlayerManager.enqueueNext(context, track)
                }
                showMenuSheet = false
            },
            onStartRadio = {
                showMenuSheet = false
                scope.launch {
                    Toast.makeText(context, "Building Hi-Res radio for '${track.title}'...", Toast.LENGTH_SHORT).show()
                    val recs = KVTidalApp.instance.musicRepository
                        .getRecommendations(track.id, track.artist, track.title)
                        .getOrDefault(emptyList())
                    val radioQueue = (listOf(track) + recs).distinctBy { it.id }
                    PlayerManager.playTrack(track, radioQueue)
                }
            },
            onToggleLike = toggleLikeAction,
            onToggleDownload = {
                PlayerManager.toggleDownload(context, track)
                showMenuSheet = false
            },
            onQueueToNas = {
                PlayerManager.queueToNas(context, track, KVTidalApp.instance.musicRepository)
                showMenuSheet = false
            },
            onShare = {
                shareTrack(context, track)
                showMenuSheet = false
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun TrackMenuBottomSheet(
    track: Track,
    isLiked: Boolean,
    isDownloaded: Boolean,
    downloadProgress: Float?,
    onDismiss: () -> Unit,
    onPlayNext: () -> Unit,
    onStartRadio: () -> Unit,
    onToggleLike: () -> Unit,
    onToggleDownload: () -> Unit,
    onQueueToNas: () -> Unit,
    onShare: () -> Unit
) {
    val colors = AppleTheme.colors
    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true),
        containerColor = colors.surfaceGrouped,
        contentColor = colors.labelPrimary,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        dragHandle = { AppleSheetGrabber() }
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding()
                .padding(bottom = 14.dp)
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp, vertical = 12.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                AsyncImage(
                    model = track.coverUrl,
                    contentDescription = track.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier
                        .size(52.dp)
                        .clip(RoundedCornerShape(10.dp))
                        .background(colors.surfaceElevated)
                )

                Spacer(modifier = Modifier.width(12.dp))

                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = track.title,
                        style = AppleHeadline,
                        color = colors.labelPrimary,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = "${track.artist} • ${track.audioSpecLine}",
                        style = AppleFootnote,
                        color = colors.labelSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                IconButton(
                    onClick = onToggleLike,
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = if (isLiked) YtmIcons.ThumbUpFilled else YtmIcons.ThumbUpOutline,
                        contentDescription = if (isLiked) "Unlike" else "Like",
                        tint = if (isLiked) colors.accent else colors.labelPrimary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }

            AppleHairlineDivider(modifier = Modifier.padding(horizontal = 20.dp))
            Spacer(modifier = Modifier.height(6.dp))

            TrackMenuItem(
                icon = YtmIcons.QueueNext24,
                label = "Play Next",
                onClick = onPlayNext
            )
            TrackMenuItem(
                icon = YtmIcons.RadioLive24,
                label = "Start Hi-Res Radio",
                onClick = onStartRadio
            )
            TrackMenuItem(
                icon = if (isLiked) YtmIcons.CheckCircle24 else YtmIcons.PlaylistAdd24,
                label = if (isLiked) "Saved to Library" else "Save to Library",
                onClick = {
                    onToggleLike()
                    onDismiss()
                }
            )
            TrackMenuItem(
                icon = if (isDownloaded) YtmIcons.Downloaded24 else YtmIcons.Download24,
                label = when {
                    downloadProgress != null -> "Saving ${(downloadProgress * 100).toInt().coerceIn(1, 99)}% (Tap to Cancel)"
                    isDownloaded -> "Remove Offline Download"
                    else -> "Download Offline to Device"
                },
                onClick = onToggleDownload
            )
            TrackMenuItem(
                icon = YtmIcons.Album24,
                label = "Save Hi-Res FLAC to Synology NAS",
                onClick = onQueueToNas
            )
            TrackMenuItem(
                icon = YtmIcons.Share24,
                label = "Share Track",
                onClick = onShare
            )
        }
    }
}

@Composable
private fun TrackMenuItem(
    icon: ImageVector,
    label: String,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 52.dp)
            .clickable { onClick() }
            .padding(horizontal = 20.dp, vertical = 10.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        Icon(
            imageVector = icon,
            contentDescription = null,
            tint = colors.labelPrimary,
            modifier = Modifier.size(22.dp)
        )
        Spacer(modifier = Modifier.width(18.dp))
        Text(
            text = label,
            style = AppleBody.copy(fontWeight = FontWeight.Medium),
            color = colors.labelPrimary,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun TrackCardSquare(
    track: Track,
    onClick: () -> Unit,
    modifier: Modifier = Modifier.width(152.dp)
) {
    val colors = AppleTheme.colors
    val currentTrack by PlayerManager.currentTrack.collectAsState()
    val isPlayerPlaying by PlayerManager.isPlaying.collectAsState()
    val isCurrentPlaying = currentTrack?.id == track.id && isPlayerPlaying

    Column(
        modifier = modifier
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() }
    ) {
        Surface(
            modifier = Modifier
                .fillMaxWidth()
                .aspectRatio(1f),
            shape = RoundedCornerShape(12.dp),
            color = colors.surfaceGrouped,
            border = BorderStroke(0.5.dp, colors.separator)
        ) {
            Box(contentAlignment = Alignment.Center) {
                AsyncImage(
                    model = track.coverUrl,
                    contentDescription = track.title,
                    contentScale = ContentScale.Crop,
                    modifier = Modifier.fillMaxSize()
                )
                QualityBadgePill(
                    text = track.qualityBadge,
                    isMax = track.isMaxQuality,
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(8.dp)
                )
                if (isCurrentPlaying) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(TidalBlackAt50),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = YtmIcons.WaveformMusic18,
                            contentDescription = "Playing",
                            tint = colors.accent,
                            modifier = Modifier.size(24.dp)
                        )
                    }
                }
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        Text(
            text = track.title,
            style = AppleHeadline.copy(fontSize = 15.sp),
            color = colors.labelPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )

        Spacer(modifier = Modifier.height(2.dp))

        Text(
            text = track.artist,
            style = AppleFootnote,
            color = colors.labelSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}
