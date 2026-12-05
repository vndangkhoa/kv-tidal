package com.kvtidal.app.ui.screens.home

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.ExperimentalFoundationApi
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.snapping.rememberSnapFlingBehavior
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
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
import com.kvtidal.app.data.model.AlbumHit
import com.kvtidal.app.data.model.ArtistHit
import com.kvtidal.app.data.model.TidalLibrarySummaryResponse
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.data.model.User
import com.kvtidal.app.data.repository.AuthRepository
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.player.AudioOutputManager
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.adaptive.MaxContentWidthDp
import com.kvtidal.app.ui.components.AppleGroupedCard
import com.kvtidal.app.ui.components.AppleHairlineDivider
import com.kvtidal.app.ui.components.AppleLargeHeader
import com.kvtidal.app.ui.components.OutputDeviceSheet
import com.kvtidal.app.ui.components.QualityBadgePill
import com.kvtidal.app.ui.components.TrackCardSquare
import com.kvtidal.app.ui.components.TrackListItem
import com.kvtidal.app.ui.components.YtmIcons
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.async
import kotlinx.coroutines.launch

private data class HomeFilterChip(
    val id: String,
    val label: String,
    val query: String? = null
)

private val HOME_FILTER_CHIPS = listOf(
    HomeFilterChip("all", "All"),
    HomeFilterChip("top_charts", "Top Charts"),
    HomeFilterChip("vpop", "V-Pop"),
    HomeFilterChip("global", "Global Top"),
    HomeFilterChip("hires", "Hi-Res MAX", "24bit flac master"),
    HomeFilterChip("dsd", "DSD Vault", "DSD audiophile master"),
    HomeFilterChip("dr12", "DR12+ Master", "audiophile acoustic master"),
    HomeFilterChip("nas", "NAS Vault"),
    HomeFilterChip("audiophile", "Audiophile", "audiophile vocal lossless"),
    HomeFilterChip("jazz", "Jazz & Acoustic", "jazz acoustic audiophile"),
    HomeFilterChip("energize", "Energize", "electronic synthwave lossless"),
    HomeFilterChip("relax", "Relax", "ambient piano chill"),
    HomeFilterChip("workout", "Workout", "rock hiphop upbeat")
)

