package com.kvtidal.app.ui.screens.library

import android.content.Context
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kvtidal.app.data.api.RetrofitClient
import com.kvtidal.app.data.model.AlbumHit
import com.kvtidal.app.data.model.ArtistHit
import com.kvtidal.app.data.model.TidalLibrarySummaryResponse
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.data.repository.AuthRepository
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.adaptive.MaxContentWidthDp
import com.kvtidal.app.ui.components.AppleGroupedCard
import com.kvtidal.app.ui.components.AppleHairlineDivider
import com.kvtidal.app.ui.components.AppleLargeHeader
import com.kvtidal.app.ui.components.QualityBadgePill
import com.kvtidal.app.ui.components.TrackListItem
import com.kvtidal.app.ui.components.YtmIcons
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.util.Locale

data class LocalPlaylistRecord(
    val id: String,
    val name: String,
    val trackIds: List<String> = emptyList(),
    val createdAt: Long = System.currentTimeMillis()
)

private enum class LibraryFilter(val label: String) {
    ALL("All"),
    PLAYLISTS("Playlists"),
    NAS_VAULT("NAS Vault"),
    SONGS("Songs"),
    ALBUMS("Albums"),
    ARTISTS("Artists"),
    DOWNLOADS("Downloads")
}

@Composable
fun LibraryScreen(
    musicRepo: MusicRepository,
    authRepo: AuthRepository,
    onNavigateToSearch: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onTrackPlay: (Track, List<Track>) -> Unit,
    onArtistClick: (ArtistHit) -> Unit,
    onAlbumClick: (AlbumHit) -> Unit,
    onOpenPlaylist: (id: String, title: String, subtitle: String, coverUrl: String, tracks: List<Track>) -> Unit,
    bottomPadding: Dp = 0.dp
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors

    val librarySummary by authRepo.librarySummary.collectAsState()
    val isServerOnline by authRepo.isServerOnline.collectAsState()
    val likedIds by PlayerManager.likedTrackIds.collectAsState()
    val recentlyPlayed by PlayerManager.recentlyPlayedHistory.collectAsState()
    val downloadedTracks by PlayerManager.downloadedTracks.collectAsState()
    val totalDownloadBytes by PlayerManager.totalDownloadBytes.collectAsState()

    var selectedFilter by remember { mutableStateOf(LibraryFilter.ALL) }
    var nasTracks by remember { mutableStateOf(musicRepo.getCachedLibraryTrackList()) }
    var isScanningNas by remember { mutableStateOf(false) }

    var localPlaylists by remember { mutableStateOf(loadLocalPlaylists(context)) }
    var showCreatePlaylistDialog by remember { mutableStateOf(false) }
    var newPlaylistName by remember { mutableStateOf("") }

    LaunchedEffect(Unit) {
        authRepo.refreshServerStatus()
        musicRepo.getLibraryTracks(forceRefresh = nasTracks.isEmpty()).onSuccess {
            nasTracks = it
        }
    }

    val allKnownTracks = remember(recentlyPlayed, downloadedTracks, nasTracks) {
        (recentlyPlayed + downloadedTracks + nasTracks +
            musicRepo.getCachedCharts("VN") + musicRepo.getCachedCharts("GLOBAL"))
            .distinctBy { it.id }
    }

    val likedTracks = remember(likedIds, allKnownTracks) {
        allKnownTracks.filter { likedIds.contains(it.id) }
    }

    val nasAlbums = remember(librarySummary) {
        librarySummary?.albums.orEmpty().map { alb ->
            AlbumHit(
                id = "local-album-${alb.id}",
                title = alb.name,
                artist = alb.artist,
                coverUrl = RetrofitClient.resolveCoverUrl("/rest/getCoverArt.view?id=album-${alb.id}"),
                year = alb.year?.toString().orEmpty(),
                trackCount = alb.trackCount,
                isLocalLibrary = true
            )
        }
    }

    val nasArtists = remember(librarySummary) {
        librarySummary?.artists.orEmpty().map { art ->
            ArtistHit(
                id = art.id,
                name = art.name,
                coverUrl = RetrofitClient.resolveCoverUrl("/rest/getCoverArt.view?id=artist-${art.id}"),
                subscribers = "${art.albumCount} albums • ${art.trackCount} tracks",
                category = "nas_vault"
            )
        }
    }

    val horizontalGutter = windowState.horizontalGutterDp.dp

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvasPrimary)
            .then(if (windowState.useDesktopTopTransport) Modifier else Modifier.statusBarsPadding()),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Apple Large Title Header Row
        AppleLargeHeader(
            title = "Library",
            subtitle = "NAS Lossless Vault & Offline Hi-Res",
            trailing = {
                IconButton(
                    onClick = { showCreatePlaylistDialog = true },
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.Add24,
                        contentDescription = "New playlist",
                        tint = colors.labelPrimary,
                        modifier = Modifier.size(22.dp)
                    )
                }
                if (!windowState.useDesktopTopTransport) {
                    IconButton(
                        onClick = onNavigateToSearch,
                        modifier = Modifier.size(44.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.SearchOutline,
                            contentDescription = "Search library",
                            tint = colors.labelPrimary,
                            modifier = Modifier.size(21.dp)
                        )
                    }
                    IconButton(
                        onClick = onNavigateToSettings,
                        modifier = Modifier.size(44.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.SettingsGear24,
                            contentDescription = "Settings",
                            tint = colors.labelSecondary,
                            modifier = Modifier.size(21.dp)
                        )
                    }
                }
            },
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = MaxContentWidthDp.dp)
                .padding(horizontal = horizontalGutter, vertical = 12.dp)
        )

        // Category Filter Pills
        LazyRow(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = MaxContentWidthDp.dp),
            contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 6.dp),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(LibraryFilter.entries) { filter ->
                val active = selectedFilter == filter
                Surface(
                    shape = CircleShape,
                    color = if (active) colors.labelPrimary else colors.surfaceGrouped,
                    border = if (!active) BorderStroke(0.5.dp, colors.separator) else null,
                    modifier = Modifier
                        .height(36.dp)
                        .clip(CircleShape)
                        .clickable { selectedFilter = filter }
                ) {
                    Box(
                        contentAlignment = Alignment.Center,
                        modifier = Modifier.padding(horizontal = 15.dp)
                    ) {
                        Text(
                            text = filter.label,
                            fontSize = 13.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                            color = if (active) colors.canvasPrimary else colors.labelPrimary
                        )
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = MaxContentWidthDp.dp),
            contentPadding = PaddingValues(bottom = bottomPadding + 28.dp)
        ) {
            // Live Synology NAS Lossless Vault Card
            if (selectedFilter == LibraryFilter.ALL || selectedFilter == LibraryFilter.NAS_VAULT) {
                item {
                    NasLibraryStatusCard(
                        summary = librarySummary,
                        isOnline = isServerOnline,
                        isScanning = isScanningNas,
                        onRescanClick = {
                            if (isScanningNas) return@NasLibraryStatusCard
                            scope.launch {
                                isScanningNas = true
                                val res = musicRepo.triggerLibraryScan()
                                if (res.isSuccess) {
                                    authRepo.refreshServerStatus()
                                    musicRepo.getLibraryTracks(forceRefresh = true).onSuccess {
                                        nasTracks = it
                                    }
                                    Toast.makeText(
                                        context,
                                        "NAS Vault rescan complete",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                } else {
                                    Toast.makeText(
                                        context,
                                        "Rescan failed: ${res.exceptionOrNull()?.message ?: "offline"}",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                                isScanningNas = false
                            }
                        },
                        modifier = Modifier.padding(
                            horizontal = horizontalGutter,
                            vertical = 10.dp
                        )
                    )
                }
            }

            // Inset Grouped Playlists & Collections
            if (selectedFilter == LibraryFilter.ALL || selectedFilter == LibraryFilter.PLAYLISTS) {
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 16.dp,
                                bottom = 10.dp
                            ),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Playlists & Collections",
                            style = AppleTitle2,
                            color = colors.labelPrimary
                        )
                        Text(
                            text = "+ New Playlist",
                            style = AppleSubhead,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.accent,
                            modifier = Modifier
                                .clip(RoundedCornerShape(6.dp))
                                .clickable { showCreatePlaylistDialog = true }
                                .padding(horizontal = 6.dp, vertical = 4.dp)
                        )
                    }

                    AppleGroupedCard(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = horizontalGutter)
                    ) {
                        CollectionGroupedRow(
                            title = "Liked Music",
                            subtitle = "${likedTracks.size} lossless favorites",
                            badgeText = "AUTO",
                            isMaxBadge = true,
                            gradientColors = listOf(Color(0xFF00B8CC), Color(0xFF0E7490)),
                            icon = YtmIcons.ThumbUpFilled,
                            showDivider = true,
                            onClick = {
                                onOpenPlaylist(
                                    "liked-music",
                                    "Liked Music",
                                    "Your saved KV Tidal favorites (${likedTracks.size} tracks)",
                                    likedTracks.firstOrNull()?.coverUrl.orEmpty(),
                                    likedTracks
                                )
                            }
                        )

                        CollectionGroupedRow(
                            title = "Downloaded Audio",
                            subtitle = "${downloadedTracks.size} tracks • ${formatMb(totalDownloadBytes)} in Music/KV Tidal",
                            badgeText = "OFFLINE",
                            isMaxBadge = false,
                            gradientColors = listOf(Color(0xFF30D158), Color(0xFF0F766E)),
                            icon = YtmIcons.Downloaded24,
                            showDivider = localPlaylists.isNotEmpty(),
                            onClick = {
                                onOpenPlaylist(
                                    "offline-downloads",
                                    "Downloaded Hi-Res",
                                    "Saved offline in Music/KV Tidal (${downloadedTracks.size} tracks)",
                                    downloadedTracks.firstOrNull()?.coverUrl.orEmpty(),
                                    downloadedTracks
                                )
                            }
                        )

                        localPlaylists.forEachIndexed { idx, pl ->
                            val resolvedTracks = remember(pl.trackIds, allKnownTracks) {
                                pl.trackIds.mapNotNull { id -> allKnownTracks.find { it.id == id } }
                            }
                            CollectionGroupedRow(
                                title = pl.name,
                                subtitle = "${resolvedTracks.size} tracks • Custom Playlist",
                                badgeText = "LIST",
                                isMaxBadge = false,
                                gradientColors = listOf(Color(0xFF475569), Color(0xFF1E293B)),
                                icon = YtmIcons.PlaylistAdd24,
                                showDivider = idx < localPlaylists.lastIndex,
                                onClick = {
                                    onOpenPlaylist(
                                        pl.id,
                                        pl.name,
                                        "Custom Playlist • ${resolvedTracks.size} tracks",
                                        resolvedTracks.firstOrNull()?.coverUrl.orEmpty(),
                                        resolvedTracks
                                    )
                                }
                            )
                        }
                    }
                }
            }

            // Offline Downloads Tab / Section
            if (selectedFilter == LibraryFilter.DOWNLOADS || (selectedFilter == LibraryFilter.ALL && downloadedTracks.isNotEmpty())) {
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 22.dp,
                                bottom = 8.dp
                            ),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "Offline in Music/KV Tidal",
                                style = AppleTitle2,
                                color = colors.labelPrimary
                            )
                            Text(
                                text = "${downloadedTracks.size} files • ${formatMb(totalDownloadBytes)}",
                                style = AppleFootnote,
                                color = colors.signalGreen
                            )
                        }
                        if (downloadedTracks.isNotEmpty()) {
                            Text(
                                text = "Play Offline",
                                style = AppleSubhead,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.accent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable {
                                        onTrackPlay(downloadedTracks.first(), downloadedTracks)
                                    }
                                    .padding(horizontal = 6.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                if (downloadedTracks.isEmpty()) {
                    item {
                        EmptyLibraryNotice(
                            title = "No offline tracks yet",
                            subtitle = "Tap Download inside any track menu or player to store lossless FLAC/M4A files in Music/KV Tidal.",
                            modifier = Modifier.padding(horizontal = horizontalGutter, vertical = 8.dp)
                        )
                    }
                } else {
                    LibraryAdaptiveTrackItems(
                        tracks = downloadedTracks,
                        columns = windowState.libraryGridColumns,
                        likedIds = likedIds,
                        horizontalGutter = horizontalGutter,
                        keyPrefix = "dl",
                        onTrackClick = { t -> onTrackPlay(t, downloadedTracks) }
                    )
                }
            }

            // NAS Vault Albums Carousel
            if ((selectedFilter == LibraryFilter.ALL || selectedFilter == LibraryFilter.ALBUMS || selectedFilter == LibraryFilter.NAS_VAULT) && nasAlbums.isNotEmpty()) {
                item {
                    Text(
                        text = "NAS Vault Albums (${nasAlbums.size})",
                        style = AppleTitle2,
                        color = colors.labelPrimary,
                        modifier = Modifier.padding(
                            start = horizontalGutter,
                            end = horizontalGutter,
                            top = 22.dp,
                            bottom = 10.dp
                        )
                    )
                    val size = (windowState.albumCardWidthDp - 8).dp
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = horizontalGutter),
                        horizontalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        items(nasAlbums, key = { "nas_alb_${it.id}" }) { album ->
                            Column(
                                modifier = Modifier
                                    .width(size)
                                    .clip(RoundedCornerShape(12.dp))
                                    .clickable { onAlbumClick(album) }
                            ) {
                                Surface(
                                    modifier = Modifier.size(size),
                                    shape = RoundedCornerShape(12.dp),
                                    color = colors.surfaceGrouped,
                                    border = BorderStroke(0.5.dp, colors.separator)
                                ) {
                                    Box {
                                        AsyncImage(
                                            model = RetrofitClient.resolveCoverUrl(album.coverUrl),
                                            contentDescription = album.title,
                                            contentScale = ContentScale.Crop,
                                            modifier = Modifier.fillMaxSize()
                                        )
                                        Box(
                                            modifier = Modifier
                                                .align(Alignment.TopEnd)
                                                .padding(8.dp)
                                        ) {
                                            QualityBadgePill(text = "FLAC", isMax = false)
                                        }
                                    }
                                }
                                Spacer(modifier = Modifier.height(7.dp))
                                Text(
                                    text = album.title,
                                    style = AppleHeadline.copy(fontSize = 15.sp),
                                    color = colors.labelPrimary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = album.artist,
                                    style = AppleFootnote,
                                    color = colors.labelSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                    }
                }
            }

            // NAS Vault Artists Section
            if ((selectedFilter == LibraryFilter.ALL || selectedFilter == LibraryFilter.ARTISTS || selectedFilter == LibraryFilter.NAS_VAULT) && nasArtists.isNotEmpty()) {
                item {
                    Text(
                        text = "NAS Vault Artists (${nasArtists.size})",
                        style = AppleTitle2,
                        color = colors.labelPrimary,
                        modifier = Modifier.padding(
                            start = horizontalGutter,
                            end = horizontalGutter,
                            top = 22.dp,
                            bottom = 10.dp
                        )
                    )
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = horizontalGutter),
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        items(nasArtists, key = { "nas_art_${it.id}_${it.name}" }) { artist ->
                            AppleGroupedCard(
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(14.dp))
                                    .clickable { onArtistClick(artist) }
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(38.dp)
                                            .clip(CircleShape)
                                            .background(colors.accentSoft),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        Icon(
                                            imageVector = YtmIcons.PersonAudio24,
                                            contentDescription = null,
                                            tint = colors.accent,
                                            modifier = Modifier.size(19.dp)
                                        )
                                    }
                                    Column {
                                        Text(
                                            text = artist.name,
                                            style = AppleHeadline.copy(fontSize = 15.sp),
                                            color = colors.labelPrimary
                                        )
                                        Text(
                                            text = artist.displayFollowers,
                                            style = AppleCaption1,
                                            color = colors.labelSecondary
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Songs / NAS Vault Tracks Section
            if (selectedFilter == LibraryFilter.ALL || selectedFilter == LibraryFilter.SONGS || selectedFilter == LibraryFilter.NAS_VAULT) {
                val trackSource = when (selectedFilter) {
                    LibraryFilter.NAS_VAULT -> nasTracks
                    LibraryFilter.SONGS -> (likedTracks + recentlyPlayed + nasTracks).distinctBy { it.id }
                    else -> nasTracks
                }

                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 24.dp,
                                bottom = 8.dp
                            ),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (selectedFilter == LibraryFilter.SONGS) {
                                "Saved & NAS Songs (${trackSource.size})"
                            } else {
                                "NAS Vault Tracks (${trackSource.size})"
                            },
                            style = AppleTitle2,
                            color = colors.labelPrimary
                        )
                        if (trackSource.isNotEmpty()) {
                            Text(
                                text = "Play All",
                                style = AppleSubhead,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.accent,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(6.dp))
                                    .clickable {
                                        onTrackPlay(trackSource.first(), trackSource)
                                    }
                                    .padding(horizontal = 6.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                if (trackSource.isEmpty()) {
                    item {
                        EmptyLibraryNotice(
                            title = if (isServerOnline) "NAS Vault is empty" else "Waiting for NAS connection",
                            subtitle = "Save Hi-Res tracks from Search or trigger a NAS Vault rescan above.",
                            modifier = Modifier.padding(horizontal = horizontalGutter, vertical = 8.dp)
                        )
                    }
                } else {
                    LibraryAdaptiveTrackItems(
                        tracks = trackSource.take(80),
                        columns = windowState.libraryGridColumns,
                        likedIds = likedIds,
                        horizontalGutter = horizontalGutter,
                        keyPrefix = "nas",
                        onTrackClick = { t -> onTrackPlay(t, trackSource) }
                    )
                }
            }
        }
    }

    if (showCreatePlaylistDialog) {
        AlertDialog(
            onDismissRequest = { showCreatePlaylistDialog = false },
            containerColor = colors.surfaceGrouped,
            titleContentColor = colors.labelPrimary,
            title = { Text("New Playlist", fontWeight = FontWeight.Bold) },
            text = {
                OutlinedTextField(
                    value = newPlaylistName,
                    onValueChange = { newPlaylistName = it },
                    placeholder = { Text("e.g., Late Night 24-Bit Jazz", color = colors.labelTertiary) },
                    singleLine = true,
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = colors.accent,
                        unfocusedBorderColor = colors.separator,
                        focusedTextColor = colors.labelPrimary,
                        unfocusedTextColor = colors.labelPrimary,
                        cursorColor = colors.accent
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
            },
            confirmButton = {
                TextButton(
                    onClick = {
                        val trimmed = newPlaylistName.trim()
                        if (trimmed.isNotEmpty()) {
                            val updated = saveNewLocalPlaylist(context, trimmed)
                            localPlaylists = updated
                            newPlaylistName = ""
                            showCreatePlaylistDialog = false
                            Toast.makeText(context, "Created '$trimmed'", Toast.LENGTH_SHORT).show()
                        }
                    }
                ) {
                    Text("Create", color = colors.accent, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showCreatePlaylistDialog = false }) {
                    Text("Cancel", color = colors.labelSecondary)
                }
            }
        )
    }
}

@Composable
private fun NasLibraryStatusCard(
    summary: TidalLibrarySummaryResponse?,
    isOnline: Boolean,
    isScanning: Boolean,
    onRescanClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    AppleGroupedCard(modifier = modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.padding(16.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(8.dp)
                            .clip(CircleShape)
                            .background(if (isOnline) colors.signalGreen else colors.destructive)
                    )
                    Text(
                        text = "Synology NAS Vault",
                        style = AppleHeadline,
                        color = colors.labelPrimary
                    )
                    if (summary != null && summary.totalHires > 0) {
                        QualityBadgePill(text = "${summary.totalHires} MAX", isMax = true)
                    }
                }
                Spacer(modifier = Modifier.height(4.dp))
                Text(
                    text = if (summary != null) {
                        "${summary.totalTracks} tracks • ${summary.totalAlbums} albums • ${summary.totalArtists} artists"
                    } else {
                        "Connect to your Synology NAS server to browse lossless FLAC & DSD files"
                    },
                    style = AppleFootnote,
                    color = colors.labelSecondary
                )
            }
            Spacer(modifier = Modifier.width(12.dp))
            Surface(
                shape = CircleShape,
                color = colors.accentSoft,
                border = BorderStroke(0.6.dp, colors.accent.copy(alpha = 0.45f)),
                modifier = Modifier
                    .defaultMinSize(minHeight = 38.dp)
                    .clip(CircleShape)
                    .clickable { onRescanClick() }
            ) {
                Box(
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp),
                    contentAlignment = Alignment.Center
                ) {
                    if (isScanning) {
                        CircularProgressIndicator(
                            color = colors.accent,
                            strokeWidth = 2.dp,
                            modifier = Modifier.size(16.dp)
                        )
                    } else {
                        Text(
                            text = "Rescan",
                            fontSize = 13.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.accent
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun CollectionGroupedRow(
    title: String,
    subtitle: String,
    badgeText: String,
    isMaxBadge: Boolean,
    gradientColors: List<Color>,
    icon: ImageVector,
    showDivider: Boolean,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .defaultMinSize(minHeight = 64.dp)
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .background(Brush.linearGradient(gradientColors)),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = Color.White,
                    modifier = Modifier.size(22.dp)
                )
            }
            Spacer(modifier = Modifier.width(14.dp))
            Column(modifier = Modifier.weight(1f)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = title,
                        style = AppleHeadline,
                        color = colors.labelPrimary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    QualityBadgePill(text = badgeText, isMax = isMaxBadge)
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = subtitle,
                    style = AppleFootnote,
                    color = colors.labelSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Icon(
                imageVector = YtmIcons.ChevronRight24,
                contentDescription = null,
                tint = colors.labelTertiary,
                modifier = Modifier.size(18.dp)
            )
        }
        if (showDivider) {
            AppleHairlineDivider(startIndent = 72.dp)
        }
    }
}

@Composable
private fun EmptyLibraryNotice(
    title: String,
    subtitle: String,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    AppleGroupedCard(modifier = modifier.fillMaxWidth()) {
        Column(modifier = Modifier.padding(18.dp)) {
            Text(
                text = title,
                style = AppleHeadline,
                color = colors.labelPrimary
            )
            Spacer(modifier = Modifier.height(4.dp))
            Text(
                text = subtitle,
                style = AppleFootnote,
                color = colors.labelSecondary
            )
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.LibraryAdaptiveTrackItems(
    tracks: List<Track>,
    columns: Int,
    likedIds: Set<String>,
    horizontalGutter: Dp,
    keyPrefix: String,
    onTrackClick: (Track) -> Unit
) {
    if (columns <= 1) {
        items(tracks.size, key = { idx -> "${keyPrefix}_${idx}_${tracks[idx].id}" }) { idx ->
            val track = tracks[idx]
            val colors = AppleTheme.colors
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
                    isLiked = likedIds.contains(track.id),
                    onTrackClick = { onTrackClick(track) },
                    queue = tracks,
                    showDivider = !isLast,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 7.dp)
                )
            }
        }
    } else {
        val pairs = tracks.chunked(2)
        items(pairs.size, key = { r -> "${keyPrefix}_row_${r}_${pairs[r].first().id}" }) { rowIdx ->
            val pair = pairs[rowIdx]
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = horizontalGutter, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                pair.forEach { track ->
                    AppleGroupedCard(
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        TrackListItem(
                            track = track,
                            isLiked = likedIds.contains(track.id),
                            onTrackClick = { onTrackClick(track) },
                            queue = tracks,
                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                        )
                    }
                }
                if (pair.size == 1) {
                    Spacer(modifier = Modifier.weight(1f))
                }
            }
        }
    }
}

private fun formatMb(bytes: Long): String {
    if (bytes <= 0L) return "0.0 MB"
    val mb = bytes / (1024.0 * 1024.0)
    return String.format(Locale.US, "%.1f MB", mb)
}

private const val PREFS_PLAYLISTS = "kv_tidal_playlists"

fun loadLocalPlaylists(context: Context): List<LocalPlaylistRecord> {
    val prefs = context.getSharedPreferences(PREFS_PLAYLISTS, Context.MODE_PRIVATE)
    val raw = prefs.getString("playlists_json", null) ?: return emptyList()
    return runCatching {
        val arr = JSONArray(raw)
        List(arr.length()) { idx ->
            val obj = arr.getJSONObject(idx)
            val idsArr = obj.optJSONArray("trackIds") ?: JSONArray()
            LocalPlaylistRecord(
                id = obj.optString("id", "pl_$idx"),
                name = obj.optString("name", "Playlist"),
                trackIds = List(idsArr.length()) { i -> idsArr.optString(i) }.filter { it.isNotBlank() },
                createdAt = obj.optLong("createdAt", 0L)
            )
        }
    }.getOrDefault(emptyList())
}

private fun persistLocalPlaylists(context: Context, list: List<LocalPlaylistRecord>) {
    val arr = JSONArray()
    list.forEach { pl ->
        arr.put(
            JSONObject().apply {
                put("id", pl.id)
                put("name", pl.name)
                put("trackIds", JSONArray(pl.trackIds))
                put("createdAt", pl.createdAt)
            }
        )
    }
    context.getSharedPreferences(PREFS_PLAYLISTS, Context.MODE_PRIVATE)
        .edit()
        .putString("playlists_json", arr.toString())
        .apply()
}

fun saveNewLocalPlaylist(context: Context, name: String): List<LocalPlaylistRecord> {
    val existing = loadLocalPlaylists(context).toMutableList()
    val record = LocalPlaylistRecord(
        id = "pl_${System.currentTimeMillis()}",
        name = name
    )
    existing.add(0, record)
    persistLocalPlaylists(context, existing)
    return existing
}

fun addTrackToLocalPlaylist(context: Context, playlistId: String, trackId: String) {
    val list = loadLocalPlaylists(context).map { pl ->
        if (pl.id == playlistId && !pl.trackIds.contains(trackId)) {
            pl.copy(trackIds = pl.trackIds + trackId)
        } else {
            pl
        }
    }
    persistLocalPlaylists(context, list)
}
