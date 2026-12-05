package com.kvtidal.app.ui.screens.detail

import android.content.Intent
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.blur
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kvtidal.app.data.api.RetrofitClient
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.components.AppleGroupedCard
import com.kvtidal.app.ui.components.LiquidGlassSurface
import com.kvtidal.app.ui.components.QualityBadgePill
import com.kvtidal.app.ui.components.TrackListItem
import com.kvtidal.app.ui.components.YtmIcons
import com.kvtidal.app.ui.theme.*

@Composable
fun DetailScreen(
    musicRepo: MusicRepository,
    id: String,
    title: String,
    coverUrl: String,
    subtitle: String,
    type: String,
    initialTracks: List<Track> = emptyList(),
    onBack: () -> Unit,
    onTrackPlay: (Track, List<Track>) -> Unit,
    bottomPadding: Dp = 0.dp
) {
    val context = LocalContext.current
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors
    val likedIds by PlayerManager.likedTrackIds.collectAsState()

    var tracks by remember(id, title, initialTracks) { mutableStateOf(initialTracks) }
    var isLoading by remember(id, title) { mutableStateOf(initialTracks.isEmpty()) }
    var resolvedCover by remember(id, coverUrl) { mutableStateOf(RetrofitClient.resolveCoverUrl(coverUrl)) }

    LaunchedEffect(id, title, type) {
        if (initialTracks.isNotEmpty() && type == "playlist") {
            isLoading = false
            return@LaunchedEffect
        }
        isLoading = true
        when (type) {
            "artist" -> {
                musicRepo.getArtistTopTracks(id = id, artist = title, limit = 30)
                    .onSuccess { fetched ->
                        val finalTracks = if (fetched.isNotEmpty()) {
                            fetched
                        } else {
                            musicRepo.search(title).getOrDefault(emptyList())
                        }
                        tracks = finalTracks
                        if (resolvedCover.isBlank()) {
                            resolvedCover = finalTracks.firstOrNull()?.coverUrl.orEmpty()
                        }
                    }
                    .onFailure {
                        val fallback = musicRepo.search(title).getOrDefault(emptyList())
                        tracks = fallback
                    }
            }
            "album", "nas_album" -> {
                musicRepo.getAlbumDetails(
                    albumId = id,
                    fallbackTitle = title,
                    fallbackArtist = subtitle,
                    fallbackCover = resolvedCover
                ).onSuccess { fetched ->
                    tracks = fetched
                    if (resolvedCover.isBlank()) {
                        resolvedCover = fetched.firstOrNull()?.coverUrl.orEmpty()
                    }
                }
            }
            else -> {
                if (tracks.isEmpty() && title.isNotBlank()) {
                    musicRepo.search(title).onSuccess { tracks = it }
                }
            }
        }
        isLoading = false
    }

    val totalSeconds = remember(tracks) { tracks.sumOf { it.duration.coerceAtLeast(0) } }
    val hiresCount = remember(tracks) { tracks.count { it.hires || it.isMaxQuality } }
    val horizontalGutter = windowState.horizontalGutterDp.dp

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvasPrimary)
    ) {
        if (resolvedCover.isNotBlank()) {
            AsyncImage(
                model = resolvedCover,
                contentDescription = null,
                contentScale = ContentScale.Crop,
                modifier = Modifier
                    .fillMaxWidth()
                    .height(340.dp)
                    .blur(54.dp)
            )
        }
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(360.dp)
                .background(
                    Brush.verticalGradient(
                        listOf(
                            colors.canvasPrimary.copy(alpha = 0.25f),
                            colors.canvasPrimary.copy(alpha = 0.72f),
                            colors.canvasPrimary
                        )
                    )
                )
        )

        Column(
            modifier = Modifier
                .fillMaxSize()
                .then(if (windowState.useDesktopTopTransport) Modifier else Modifier.statusBarsPadding())
        ) {
            // Floating Circular Translucent Navigation & Actions
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = horizontalGutter, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                LiquidGlassSurface(
                    shape = CircleShape,
                    subtle = true,
                    elevation = 6.dp,
                    modifier = Modifier
                        .size(44.dp)
                        .clip(CircleShape)
                        .clickable { onBack() }
                ) {
                    Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                        Icon(
                            imageVector = YtmIcons.ArrowLeft24,
                            contentDescription = "Back",
                            tint = colors.labelPrimary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    LiquidGlassSurface(
                        shape = CircleShape,
                        subtle = true,
                        elevation = 6.dp,
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .clickable {
                                if (tracks.isNotEmpty()) {
                                    PlayerManager.downloadTracks(context, tracks)
                                } else {
                                    Toast.makeText(context, "No tracks loaded yet", Toast.LENGTH_SHORT).show()
                                }
                            }
                    ) {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                            Icon(
                                imageVector = YtmIcons.Download24,
                                contentDescription = "Download all offline",
                                tint = colors.labelPrimary,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }

                    LiquidGlassSurface(
                        shape = CircleShape,
                        subtle = true,
                        elevation = 6.dp,
                        modifier = Modifier
                            .size(44.dp)
                            .clip(CircleShape)
                            .clickable {
                                val sendIntent = Intent(Intent.ACTION_SEND).apply {
                                    putExtra(
                                        Intent.EXTRA_TEXT,
                                        "Listen to '$title' (${tracks.size} Hi-Res tracks) on KV Tidal"
                                    )
                                    setType("text/plain")
                                }
                                context.startActivity(Intent.createChooser(sendIntent, "Share"))
                            }
                    ) {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                            Icon(
                                imageVector = YtmIcons.Share24,
                                contentDescription = "Share",
                                tint = colors.labelPrimary,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }

            if (windowState.isTwoPaneDetail) {
                // Wide Foldable / Book / Tablet / Desktop 2-Pane Split
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = horizontalGutter),
                    horizontalArrangement = Arrangement.spacedBy(24.dp)
                ) {
                    Column(
                        modifier = Modifier
                            .width(336.dp)
                            .fillMaxHeight()
                            .padding(bottom = bottomPadding + 20.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        EntityHeaderContent(
                            title = title,
                            subtitle = subtitle,
                            type = type,
                            coverUrl = resolvedCover,
                            trackCount = tracks.size,
                            hiresCount = hiresCount,
                            totalSeconds = totalSeconds,
                            isCompact = false,
                            onPlayAll = {
                                tracks.firstOrNull()?.let { onTrackPlay(it, tracks) }
                            },
                            onShufflePlay = {
                                if (tracks.isNotEmpty()) {
                                    val shuffled = tracks.shuffled()
                                    onTrackPlay(shuffled.first(), shuffled)
                                }
                            }
                        )
                    }

                    DetailTrackListPane(
                        tracks = tracks,
                        isLoading = isLoading,
                        likedIds = likedIds,
                        type = type,
                        bottomPadding = bottomPadding,
                        onTrackClick = { t -> onTrackPlay(t, tracks) },
                        modifier = Modifier
                            .weight(1f)
                            .wrapContentHeight()
                    )
                }
            } else {
                // Compact Phone Single-Column Scroll
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = bottomPadding + 28.dp)
                ) {
                    item {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = horizontalGutter, vertical = 6.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            EntityHeaderContent(
                                title = title,
                                subtitle = subtitle,
                                type = type,
                                coverUrl = resolvedCover,
                                trackCount = tracks.size,
                                hiresCount = hiresCount,
                                totalSeconds = totalSeconds,
                                isCompact = true,
                                onPlayAll = {
                                    tracks.firstOrNull()?.let { onTrackPlay(it, tracks) }
                                },
                                onShufflePlay = {
                                    if (tracks.isNotEmpty()) {
                                        val shuffled = tracks.shuffled()
                                        onTrackPlay(shuffled.first(), shuffled)
                                    }
                                }
                            )
                        }
                        Spacer(modifier = Modifier.height(14.dp))
                    }

                    if (isLoading && tracks.isEmpty()) {
                        item {
                            Box(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 48.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                CircularProgressIndicator(color = colors.accent)
                            }
                        }
                    } else if (tracks.isEmpty()) {
                        item {
                            Text(
                                text = "No tracks found for $title",
                                style = AppleBody,
                                color = colors.labelSecondary,
                                textAlign = TextAlign.Center,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 48.dp)
                            )
                        }
                    } else {
                        itemsIndexed(tracks, key = { idx, t -> "det_${idx}_${t.id}" }) { idx, track ->
                            val isFirst = idx == 0
                            val isLast = idx == tracks.lastIndex
                            val shape = RoundedCornerShape(
                                topStart = if (isFirst) 16.dp else 0.dp,
                                topEnd = if (isFirst) 16.dp else 0.dp,
                                bottomStart = if (isLast) 16.dp else 0.dp,
                                bottomEnd = if (isLast) 16.dp else 0.dp
                            )
                            Surface(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = horizontalGutter),
                                shape = shape,
                                color = colors.surfaceGrouped
                            ) {
                                TrackListItem(
                                    track = track,
                                    rankNumber = idx + 1,
                                    isLiked = likedIds.contains(track.id),
                                    onTrackClick = { onTrackPlay(track, tracks) },
                                    queue = tracks,
                                    showDivider = !isLast,
                                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 7.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun EntityHeaderContent(
    title: String,
    subtitle: String,
    type: String,
    coverUrl: String,
    trackCount: Int,
    hiresCount: Int,
    totalSeconds: Int,
    isCompact: Boolean,
    onPlayAll: () -> Unit,
    onShufflePlay: () -> Unit
) {
    val colors = AppleTheme.colors
    val artSize = if (isCompact) 204.dp else 224.dp
    val isArtist = type == "artist"
    val shape = if (isArtist) CircleShape else RoundedCornerShape(16.dp)

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        modifier = Modifier.fillMaxWidth()
    ) {
        Surface(
            modifier = Modifier.size(artSize),
            shape = shape,
            color = colors.surfaceGrouped,
            border = BorderStroke(0.5.dp, colors.separator),
            shadowElevation = 16.dp
        ) {
            Box(contentAlignment = Alignment.Center) {
                if (coverUrl.isNotBlank()) {
                    AsyncImage(
                        model = coverUrl,
                        contentDescription = title,
                        contentScale = ContentScale.Crop,
                        modifier = Modifier.fillMaxSize()
                    )
                } else {
                    Icon(
                        imageVector = if (isArtist) YtmIcons.PersonAudio24 else YtmIcons.Album24,
                        contentDescription = null,
                        tint = colors.accent,
                        modifier = Modifier.size(64.dp)
                    )
                }
            }
        }

        Spacer(modifier = Modifier.height(16.dp))

        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            QualityBadgePill(
                text = when (type) {
                    "artist" -> "ARTIST"
                    "nas_album" -> "NAS FLAC"
                    "playlist" -> "PLAYLIST"
                    else -> "HI-RES MAX"
                },
                isMax = type != "nas_album"
            )
            if (hiresCount > 0) {
                QualityBadgePill(text = "$hiresCount LOSSLESS", isMax = false)
            }
        }

        Spacer(modifier = Modifier.height(8.dp))

        Text(
            text = title,
            style = AppleTitle1.copy(fontSize = if (isCompact) 24.sp else 26.sp),
            color = colors.labelPrimary,
            textAlign = TextAlign.Center,
            maxLines = 2,
            overflow = TextOverflow.Ellipsis
        )

        if (subtitle.isNotBlank()) {
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = subtitle,
                style = AppleSubhead,
                color = colors.labelSecondary,
                textAlign = TextAlign.Center,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }

        if (trackCount > 0) {
            val mins = (totalSeconds / 60).coerceAtLeast(1)
            Text(
                text = if (totalSeconds > 0) "$trackCount Tracks • $mins min" else "$trackCount Tracks",
                style = AppleFootnote,
                color = colors.labelTertiary,
                modifier = Modifier.padding(top = 4.dp)
            )
        }

        Spacer(modifier = Modifier.height(16.dp))

        // Apple Music Primary Play CTA + Monochrome Secondary Shuffle
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Surface(
                shape = RoundedCornerShape(14.dp),
                color = colors.accent,
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .clickable { onPlayAll() }
            ) {
                Row(
                    modifier = Modifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(
                        imageVector = YtmIcons.Play24,
                        contentDescription = null,
                        tint = colors.onAccent,
                        modifier = Modifier.size(20.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "Play",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.Bold,
                        color = colors.onAccent
                    )
                }
            }

            Surface(
                shape = RoundedCornerShape(14.dp),
                color = colors.surfaceElevated,
                border = BorderStroke(0.5.dp, colors.separator),
                modifier = Modifier
                    .weight(1f)
                    .height(48.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .clickable { onShufflePlay() }
            ) {
                Row(
                    modifier = Modifier.fillMaxSize(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.Center
                ) {
                    Icon(
                        imageVector = YtmIcons.Shuffle24,
                        contentDescription = null,
                        tint = colors.labelPrimary,
                        modifier = Modifier.size(18.dp)
                    )
                    Spacer(modifier = Modifier.width(6.dp))
                    Text(
                        text = "Shuffle",
                        fontSize = 15.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.labelPrimary
                    )
                }
            }
        }
    }
}

@Composable
private fun DetailTrackListPane(
    tracks: List<Track>,
    isLoading: Boolean,
    likedIds: Set<String>,
    type: String,
    bottomPadding: Dp,
    onTrackClick: (Track) -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    AppleGroupedCard(
        modifier = modifier.padding(bottom = bottomPadding + 16.dp),
        shape = RoundedCornerShape(18.dp)
    ) {
        if (isLoading && tracks.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(180.dp),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(color = colors.accent)
            }
        } else if (tracks.isEmpty()) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(180.dp),
                contentAlignment = Alignment.Center
            ) {
                Text("No tracks found", style = AppleBody, color = colors.labelSecondary)
            }
        } else {
            LazyColumn(
                modifier = Modifier
                    .fillMaxWidth()
                    .wrapContentHeight(),
                contentPadding = PaddingValues(vertical = 8.dp)
            ) {
                itemsIndexed(tracks, key = { idx, t -> "det2_${idx}_${t.id}" }) { idx, track ->
                    TrackListItem(
                        track = track,
                        rankNumber = idx + 1,
                        isLiked = likedIds.contains(track.id),
                        onTrackClick = { onTrackClick(track) },
                        queue = tracks,
                        showDivider = idx < tracks.lastIndex
                    )
                }
            }
        }
    }
}