@OptIn(ExperimentalFoundationApi::class)
@Composable
fun HomeScreen(
    musicRepo: MusicRepository,
    authRepo: AuthRepository,
    onNavigateToSearch: () -> Unit,
    onNavigateToLibrary: () -> Unit,
    onNavigateToSettings: () -> Unit,
    onTrackPlay: (Track, List<Track>) -> Unit,
    onArtistClick: (ArtistHit) -> Unit,
    onAlbumClick: (AlbumHit) -> Unit,
    bottomPadding: Dp = 0.dp
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors

    val currentUser by authRepo.currentUser.collectAsState()
    val isServerOnline by authRepo.isServerOnline.collectAsState()
    val serverLatencyMs by authRepo.serverLatencyMs.collectAsState()
    val librarySummary by authRepo.librarySummary.collectAsState()
    val recentlyPlayed by PlayerManager.recentlyPlayedHistory.collectAsState()
    val likedIds by PlayerManager.likedTrackIds.collectAsState()
    val selectedTerminal by AudioOutputManager.selectedTerminal.collectAsState()
    val bitPerfectEnabled by AudioOutputManager.bitPerfectEnabled.collectAsState()
    val isBtSafe by AudioOutputManager.isBluetoothSafePcmActive.collectAsState()

    var selectedChip by remember { mutableStateOf("all") }
    var chartCountry by remember { mutableStateOf("VN") }
    var artistFilter by remember { mutableStateOf("all") }

    var vnCharts by remember { mutableStateOf(musicRepo.getCachedCharts("VN")) }
    var globalCharts by remember { mutableStateOf(musicRepo.getCachedCharts("GLOBAL")) }
    var vnAlbums by remember { mutableStateOf(musicRepo.getCachedTrendingAlbums("VN")) }
    var globalAlbums by remember { mutableStateOf(musicRepo.getCachedTrendingAlbums("GLOBAL")) }
    var allArtists by remember {
        mutableStateOf(
            musicRepo.getCachedArtists("all").ifEmpty { musicRepo.getCachedArtists("vn") }
        )
    }
    var nasTracks by remember { mutableStateOf(musicRepo.getCachedLibraryTrackList()) }

    val chipTrackCache = remember { mutableStateMapOf<String, List<Track>>() }
    var isLoading by remember { mutableStateOf(vnCharts.isEmpty() && globalCharts.isEmpty()) }
    var isCategoryLoading by remember { mutableStateOf(false) }
    var isChartLoading by remember { mutableStateOf(false) }
    var showOutputSheet by remember { mutableStateOf(false) }

    val mainListState = rememberLazyListState()
    val carouselState = rememberLazyListState()
    val artistRowState = rememberLazyListState()

    LaunchedEffect(Unit) {
        AudioOutputManager.init(context)
        val summaryDeferred = async { authRepo.refreshServerStatus() }
        val vnDeferred = async { musicRepo.getTrending("vn") }
        val globalDeferred = async { musicRepo.getTrending("global") }
        val artistsDeferred = async { musicRepo.getArtists("all") }
        val nasDeferred = async { musicRepo.getLibraryTracks(false) }

        summaryDeferred.await()
        vnDeferred.await().onSuccess { (tracks, albums) ->
            if (tracks.isNotEmpty()) vnCharts = tracks
            if (albums.isNotEmpty()) vnAlbums = albums
        }
        globalDeferred.await().onSuccess { (tracks, albums) ->
            if (tracks.isNotEmpty()) globalCharts = tracks
            if (albums.isNotEmpty()) globalAlbums = albums
        }
        artistsDeferred.await().onSuccess { allArtists = it }
        nasDeferred.await().onSuccess { nasTracks = it }

        if (vnCharts.isEmpty()) vnCharts = musicRepo.getCachedCharts("VN")
        if (globalCharts.isEmpty()) globalCharts = musicRepo.getCachedCharts("GLOBAL")
        if (vnAlbums.isEmpty()) vnAlbums = musicRepo.getCachedTrendingAlbums("VN")
        if (globalAlbums.isEmpty()) globalAlbums = musicRepo.getCachedTrendingAlbums("GLOBAL")
        isLoading = false
    }

    val summary = librarySummary
    val trendingAlbums = remember(selectedChip, vnAlbums, globalAlbums) {
        when (selectedChip) {
            "vpop" -> vnAlbums.ifEmpty { globalAlbums }
            "global" -> globalAlbums.ifEmpty { vnAlbums }
            else -> (vnAlbums + globalAlbums).distinctBy { "${it.title.lowercase()}|${it.artist.lowercase()}" }
        }
    }

    val hasNasBanner = summary != null && summary.totalTracks > 0
    val hasAlbumsSection = trendingAlbums.isNotEmpty()
    val hasRecentSection = recentlyPlayed.isNotEmpty()

    val quickPicks = remember(selectedChip, chipTrackCache.toMap(), vnCharts, globalCharts, nasTracks) {
        when (selectedChip) {
            "all", "top_charts" -> (nasTracks.filter { it.isMaxQuality }.take(6) + vnCharts + globalCharts)
                .distinctBy { it.id }
                .take(16)
            "vpop" -> vnCharts.ifEmpty { chipTrackCache["vpop"].orEmpty() }.take(16)
            "global" -> globalCharts.ifEmpty { chipTrackCache["global"].orEmpty() }.take(16)
            "nas" -> nasTracks.take(16)
            "dsd" -> {
                val localDsd = nasTracks.filter { it.isDsd || (it.format?.contains("DSD", true) == true) }
                (localDsd + chipTrackCache["dsd"].orEmpty()).distinctBy { it.id }.take(16)
            }
            "dr12" -> {
                val cached = chipTrackCache["dr12"].orEmpty()
                val localDr12 = nasTracks.filter { (it.drScore ?: 0) >= 12 }
                (localDr12.take(6) + vnCharts + globalCharts + cached).distinctBy { it.id }.take(16)
            }
            else -> {
                val cached = chipTrackCache[selectedChip].orEmpty()
                cached.ifEmpty {
                    (nasTracks.filter { it.hires }.take(6) + vnCharts + globalCharts)
                        .distinctBy { it.id }
                        .take(16)
                }
            }
        }
    }

    val activeChartTracks = remember(chartCountry, vnCharts, globalCharts, nasTracks) {
        when (chartCountry) {
            "VN" -> vnCharts
            "GLOBAL" -> globalCharts
            "AUDIOPHILE" -> (nasTracks.filter { it.isMaxQuality || it.isDsd }.take(10) + globalCharts + vnCharts)
                .distinctBy { it.id }
                .take(25)
            "DR12" -> (nasTracks.filter { (it.drScore ?: 0) >= 12 }.take(12) + vnCharts + globalCharts)
                .distinctBy { it.id }
                .take(25)
            else -> vnCharts
        }
    }

    val filteredArtists = remember(allArtists, artistFilter) {
        when (artistFilter) {
            "vietnam" -> allArtists.filter {
                it.category.equals("vpop", true) ||
                    it.category.contains("vietnam", true) ||
                    it.categoryLabel.contains("V-Pop", true)
            }
            "global" -> allArtists.filter {
                it.category.equals("global", true) ||
                    it.categoryLabel.contains("Global", true)
            }
            "audiophile" -> allArtists.filter {
                it.category.equals("audiophile", true) ||
                    it.category.contains("instrumental", true) ||
                    it.category.contains("jazz", true)
            }
            else -> allArtists
        }.ifEmpty { allArtists }
    }

    val hasArtistsSection = filteredArtists.isNotEmpty()
    val topChartsItemIndex = 3 +
        (if (hasNasBanner) 1 else 0) +
        (if (hasAlbumsSection) 1 else 0) +
        (if (hasRecentSection) 1 else 0) +
        (if (hasArtistsSection) 1 else 0)

    fun refreshChartTab(code: String) {
        chartCountry = code
        scope.launch {
            isChartLoading = true
            when (code) {
                "VN" -> musicRepo.getCharts("VN", "trending").onSuccess { if (it.isNotEmpty()) vnCharts = it }
                "GLOBAL" -> musicRepo.getCharts("GLOBAL", "trending").onSuccess { if (it.isNotEmpty()) globalCharts = it }
                else -> {
                    if (nasTracks.isEmpty()) {
                        musicRepo.getLibraryTracks(true).onSuccess { nasTracks = it }
                    }
                    if (vnCharts.isEmpty() || globalCharts.isEmpty()) {
                        musicRepo.getTrending("vn").onSuccess { (t, a) ->
                            if (t.isNotEmpty()) vnCharts = t
                            if (a.isNotEmpty()) vnAlbums = a
                        }
                        musicRepo.getTrending("global").onSuccess { (t, a) ->
                            if (t.isNotEmpty()) globalCharts = t
                            if (a.isNotEmpty()) globalAlbums = a
                        }
                    }
                }
            }
            isChartLoading = false
        }
    }

    fun selectCategoryChip(chip: HomeFilterChip) {
        val nextId = if (selectedChip == chip.id && chip.id != "all") "all" else chip.id
        selectedChip = nextId
        scope.launch {
            carouselState.animateScrollToItem(0)
            when (nextId) {
                "top_charts" -> {
                    if (activeChartTracks.isEmpty()) refreshChartTab(chartCountry)
                    mainListState.animateScrollToItem(topChartsItemIndex)
                }
                "vpop" -> {
                    chartCountry = "VN"
                    artistFilter = "vietnam"
                    if (vnCharts.isEmpty()) {
                        isCategoryLoading = true
                        musicRepo.getTrending("vn").onSuccess { (t, a) ->
                            if (t.isNotEmpty()) vnCharts = t
                            if (a.isNotEmpty()) vnAlbums = a
                        }
                        isCategoryLoading = false
                    }
                }
                "global" -> {
                    chartCountry = "GLOBAL"
                    artistFilter = "global"
                    if (globalCharts.isEmpty()) {
                        isCategoryLoading = true
                        musicRepo.getTrending("global").onSuccess { (t, a) ->
                            if (t.isNotEmpty()) globalCharts = t
                            if (a.isNotEmpty()) globalAlbums = a
                        }
                        isCategoryLoading = false
                    }
                }
                "audiophile" -> {
                    chartCountry = "AUDIOPHILE"
                    artistFilter = "audiophile"
                    if (!chipTrackCache.containsKey("audiophile")) {
                        isCategoryLoading = true
                        musicRepo.search("audiophile vocal lossless").onSuccess { results ->
                            if (results.isNotEmpty()) chipTrackCache["audiophile"] = results
                        }
                        isCategoryLoading = false
                    }
                }
                "dr12" -> {
                    chartCountry = "DR12"
                    if (!chipTrackCache.containsKey("dr12")) {
                        isCategoryLoading = true
                        musicRepo.search("audiophile acoustic master").onSuccess { results ->
                            if (results.isNotEmpty()) chipTrackCache["dr12"] = results
                        }
                        isCategoryLoading = false
                    }
                }
                "nas" -> {
                    if (nasTracks.isEmpty()) {
                        isCategoryLoading = true
                        musicRepo.getLibraryTracks(true).onSuccess { nasTracks = it }
                        isCategoryLoading = false
                    }
                }
                "all" -> {
                    artistFilter = "all"
                }
                else -> {
                    val targetChip = HOME_FILTER_CHIPS.find { it.id == nextId }
                    val q = targetChip?.query
                    if (q != null && !chipTrackCache.containsKey(nextId)) {
                        isCategoryLoading = true
                        musicRepo.search(q).onSuccess { results ->
                            if (results.isNotEmpty()) chipTrackCache[nextId] = results
                        }
                        isCategoryLoading = false
                    }
                }
            }
        }
    }

    val horizontalGutter = windowState.horizontalGutterDp.dp

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvasPrimary)
    ) {
        // Subtle editorial ambient glow near top safe-area (never competes with content)
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(220.dp)
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            colors.accent.copy(alpha = if (colors.isDark) 0.14f else 0.06f),
                            colors.canvasPrimary
                        )
                    )
                )
        )

        Box(
            modifier = Modifier.fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            LazyColumn(
                state = mainListState,
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = MaxContentWidthDp.dp),
                contentPadding = PaddingValues(bottom = bottomPadding + 28.dp)
            ) {
                // Index 0: Apple Large Title Top Header Bar
                item {
                    KvTidalHomeToolbar(
                        currentUser = currentUser,
                        isServerOnline = isServerOnline,
                        latencyMs = serverLatencyMs,
                        outputBadge = if (isBtSafe) "BT SAFE" else selectedTerminal.shortBadge,
                        bitPerfectEnabled = bitPerfectEnabled && !isBtSafe,
                        showDesktopTopBar = windowState.useDesktopTopTransport,
                        onCastClick = { showOutputSheet = true },
                        onSearchClick = onNavigateToSearch,
                        onSettingsClick = onNavigateToSettings,
                        horizontalGutter = horizontalGutter
                    )
                }

                // Index 1: Editorial Category & Quality Filter Pills
                item {
                    LazyRow(
                        contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        items(HOME_FILTER_CHIPS, key = { it.id }) { chip ->
                            val selected = selectedChip == chip.id
                            Surface(
                                shape = CircleShape,
                                color = if (selected) colors.labelPrimary else colors.surfaceGrouped,
                                border = if (!selected) BorderStroke(0.5.dp, colors.separator) else null,
                                modifier = Modifier
                                    .height(38.dp)
                                    .clip(CircleShape)
                                    .clickable { selectCategoryChip(chip) }
                            ) {
                                Box(
                                    contentAlignment = Alignment.Center,
                                    modifier = Modifier.padding(horizontal = 16.dp)
                                ) {
                                    Text(
                                        text = chip.label,
                                        fontSize = 14.sp,
                                        fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                        color = if (selected) colors.canvasPrimary else colors.labelPrimary,
                                        maxLines = 1
                                    )
                                }
                            }
                        }
                    }

                    if (isCategoryLoading) {
                        LinearProgressIndicator(
                            color = colors.accent,
                            trackColor = colors.surfaceElevated,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = horizontalGutter, vertical = 4.dp)
                                .height(2.dp)
                        )
                    }
                }

                // Index 2: Quick Picks 4-row snap Apple Inset Grouped pages
                item {
                    val activeLabel = HOME_FILTER_CHIPS.find { it.id == selectedChip }?.label ?: "Quick picks"
                    SectionHeader(
                        eyebrow = if (selectedChip == "all") "STUDIO RADIO" else "${activeLabel.uppercase()} • LOSSLESS",
                        title = if (selectedChip == "all" || selectedChip == "top_charts") "Quick Picks" else "$activeLabel Mixes",
                        actionText = if (quickPicks.isNotEmpty()) "Play All" else null,
                        onActionClick = {
                            quickPicks.firstOrNull()?.let { first -> onTrackPlay(first, quickPicks) }
                        },
                        horizontalPadding = horizontalGutter,
                        modifier = Modifier.padding(top = 16.dp, bottom = 12.dp)
                    )

                    if ((isLoading || isCategoryLoading) && quickPicks.isEmpty()) {
                        HomeLoadingPlaceholder(horizontalPadding = horizontalGutter)
                    } else if (quickPicks.isNotEmpty()) {
                        val pages = remember(quickPicks) { quickPicks.chunked(4) }
                        val flingBehavior = rememberSnapFlingBehavior(lazyListState = carouselState)
                        val columnWidth = when {
                            windowState.isDesktop -> 440.dp
                            windowState.isWide -> 380.dp
                            else -> 328.dp
                        }

                        LazyRow(
                            state = carouselState,
                            flingBehavior = flingBehavior,
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            items(pages) { pageTracks ->
                                AppleGroupedCard(
                                    modifier = Modifier.width(columnWidth)
                                ) {
                                    pageTracks.forEachIndexed { idx, track ->
                                        TrackListItem(
                                            track = track,
                                            isLiked = likedIds.contains(track.id),
                                            onTrackClick = { onTrackPlay(track, quickPicks) },
                                            queue = quickPicks,
                                            showDivider = idx < pageTracks.lastIndex,
                                            contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // Optional Index 3: NAS Lossless Vault Live Banner
                if (hasNasBanner) {
                    item {
                        NasVaultBannerCard(
                            summary = summary,
                            onClick = onNavigateToLibrary,
                            modifier = Modifier.padding(
                                horizontal = horizontalGutter,
                                vertical = 18.dp
                            )
                        )
                    }
                }

                // Optional Hi-Res Albums & Trending Releases Horizontal Carousel
                if (hasAlbumsSection) {
                    item {
                        SectionHeader(
                            eyebrow = "MASTER CATALOG",
                            title = if (selectedChip == "global") "Global Top Albums" else "New & Trending Albums",
                            actionText = "Explore",
                            onActionClick = onNavigateToSearch,
                            horizontalPadding = horizontalGutter,
                            modifier = Modifier.padding(top = 16.dp, bottom = 12.dp)
                        )

                        val cardWidth = windowState.albumCardWidthDp.dp
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            items(trendingAlbums, key = { "${it.id}_${it.title}" }) { album ->
                                HomeAlbumCard(
                                    album = album,
                                    width = cardWidth,
                                    onClick = { onAlbumClick(album) }
                                )
                            }
                        }
                    }
                }

                // Optional Listen Again Square Cards
                if (hasRecentSection) {
                    item {
                        SectionHeader(
                            eyebrow = "RECENT SESSION",
                            title = "Listen Again",
                            actionText = "${recentlyPlayed.size} Tracks",
                            onActionClick = {
                                recentlyPlayed.firstOrNull()?.let { onTrackPlay(it, recentlyPlayed) }
                            },
                            horizontalPadding = horizontalGutter,
                            modifier = Modifier.padding(top = 24.dp, bottom = 12.dp)
                        )

                        val cardWidth = (windowState.albumCardWidthDp - 4).dp
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            items(recentlyPlayed.take(15), key = { "recent_${it.id}" }) { track ->
                                TrackCardSquare(
                                    track = track,
                                    onClick = { onTrackPlay(track, recentlyPlayed) },
                                    modifier = Modifier.width(cardWidth)
                                )
                            }
                        }
                    }
                }

                // Optional Recommended Artists Circular Row with Filter Pills
                if (hasArtistsSection) {
                    item {
                        SectionHeader(
                            eyebrow = "FEATURED ROSTER",
                            title = "Recommended Artists",
                            horizontalPadding = horizontalGutter,
                            modifier = Modifier.padding(top = 26.dp, bottom = 8.dp)
                        )

                        LazyRow(
                            contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            val tabs = listOf(
                                "all" to "All",
                                "vietnam" to "V-Pop",
                                "global" to "Global",
                                "audiophile" to "Audiophile & Jazz"
                            )
                            items(tabs) { (key, label) ->
                                val active = artistFilter == key
                                Surface(
                                    shape = CircleShape,
                                    color = if (active) colors.accentSoft else colors.surfaceGrouped,
                                    border = BorderStroke(
                                        0.6.dp,
                                        if (active) colors.accent else colors.separator
                                    ),
                                    modifier = Modifier
                                        .height(34.dp)
                                        .clip(CircleShape)
                                        .clickable {
                                            artistFilter = key
                                            scope.launch { artistRowState.animateScrollToItem(0) }
                                        }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 14.dp)
                                    ) {
                                        Text(
                                            text = label,
                                            fontSize = 13.sp,
                                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                            color = if (active) colors.accent else colors.labelPrimary
                                        )
                                    }
                                }
                            }
                        }

                        Spacer(modifier = Modifier.height(12.dp))

                        val avatarSize = if (windowState.isWide) 136.dp else 116.dp
                        LazyRow(
                            state = artistRowState,
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            items(filteredArtists, key = { "${it.id}_${it.name}" }) { artist ->
                                HomeArtistCircle(
                                    artist = artist,
                                    avatarSize = avatarSize,
                                    onClick = { onArtistClick(artist) }
                                )
                            }
                        }
                    }
                }

                // Top Charts Section (Anchored at `topChartsItemIndex`)
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 28.dp,
                                bottom = 10.dp
                            ),
                        verticalAlignment = Alignment.Bottom,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "LIVE RANKINGS",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                letterSpacing = 1.0.sp,
                                color = colors.accent
                            )
                            Spacer(modifier = Modifier.height(2.dp))
                            Text(
                                text = when (chartCountry) {
                                    "GLOBAL" -> "Global Top 50"
                                    "AUDIOPHILE" -> "Audiophile MAX Chart"
                                    "DR12" -> "DR12+ Dynamic Chart"
                                    else -> "Vietnam Top 50"
                                },
                                style = AppleTitle1,
                                color = colors.labelPrimary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }

                        if (activeChartTracks.isNotEmpty()) {
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                Surface(
                                    shape = CircleShape,
                                    color = colors.surfaceElevated,
                                    border = BorderStroke(0.5.dp, colors.separator),
                                    modifier = Modifier
                                        .defaultMinSize(minHeight = 36.dp)
                                        .clip(CircleShape)
                                        .clickable {
                                            val shuffled = activeChartTracks.shuffled()
                                            shuffled.firstOrNull()?.let { onTrackPlay(it, shuffled) }
                                        }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp)
                                    ) {
                                        Text(
                                            text = "Shuffle",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            color = colors.labelPrimary
                                        )
                                    }
                                }

                                Surface(
                                    shape = CircleShape,
                                    color = colors.accent,
                                    modifier = Modifier
                                        .defaultMinSize(minHeight = 36.dp)
                                        .clip(CircleShape)
                                        .clickable {
                                            activeChartTracks.firstOrNull()?.let { first ->
                                                onTrackPlay(first, activeChartTracks)
                                            }
                                        }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp)
                                    ) {
                                        Text(
                                            text = "Play Chart",
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = colors.onAccent
                                        )
                                    }
                                }
                            }
                        }
                    }

                    // Apple Segmented Control for Chart Regions
                    val chartTabs = listOf(
                        "VN" to "Vietnam",
                        "GLOBAL" to "Global",
                        "AUDIOPHILE" to "Audiophile",
                        "DR12" to "DR12+"
                    )
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = colors.surfaceElevated,
                        border = BorderStroke(0.5.dp, colors.separator),
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = horizontalGutter, vertical = 4.dp)
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(3.dp),
                            horizontalArrangement = Arrangement.spacedBy(2.dp)
                        ) {
                            chartTabs.forEach { (code, label) ->
                                val active = chartCountry == code
                                Surface(
                                    shape = RoundedCornerShape(9.dp),
                                    color = if (active) colors.surfaceGrouped else Color.Transparent,
                                    border = if (active) BorderStroke(0.5.dp, colors.separator) else null,
                                    modifier = Modifier
                                        .weight(1f)
                                        .defaultMinSize(minHeight = 34.dp)
                                        .clip(RoundedCornerShape(9.dp))
                                        .clickable { refreshChartTab(code) }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 6.dp)
                                    ) {
                                        Text(
                                            text = label,
                                            fontSize = 13.sp,
                                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                            color = if (active) colors.labelPrimary else colors.labelSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (isChartLoading) {
                        LinearProgressIndicator(
                            color = colors.accent,
                            trackColor = colors.surfaceElevated,
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = horizontalGutter, vertical = 6.dp)
                                .height(2.dp)
                        )
                    } else {
                        Spacer(modifier = Modifier.height(8.dp))
                    }
                }

                val chartDisplay = activeChartTracks.take(25)
                if (chartDisplay.isEmpty()) {
                    item {
                        if (isLoading || isChartLoading) {
                            HomeLoadingPlaceholder(horizontalPadding = horizontalGutter)
                        } else {
                            AppleGroupedCard(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = horizontalGutter, vertical = 6.dp)
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(16.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = "Charts unavailable right now",
                                        style = AppleBody,
                                        color = colors.labelSecondary,
                                        modifier = Modifier.weight(1f)
                                    )
                                    TextButton(onClick = { refreshChartTab(chartCountry) }) {
                                        Text("Retry", color = colors.accent, fontWeight = FontWeight.SemiBold)
                                    }
                                }
                            }
                        }
                    }
                } else if (windowState.chartGridColumns == 2 && chartDisplay.size > 1) {
                    val pairedRows = chartDisplay.chunked(2)
                    itemsIndexed(pairedRows) { rowIndex, pair ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = horizontalGutter, vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            pair.forEachIndexed { colIndex, track ->
                                val rank = rowIndex * 2 + colIndex + 1
                                AppleGroupedCard(
                                    modifier = Modifier.weight(1f),
                                    shape = RoundedCornerShape(14.dp)
                                ) {
                                    TrackListItem(
                                        track = track,
                                        rankNumber = rank,
                                        isLiked = likedIds.contains(track.id),
                                        onTrackClick = { onTrackPlay(track, chartDisplay) },
                                        queue = chartDisplay,
                                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                                    )
                                }
                            }
                            if (pair.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                } else {
                    itemsIndexed(chartDisplay, key = { idx, t -> "chart_${chartCountry}_${idx}_${t.id}" }) { idx, track ->
                        val isFirst = idx == 0
                        val isLast = idx == chartDisplay.lastIndex
                        val cardShape = RoundedCornerShape(
                            topStart = if (isFirst) 16.dp else 0.dp,
                            topEnd = if (isFirst) 16.dp else 0.dp,
                            bottomStart = if (isLast) 16.dp else 0.dp,
                            bottomEnd = if (isLast) 16.dp else 0.dp
                        )
                        Surface(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = horizontalGutter),
                            shape = cardShape,
                            color = colors.surfaceGrouped
                        ) {
                            TrackListItem(
                                track = track,
                                rankNumber = idx + 1,
                                isLiked = likedIds.contains(track.id),
                                onTrackClick = { onTrackPlay(track, chartDisplay) },
                                queue = chartDisplay,
                                showDivider = !isLast,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 7.dp)
                            )
                        }
                    }
                }
            }
        }
    }

    if (showOutputSheet) {
        OutputDeviceSheet(
            musicRepo = musicRepo,
            onDismiss = { showOutputSheet = false }
        )
    }
}

@Composable
private fun KvTidalHomeToolbar(
    currentUser: User?,
    isServerOnline: Boolean,
    latencyMs: Long?,
    outputBadge: String,
    bitPerfectEnabled: Boolean,
    showDesktopTopBar: Boolean,
    onCastClick: () -> Unit,
    onSearchClick: () -> Unit,
    onSettingsClick: () -> Unit,
    horizontalGutter: Dp
) {
    val colors = AppleTheme.colors
    AppleLargeHeader(
        title = "Home",
        subtitle = if (isServerOnline) {
            "NAS Vault • ${latencyMs ?: 12}ms • Lossless"
        } else {
            "Server Offline • Tap Settings"
        },
        statusDotColor = if (isServerOnline) colors.signalGreen else colors.destructive,
        trailing = {
            if (!showDesktopTopBar) {
                Surface(
                    shape = CircleShape,
                    color = colors.surfaceGrouped,
                    border = BorderStroke(0.5.dp, colors.separator),
                    modifier = Modifier
                        .defaultMinSize(minHeight = 40.dp)
                        .clip(CircleShape)
                        .clickable { onCastClick() }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.Headset24,
                            contentDescription = "Output Device",
                            tint = if (bitPerfectEnabled) colors.signalGreen else colors.accent,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = outputBadge,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = colors.labelPrimary,
                            maxLines = 1
                        )
                    }
                }
                IconButton(
                    onClick = onSearchClick,
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = YtmIcons.SearchOutline,
                        contentDescription = "Explore & Search",
                        tint = colors.labelPrimary,
                        modifier = Modifier.size(22.dp)
                    )
                }
            }
            val initial = currentUser?.name?.firstOrNull()?.uppercaseChar()?.toString() ?: "K"
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(CircleShape)
                    .background(colors.accentSoft)
                    .border(0.75.dp, colors.accent.copy(alpha = 0.5f), CircleShape)
                    .clickable { onSettingsClick() },
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = initial,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.Bold,
                    color = colors.accent
                )
            }
        },
        modifier = Modifier
            .then(if (showDesktopTopBar) Modifier else Modifier.statusBarsPadding())
            .padding(horizontal = horizontalGutter, vertical = 12.dp)
    )
}

@Composable
private fun SectionHeader(
    eyebrow: String? = null,
    title: String,
    actionText: String? = null,
    onActionClick: (() -> Unit)? = null,
    horizontalPadding: Dp,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    Row(
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = horizontalPadding),
        verticalAlignment = Alignment.Bottom,
        horizontalArrangement = Arrangement.SpaceBetween
    ) {
        Column(modifier = Modifier.weight(1f)) {
            if (!eyebrow.isNullOrBlank()) {
                Text(
                    text = eyebrow,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 1.0.sp,
                    color = colors.accent
                )
                Spacer(modifier = Modifier.height(2.dp))
            }
            Text(
                text = title,
                style = AppleTitle1,
                color = colors.labelPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (actionText != null && onActionClick != null) {
            Surface(
                shape = CircleShape,
                color = colors.surfaceElevated,
                border = BorderStroke(0.5.dp, colors.separator),
                modifier = Modifier
                    .defaultMinSize(minHeight = 36.dp)
                    .clip(CircleShape)
                    .clickable { onActionClick() }
            ) {
                Box(
                    contentAlignment = Alignment.Center,
                    modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp)
                ) {
                    Text(
                        text = actionText,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        color = colors.labelPrimary
                    )
                }
            }
        }
    }
}

@Composable
private fun NasVaultBannerCard(
    summary: TidalLibrarySummaryResponse,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    AppleGroupedCard(
        modifier = modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .clickable { onClick() }
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            Box(
                modifier = Modifier
                    .size(44.dp)
                    .clip(RoundedCornerShape(12.dp))
                    .background(colors.accentSoft),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = YtmIcons.Album24,
                    contentDescription = null,
                    tint = colors.accent,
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
                        text = "Synology NAS Vault",
                        style = AppleHeadline,
                        color = colors.labelPrimary
                    )
                    QualityBadgePill(text = "${summary.totalHires} MAX", isMax = true)
                }
                Spacer(modifier = Modifier.height(2.dp))
                Text(
                    text = "${summary.totalTracks} tracks • ${summary.totalAlbums} albums • ${summary.totalArtists} artists",
                    style = AppleFootnote,
                    color = colors.labelSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Icon(
                imageVector = YtmIcons.ChevronRight24,
                contentDescription = "Open NAS Vault",
                tint = colors.labelTertiary,
                modifier = Modifier.size(20.dp)
            )
        }
    }
}

@Composable
private fun HomeAlbumCard(
    album: AlbumHit,
    width: Dp,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Column(
        modifier = Modifier
            .width(width)
            .clip(RoundedCornerShape(12.dp))
            .clickable { onClick() }
    ) {
        Surface(
            modifier = Modifier.size(width),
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
                    QualityBadgePill(
                        text = if (album.isLocalLibrary) "FLAC" else "MAX",
                        isMax = !album.isLocalLibrary
                    )
                }
            }
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = album.title,
            style = AppleHeadline.copy(fontSize = 15.sp),
            color = colors.labelPrimary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = buildString {
                append(album.artist.ifBlank { "Various Artists" })
                if (album.year.isNotBlank()) append(" • ${album.year}")
            },
            style = AppleFootnote,
            color = colors.labelSecondary,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun HomeArtistCircle(
    artist: ArtistHit,
    avatarSize: Dp,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Column(
        modifier = Modifier
            .width(avatarSize)
            .clickable { onClick() },
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Box(
            modifier = Modifier
                .size(avatarSize)
                .clip(CircleShape)
                .background(colors.surfaceGrouped)
                .border(0.75.dp, colors.separator, CircleShape)
        ) {
            AsyncImage(
                model = RetrofitClient.resolveCoverUrl(artist.displayPhoto),
                contentDescription = artist.name,
                contentScale = ContentScale.Crop,
                modifier = Modifier.fillMaxSize()
            )
        }
        Spacer(modifier = Modifier.height(8.dp))
        Text(
            text = artist.name,
            style = AppleSubhead.copy(fontWeight = FontWeight.SemiBold),
            color = colors.labelPrimary,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
        Text(
            text = artist.displayFollowers,
            style = AppleCaption1,
            color = colors.labelSecondary,
            textAlign = TextAlign.Center,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
private fun HomeLoadingPlaceholder(horizontalPadding: Dp) {
    val colors = AppleTheme.colors
    AppleGroupedCard(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = horizontalPadding)
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
            repeat(4) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Box(
                        modifier = Modifier
                            .size(52.dp)
                            .clip(RoundedCornerShape(9.dp))
                            .background(colors.surfaceElevated)
                    )
                    Spacer(modifier = Modifier.width(12.dp))
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Box(
                            modifier = Modifier
                                .width(180.dp)
                                .height(14.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(colors.surfaceElevated)
                        )
                        Box(
                            modifier = Modifier
                                .width(120.dp)
                                .height(11.dp)
                                .clip(RoundedCornerShape(4.dp))
                                .background(colors.surfaceFill)
                        )
                    }
                }
            }
        }
    }
}
