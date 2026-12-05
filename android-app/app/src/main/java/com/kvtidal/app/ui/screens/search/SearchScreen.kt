package com.kvtidal.app.ui.screens.search

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.focus.onFocusChanged
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.kvtidal.app.data.api.RetrofitClient
import com.kvtidal.app.data.model.AlbumHit
import com.kvtidal.app.data.model.ArtistHit
import com.kvtidal.app.data.model.TidalPreSearchResponse
import com.kvtidal.app.data.model.TidalSearchItem
import com.kvtidal.app.data.model.Track
import com.kvtidal.app.data.model.UniversalSearchResponse
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.adaptive.MaxContentWidthDp
import com.kvtidal.app.ui.components.AppleGroupedCard
import com.kvtidal.app.ui.components.AppleLargeHeader
import com.kvtidal.app.ui.components.QualityBadgePill
import com.kvtidal.app.ui.components.TrackListItem
import com.kvtidal.app.ui.components.YtmIcons
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import org.json.JSONArray
import java.util.Locale

private data class MoodGenreTile(
    val title: String,
    val subtitle: String,
    val query: String,
    val accentColor: Color
)

private val TIDAL_MOOD_GENRES = listOf(
    MoodGenreTile("Hi-Res 24-Bit", "Master FLAC", "24bit flac master", Color(0xFFB45309)),
    MoodGenreTile("V-Pop Lossless", "Nhac Viet", "V-Pop Nhac Viet", Color(0xFF0E7490)),
    MoodGenreTile("Audiophile Vocal", "Intimate Voices", "audiophile female vocal", Color(0xFF0369A1)),
    MoodGenreTile("Jazz & Acoustic", "Studio Trio", "jazz acoustic trio", Color(0xFF1D4ED8)),
    MoodGenreTile("Symphony & Film", "Orchestral", "orchestral soundtrack score", Color(0xFF6D28D9)),
    MoodGenreTile("Electronic", "Synth & Spatial", "electronic synthwave lossless", Color(0xFF047857)),
    MoodGenreTile("Rock & Metal", "Classic Studio", "classic rock flac", Color(0xFFC2410C)),
    MoodGenreTile("R&B & Soul", "Warm Analog", "neo soul rnb", Color(0xFFBE185D)),
    MoodGenreTile("Chill & Ambient", "Late Night", "ambient chillout piano", Color(0xFF0F766E)),
    MoodGenreTile("Piano & Solo", "Close Mic", "piano solo instrumental", Color(0xFF1E40AF)),
    MoodGenreTile("Lo-Fi & Focus", "Deep Work", "lofi instrumental focus", Color(0xFF4338CA)),
    MoodGenreTile("Live Sessions", "Stage Feed", "unplugged live acoustic", Color(0xFFA16207))
)

private enum class SearchTab(val label: String) {
    ALL("All"),
    HIRES_MAX("Hi-Res MAX"),
    NAS_VAULT("NAS Vault"),
    TIDAL("Tidal"),
    QOBUZ("Qobuz"),
    ALBUMS("Albums"),
    ARTISTS("Artists")
}

@Composable
fun SearchScreen(
    musicRepo: MusicRepository,
    onBack: () -> Unit,
    onTrackPlay: (Track, List<Track>) -> Unit,
    onArtistClick: (ArtistHit) -> Unit,
    onAlbumClick: (AlbumHit) -> Unit,
    bottomPadding: Dp = 0.dp
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val keyboard = LocalSoftwareKeyboardController.current
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors
    val likedIds by PlayerManager.likedTrackIds.collectAsState()

    val historyPrefs = remember { context.getSharedPreferences("kv_tidal_search_history", Context.MODE_PRIVATE) }
    var searchHistory by remember { mutableStateOf(readSearchHistory(historyPrefs)) }

    var query by remember { mutableStateOf("") }
    var isInputFocused by remember { mutableStateOf(false) }
    var activeTab by remember { mutableStateOf(SearchTab.ALL) }

    var preSearch by remember { mutableStateOf<TidalPreSearchResponse?>(null) }
    var newReleaseAlbums by remember { mutableStateOf(musicRepo.getCachedTrendingAlbums("VN")) }
    var globalReleaseAlbums by remember { mutableStateOf(musicRepo.getCachedTrendingAlbums("GLOBAL")) }
    var popularArtists by remember { mutableStateOf(musicRepo.getCachedArtists("all")) }
    var vnChartTracks by remember { mutableStateOf(musicRepo.getCachedCharts("VN")) }
    var globalChartTracks by remember { mutableStateOf(musicRepo.getCachedCharts("GLOBAL")) }
    var exploreChartRegion by remember { mutableStateOf("VN") }
    var isChartLoading by remember { mutableStateOf(false) }

    val exploreListState = rememberLazyListState()

    var searchResult by remember { mutableStateOf(UniversalSearchResponse()) }
    var filteredSourceTracks by remember { mutableStateOf<List<Track>>(emptyList()) }
    var isSearching by remember { mutableStateOf(false) }
    var hasSearched by remember { mutableStateOf(false) }

    val voiceLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val spoken = result.data
                ?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
                ?.trim()
            if (!spoken.isNullOrBlank()) {
                query = spoken
            }
        }
    }

    fun recordHistory(term: String) {
        val clean = term.trim()
        if (clean.isEmpty()) return
        val next = (listOf(clean) + searchHistory.filterNot { it.equals(clean, ignoreCase = true) }).take(12)
        searchHistory = next
        saveSearchHistory(historyPrefs, next)
    }

    fun executeSearchNow(term: String) {
        val q = term.trim()
        if (q.isEmpty()) return
        recordHistory(q)
        scope.launch {
            isSearching = true
            musicRepo.universalSearch(q).onSuccess {
                searchResult = it
                hasSearched = true
            }
            if (activeTab == SearchTab.TIDAL || activeTab == SearchTab.QOBUZ || activeTab == SearchTab.NAS_VAULT) {
                val srcParam = when (activeTab) {
                    SearchTab.TIDAL -> "tidal"
                    SearchTab.QOBUZ -> "qobuz"
                    SearchTab.NAS_VAULT -> "local"
                    else -> null
                }
                musicRepo.search(q, source = srcParam).onSuccess {
                    filteredSourceTracks = it
                }
            }
            isSearching = false
        }
    }

    LaunchedEffect(Unit) {
        val preDef = async { musicRepo.getPreSearchTrending() }
        val vnTrendDef = async { musicRepo.getTrending("vn") }
        val globalTrendDef = async { musicRepo.getTrending("global") }
        val artDef = async { musicRepo.getArtists("all") }
        preDef.await().onSuccess { preSearch = it }
        vnTrendDef.await().onSuccess { (t, a) ->
            if (t.isNotEmpty()) vnChartTracks = t
            if (a.isNotEmpty()) newReleaseAlbums = a
        }
        globalTrendDef.await().onSuccess { (t, a) ->
            if (t.isNotEmpty()) globalChartTracks = t
            if (a.isNotEmpty()) globalReleaseAlbums = a
        }
        artDef.await().onSuccess { popularArtists = it }
        if (vnChartTracks.isEmpty()) vnChartTracks = musicRepo.getCachedCharts("VN")
        if (globalChartTracks.isEmpty()) globalChartTracks = musicRepo.getCachedCharts("GLOBAL")
        if (newReleaseAlbums.isEmpty()) newReleaseAlbums = musicRepo.getCachedTrendingAlbums("VN")
    }

    LaunchedEffect(query) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            searchResult = UniversalSearchResponse()
            filteredSourceTracks = emptyList()
            hasSearched = false
            isSearching = false
            return@LaunchedEffect
        }
        delay(320)
        isSearching = true
        musicRepo.universalSearch(trimmed).onSuccess {
            searchResult = it
            hasSearched = true
        }
        isSearching = false
    }

    LaunchedEffect(activeTab, query) {
        val trimmed = query.trim()
        if (trimmed.isEmpty()) {
            filteredSourceTracks = emptyList()
            return@LaunchedEffect
        }
        val src = when (activeTab) {
            SearchTab.TIDAL -> "tidal"
            SearchTab.QOBUZ -> "qobuz"
            SearchTab.NAS_VAULT -> "local"
            else -> null
        }
        if (src != null) {
            isSearching = true
            musicRepo.search(trimmed, source = src).onSuccess {
                filteredSourceTracks = it
            }
            isSearching = false
        } else {
            filteredSourceTracks = emptyList()
        }
    }

    val exploreAlbums = remember(exploreChartRegion, newReleaseAlbums, globalReleaseAlbums) {
        when (exploreChartRegion) {
            "GLOBAL" -> globalReleaseAlbums.ifEmpty { newReleaseAlbums }
            else -> (newReleaseAlbums + globalReleaseAlbums).distinctBy { "${it.title.lowercase()}|${it.artist.lowercase()}" }
        }
    }

    val activeExploreChartTracks = remember(exploreChartRegion, vnChartTracks, globalChartTracks, preSearch) {
        val quick = preSearch?.quickPicks.orEmpty().map { it.toTrack() }
        when (exploreChartRegion) {
            "VN" -> vnChartTracks.ifEmpty { quick }
            "GLOBAL" -> globalChartTracks.ifEmpty { quick }
            "HIRES" -> (quick + vnChartTracks + globalChartTracks).distinctBy { it.id }.take(25)
            else -> vnChartTracks.ifEmpty { quick }
        }
    }

    val exploreArtists = remember(preSearch, popularArtists) {
        val fromPre = preSearch?.topArtists.orEmpty().map {
            ArtistHit(
                id = it.name.lowercase().replace(" ", "-"),
                name = it.name,
                coverUrl = RetrofitClient.resolveCoverUrl(it.coverUrl),
                subscribers = "${it.trackCount} tracks"
            )
        }
        if (fromPre.isNotEmpty()) fromPre else popularArtists
    }

    val displaySongs = remember(activeTab, searchResult, filteredSourceTracks) {
        when (activeTab) {
            SearchTab.ALL -> searchResult.songs
            SearchTab.HIRES_MAX -> searchResult.songs.filter { it.hires || it.isMaxQuality }
            SearchTab.NAS_VAULT, SearchTab.TIDAL, SearchTab.QOBUZ -> {
                if (filteredSourceTracks.isNotEmpty()) {
                    filteredSourceTracks
                } else {
                    val needle = when (activeTab) {
                        SearchTab.NAS_VAULT -> "local"
                        SearchTab.TIDAL -> "tidal"
                        SearchTab.QOBUZ -> "qobuz"
                        else -> ""
                    }
                    searchResult.songs.filter { it.source.contains(needle, ignoreCase = true) }
                }
            }
            SearchTab.ALBUMS, SearchTab.ARTISTS -> emptyList()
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
        // Apple Large Title + iOS Search Bar Container
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = MaxContentWidthDp.dp)
                .padding(horizontal = horizontalGutter, vertical = 10.dp)
        ) {
            AppleLargeHeader(
                title = "Explore",
                subtitle = "Hi-Res FLAC, Albums, Artists & Synology NAS",
                modifier = Modifier.padding(bottom = 12.dp)
            )

            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(48.dp)
                    .clip(RoundedCornerShape(14.dp))
                    .background(colors.surfaceElevated)
                    .border(
                        width = 0.75.dp,
                        color = if (isInputFocused) colors.accent else colors.separator,
                        shape = RoundedCornerShape(14.dp)
                    )
                    .padding(horizontal = 6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = {
                        if (query.isNotEmpty()) {
                            query = ""
                            keyboard?.hide()
                        } else {
                            onBack()
                        }
                    },
                    modifier = Modifier.size(44.dp)
                ) {
                    Icon(
                        imageVector = if (query.isNotEmpty()) YtmIcons.ArrowLeft24 else YtmIcons.SearchOutline,
                        contentDescription = if (query.isNotEmpty()) "Clear search" else "Search",
                        tint = if (query.isNotEmpty()) colors.labelPrimary else colors.labelSecondary,
                        modifier = Modifier.size(20.dp)
                    )
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .padding(horizontal = 4.dp),
                    contentAlignment = Alignment.CenterStart
                ) {
                    if (query.isEmpty()) {
                        Text(
                            text = "Artists, tracks, albums, or NAS Vault",
                            style = AppleBody,
                            color = colors.labelTertiary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    BasicTextField(
                        value = query,
                        onValueChange = { query = it },
                        singleLine = true,
                        textStyle = TextStyle(
                            color = colors.labelPrimary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.Medium
                        ),
                        cursorBrush = SolidColor(colors.accent),
                        keyboardOptions = KeyboardOptions(imeAction = ImeAction.Search),
                        keyboardActions = KeyboardActions(
                            onSearch = {
                                keyboard?.hide()
                                executeSearchNow(query)
                            }
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .onFocusChanged { isInputFocused = it.isFocused }
                    )
                }

                if (query.isNotEmpty()) {
                    IconButton(
                        onClick = { query = "" },
                        modifier = Modifier.size(44.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.CloseX24,
                            contentDescription = "Clear",
                            tint = colors.labelSecondary,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                } else {
                    IconButton(
                        onClick = {
                            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                                putExtra(
                                    RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                                )
                                putExtra(RecognizerIntent.EXTRA_LANGUAGE, Locale.getDefault())
                                putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak song or artist name")
                            }
                            try {
                                voiceLauncher.launch(intent)
                            } catch (_: Exception) {
                                Toast.makeText(
                                    context,
                                    "Voice search not available on this device",
                                    Toast.LENGTH_SHORT
                                ).show()
                            }
                        },
                        modifier = Modifier.size(44.dp)
                    ) {
                        Icon(
                            imageVector = YtmIcons.Mic24,
                            contentDescription = "Voice search",
                            tint = colors.labelSecondary,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }
            }

            if (isSearching) {
                Spacer(modifier = Modifier.height(6.dp))
                LinearProgressIndicator(
                    color = colors.accent,
                    trackColor = colors.surfaceElevated,
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(2.dp)
                        .clip(RoundedCornerShape(1.dp))
                )
            }
        }

        if (query.isBlank()) {
            // EXPLORE STATE
            val trendingTerms = preSearch?.trendingKeywords.orEmpty()
            val hasTermsItem = searchHistory.isNotEmpty() || trendingTerms.isNotEmpty()
            val hasReleasesItem = exploreAlbums.isNotEmpty()
            val moodRows = TIDAL_MOOD_GENRES.chunked(windowState.moodGridColumns)

            val newReleasesIdx = 1 + (if (hasTermsItem) 1 else 0)
            val moodsIdx = newReleasesIdx + (if (hasReleasesItem) 1 else 0)
            val chartsIdx = moodsIdx + 1 + moodRows.size + (if (exploreArtists.isNotEmpty()) 1 else 0)

            LazyColumn(
                state = exploreListState,
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = MaxContentWidthDp.dp),
                contentPadding = PaddingValues(bottom = bottomPadding + 28.dp)
            ) {
                // Quick Explore Anchors
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = horizontalGutter, vertical = 6.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        ExploreQuickNavButton(
                            label = "Releases",
                            icon = YtmIcons.Album24,
                            onClick = {
                                scope.launch {
                                    exploreListState.animateScrollToItem(newReleasesIdx.coerceAtLeast(0))
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        ExploreQuickNavButton(
                            label = "Charts",
                            icon = YtmIcons.Spark24,
                            onClick = {
                                scope.launch {
                                    if (activeExploreChartTracks.isEmpty()) {
                                        isChartLoading = true
                                        musicRepo.getTrending("vn").onSuccess { (t, a) ->
                                            if (t.isNotEmpty()) vnChartTracks = t
                                            if (a.isNotEmpty()) newReleaseAlbums = a
                                        }
                                        isChartLoading = false
                                    }
                                    exploreListState.animateScrollToItem(chartsIdx.coerceAtLeast(0))
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                        ExploreQuickNavButton(
                            label = "Genres",
                            icon = YtmIcons.Mix24,
                            onClick = {
                                scope.launch {
                                    exploreListState.animateScrollToItem(moodsIdx.coerceAtLeast(0))
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }

                // Recent Searches & Trending Keywords
                if (hasTermsItem) {
                    item {
                        Column(modifier = Modifier.padding(top = 8.dp, bottom = 12.dp)) {
                            if (searchHistory.isNotEmpty()) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = horizontalGutter, vertical = 4.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = "Recent Searches",
                                        style = AppleHeadline,
                                        color = colors.labelPrimary
                                    )
                                    Text(
                                        text = "Clear",
                                        style = AppleFootnote,
                                        fontWeight = FontWeight.SemiBold,
                                        color = colors.accent,
                                        modifier = Modifier
                                            .clip(RoundedCornerShape(6.dp))
                                            .clickable {
                                                searchHistory = emptyList()
                                                saveSearchHistory(historyPrefs, emptyList())
                                            }
                                            .padding(horizontal = 6.dp, vertical = 4.dp)
                                    )
                                }
                                LazyRow(
                                    contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 6.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    items(searchHistory) { term ->
                                        KeywordPill(
                                            text = term,
                                            isAccent = false,
                                            onClick = {
                                                query = term
                                                executeSearchNow(term)
                                            }
                                        )
                                    }
                                }
                            }

                            if (trendingTerms.isNotEmpty()) {
                                Text(
                                    text = "Trending Keywords",
                                    style = AppleHeadline,
                                    color = colors.labelPrimary,
                                    modifier = Modifier.padding(horizontal = horizontalGutter, vertical = 6.dp)
                                )
                                LazyRow(
                                    contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 2.dp),
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    items(trendingTerms) { kw ->
                                        KeywordPill(
                                            text = kw,
                                            isAccent = true,
                                            onClick = {
                                                query = kw
                                                executeSearchNow(kw)
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                // New Releases Horizontal Row
                if (hasReleasesItem) {
                    item {
                        Text(
                            text = "New Hi-Res Releases",
                            style = AppleTitle2,
                            color = colors.labelPrimary,
                            modifier = Modifier.padding(
                                horizontal = horizontalGutter,
                                vertical = 10.dp
                            )
                        )
                        val cardSize = (windowState.albumCardWidthDp - 4).dp
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            items(exploreAlbums, key = { "exp_alb_${it.id}_${it.title}" }) { album ->
                                Column(
                                    modifier = Modifier
                                        .width(cardSize)
                                        .clip(RoundedCornerShape(12.dp))
                                        .clickable { onAlbumClick(album) }
                                ) {
                                    Surface(
                                        modifier = Modifier.size(cardSize),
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
                                                QualityBadgePill(text = "MAX", isMax = true)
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

                // Apple Music Editorial Category Grid (Always even column counts: 2 on Phone/Foldable, 4 on Tablet/Desktop)
                item {
                    Text(
                        text = "Browse Categories",
                        style = AppleTitle2,
                        color = colors.labelPrimary,
                        modifier = Modifier.padding(
                            start = horizontalGutter,
                            end = horizontalGutter,
                            top = 24.dp,
                            bottom = 10.dp
                        )
                    )
                }

                items(moodRows) { rowItems ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = horizontalGutter, vertical = 5.dp),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        rowItems.forEach { tile ->
                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = colors.surfaceGrouped,
                                border = BorderStroke(0.5.dp, colors.separator),
                                modifier = Modifier
                                    .weight(1f)
                                    .height(76.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .clickable {
                                        query = tile.query
                                        executeSearchNow(tile.query)
                                    }
                            ) {
                                Box(
                                    modifier = Modifier
                                        .fillMaxSize()
                                        .background(
                                            Brush.horizontalGradient(
                                                colors = listOf(
                                                    tile.accentColor.copy(alpha = if (colors.isDark) 0.55f else 0.90f),
                                                    tile.accentColor.copy(alpha = if (colors.isDark) 0.25f else 0.72f)
                                                )
                                            )
                                        )
                                        .padding(horizontal = 14.dp, vertical = 10.dp)
                                ) {
                                    Column(
                                        modifier = Modifier.align(Alignment.BottomStart)
                                    ) {
                                        Text(
                                            text = tile.subtitle.uppercase(),
                                            fontSize = 11.sp,
                                            fontWeight = FontWeight.SemiBold,
                                            letterSpacing = 0.6.sp,
                                            color = Color.White.copy(alpha = 0.82f),
                                            maxLines = 1
                                        )
                                        Spacer(modifier = Modifier.height(2.dp))
                                        Text(
                                            text = tile.title,
                                            fontSize = 15.sp,
                                            fontWeight = FontWeight.Bold,
                                            color = Color.White,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                        repeat(windowState.moodGridColumns - rowItems.size) {
                            Spacer(modifier = Modifier.weight(1f))
                        }
                    }
                }

                // Featured Artists in Explore
                if (exploreArtists.isNotEmpty()) {
                    item {
                        Text(
                            text = "Top Artists",
                            style = AppleTitle2,
                            color = colors.labelPrimary,
                            modifier = Modifier.padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 24.dp,
                                bottom = 10.dp
                            )
                        )
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = horizontalGutter),
                            horizontalArrangement = Arrangement.spacedBy(16.dp)
                        ) {
                            items(exploreArtists, key = { "exp_art_${it.name}" }) { artist ->
                                Column(
                                    modifier = Modifier
                                        .width(96.dp)
                                        .clickable { onArtistClick(artist) },
                                    horizontalAlignment = Alignment.CenterHorizontally
                                ) {
                                    Box(
                                        modifier = Modifier
                                            .size(86.dp)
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
                                    Spacer(modifier = Modifier.height(6.dp))
                                    Text(
                                        text = artist.name,
                                        style = AppleFootnote,
                                        color = colors.labelPrimary,
                                        textAlign = TextAlign.Center,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                            }
                        }
                    }
                }

                // Top Charts Section in Explore
                item {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(
                                start = horizontalGutter,
                                end = horizontalGutter,
                                top = 26.dp,
                                bottom = 8.dp
                            ),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(
                                text = "TOP CHARTS",
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                letterSpacing = 0.8.sp,
                                color = colors.accent
                            )
                            Text(
                                text = when (exploreChartRegion) {
                                    "GLOBAL" -> "Global Top 50"
                                    "HIRES" -> "Hi-Res Trending"
                                    else -> "Vietnam Top 50"
                                },
                                style = AppleTitle2,
                                color = colors.labelPrimary
                            )
                        }
                        if (activeExploreChartTracks.isNotEmpty()) {
                            Surface(
                                shape = CircleShape,
                                color = colors.accent,
                                modifier = Modifier
                                    .defaultMinSize(minHeight = 36.dp)
                                    .clip(CircleShape)
                                    .clickable {
                                        activeExploreChartTracks.firstOrNull()?.let { first ->
                                            onTrackPlay(first, activeExploreChartTracks)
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

                    // Segmented Control for Explore Charts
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
                            listOf("VN" to "Vietnam", "GLOBAL" to "Global", "HIRES" to "Hi-Res MAX").forEach { (code, label) ->
                                val selected = exploreChartRegion == code
                                Surface(
                                    shape = RoundedCornerShape(9.dp),
                                    color = if (selected) colors.surfaceGrouped else Color.Transparent,
                                    border = if (selected) BorderStroke(0.5.dp, colors.separator) else null,
                                    modifier = Modifier
                                        .weight(1f)
                                        .defaultMinSize(minHeight = 34.dp)
                                        .clip(RoundedCornerShape(9.dp))
                                        .clickable {
                                            exploreChartRegion = code
                                            scope.launch {
                                                isChartLoading = true
                                                musicRepo.getTrending(code.lowercase()).onSuccess { (t, a) ->
                                                    if (code == "GLOBAL") {
                                                        if (t.isNotEmpty()) globalChartTracks = t
                                                        if (a.isNotEmpty()) globalReleaseAlbums = a
                                                    } else {
                                                        if (t.isNotEmpty()) vnChartTracks = t
                                                        if (a.isNotEmpty()) newReleaseAlbums = a
                                                    }
                                                }
                                                isChartLoading = false
                                            }
                                        }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.Center,
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 6.dp)
                                    ) {
                                        Text(
                                            text = label,
                                            fontSize = 13.sp,
                                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Medium,
                                            color = if (selected) colors.labelPrimary else colors.labelSecondary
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
                        Spacer(modifier = Modifier.height(6.dp))
                    }
                }

                if (activeExploreChartTracks.isNotEmpty()) {
                    AdaptiveTrackGridItems(
                        tracks = activeExploreChartTracks.take(25),
                        columns = windowState.libraryGridColumns,
                        likedIds = likedIds,
                        horizontalGutter = horizontalGutter,
                        ranked = true,
                        keyPrefix = "exp_${exploreChartRegion}",
                        onTrackClick = { t -> onTrackPlay(t, activeExploreChartTracks) }
                    )
                }
            }
        } else {
            // ACTIVE SEARCH RESULTS STATE
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .widthIn(max = MaxContentWidthDp.dp)
            ) {
                LazyRow(
                    contentPadding = PaddingValues(horizontal = horizontalGutter, vertical = 6.dp),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    items(SearchTab.entries) { tab ->
                        val active = activeTab == tab
                        Surface(
                            shape = CircleShape,
                            color = if (active) colors.labelPrimary else colors.surfaceGrouped,
                            border = if (!active) BorderStroke(0.5.dp, colors.separator) else null,
                            modifier = Modifier
                                .height(36.dp)
                                .clip(CircleShape)
                                .clickable { activeTab = tab }
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(horizontal = 14.dp)
                            ) {
                                Text(
                                    text = tab.label,
                                    fontSize = 13.sp,
                                    fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                    color = if (active) colors.canvasPrimary else colors.labelPrimary
                                )
                            }
                        }
                    }
                }

                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    contentPadding = PaddingValues(bottom = bottomPadding + 28.dp)
                ) {
                    val showArtists = (activeTab == SearchTab.ALL || activeTab == SearchTab.ARTISTS) &&
                        searchResult.artists.isNotEmpty()
                    if (showArtists) {
                        item {
                            Text(
                                text = "Artists",
                                style = AppleTitle3,
                                color = colors.labelPrimary,
                                modifier = Modifier.padding(horizontal = horizontalGutter, vertical = 10.dp)
                            )
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = horizontalGutter),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(searchResult.artists) { artist ->
                                    AppleGroupedCard(
                                        modifier = Modifier
                                            .width(210.dp)
                                            .clip(RoundedCornerShape(16.dp))
                                            .clickable { onArtistClick(artist) }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(10.dp),
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            AsyncImage(
                                                model = RetrofitClient.resolveCoverUrl(artist.displayPhoto),
                                                contentDescription = artist.name,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier
                                                    .size(48.dp)
                                                    .clip(CircleShape)
                                                    .background(colors.surfaceElevated)
                                            )
                                            Spacer(modifier = Modifier.width(12.dp))
                                            Column {
                                                Text(
                                                    text = artist.name,
                                                    style = AppleHeadline.copy(fontSize = 15.sp),
                                                    color = colors.labelPrimary,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                                Text(
                                                    text = artist.displayFollowers,
                                                    style = AppleCaption1,
                                                    color = colors.accent,
                                                    maxLines = 1,
                                                    overflow = TextOverflow.Ellipsis
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }

                    val showAlbums = (activeTab == SearchTab.ALL || activeTab == SearchTab.ALBUMS) &&
                        searchResult.albums.isNotEmpty()
                    if (showAlbums) {
                        item {
                            Text(
                                text = "Albums",
                                style = AppleTitle3,
                                color = colors.labelPrimary,
                                modifier = Modifier.padding(
                                    start = horizontalGutter,
                                    end = horizontalGutter,
                                    top = 18.dp,
                                    bottom = 8.dp
                                )
                            )
                            LazyRow(
                                contentPadding = PaddingValues(horizontal = horizontalGutter),
                                horizontalArrangement = Arrangement.spacedBy(12.dp)
                            ) {
                                items(searchResult.albums) { album ->
                                    Column(
                                        modifier = Modifier
                                            .width(142.dp)
                                            .clip(RoundedCornerShape(12.dp))
                                            .clickable { onAlbumClick(album) }
                                    ) {
                                        Surface(
                                            modifier = Modifier.size(142.dp),
                                            shape = RoundedCornerShape(12.dp),
                                            color = colors.surfaceGrouped,
                                            border = BorderStroke(0.5.dp, colors.separator)
                                        ) {
                                            AsyncImage(
                                                model = RetrofitClient.resolveCoverUrl(album.coverUrl),
                                                contentDescription = album.title,
                                                contentScale = ContentScale.Crop,
                                                modifier = Modifier.fillMaxSize()
                                            )
                                        }
                                        Spacer(modifier = Modifier.height(6.dp))
                                        Text(
                                            text = album.title,
                                            style = AppleHeadline.copy(fontSize = 14.sp),
                                            color = colors.labelPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = album.artist,
                                            style = AppleCaption1,
                                            color = colors.labelSecondary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                        }
                    }

                    if (displaySongs.isNotEmpty()) {
                        item {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(
                                        start = horizontalGutter,
                                        end = horizontalGutter,
                                        top = 20.dp,
                                        bottom = 8.dp
                                    ),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = "Songs (${displaySongs.size})",
                                    style = AppleTitle3,
                                    color = colors.labelPrimary
                                )
                                Text(
                                    text = "Play All",
                                    style = AppleSubhead,
                                    fontWeight = FontWeight.SemiBold,
                                    color = colors.accent,
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(6.dp))
                                        .clickable {
                                            displaySongs.firstOrNull()?.let { first ->
                                                onTrackPlay(first, displaySongs)
                                            }
                                        }
                                        .padding(horizontal = 6.dp, vertical = 4.dp)
                                )
                            }
                        }

                        AdaptiveTrackGridItems(
                            tracks = displaySongs,
                            columns = windowState.libraryGridColumns,
                            likedIds = likedIds,
                            horizontalGutter = horizontalGutter,
                            onTrackClick = { t -> onTrackPlay(t, displaySongs) }
                        )
                    } else if (hasSearched && !isSearching && !showAlbums && !showArtists) {
                        item {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(vertical = 64.dp, horizontal = 24.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(
                                    imageVector = YtmIcons.SearchOutline,
                                    contentDescription = null,
                                    tint = colors.labelTertiary,
                                    modifier = Modifier.size(44.dp)
                                )
                                Spacer(modifier = Modifier.height(12.dp))
                                Text(
                                    text = "No results for \"$query\"",
                                    style = AppleHeadline,
                                    color = colors.labelPrimary,
                                    textAlign = TextAlign.Center
                                )
                                Text(
                                    text = "Try switching filter tabs or searching artist or album names.",
                                    style = AppleSubhead,
                                    color = colors.labelSecondary,
                                    textAlign = TextAlign.Center,
                                    modifier = Modifier.padding(top = 4.dp)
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
private fun ExploreQuickNavButton(
    label: String,
    icon: ImageVector,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    AppleGroupedCard(
        shape = RoundedCornerShape(14.dp),
        modifier = modifier
            .height(50.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() }
    ) {
        Row(
            modifier = Modifier
                .fillMaxSize()
                .padding(horizontal = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.Center
        ) {
            Icon(
                imageVector = icon,
                contentDescription = label,
                tint = colors.accent,
                modifier = Modifier.size(18.dp)
            )
            Spacer(modifier = Modifier.width(6.dp))
            Text(
                text = label,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.labelPrimary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun KeywordPill(
    text: String,
    isAccent: Boolean,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Surface(
        shape = CircleShape,
        color = if (isAccent) colors.accentSoft else colors.surfaceGrouped,
        border = BorderStroke(
            0.5.dp,
            if (isAccent) colors.accent.copy(alpha = 0.45f) else colors.separator
        ),
        modifier = Modifier
            .defaultMinSize(minHeight = 36.dp)
            .clip(CircleShape)
            .clickable { onClick() }
    ) {
        Box(
            contentAlignment = Alignment.Center,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 7.dp)
        ) {
            Text(
                text = text,
                fontSize = 13.sp,
                fontWeight = FontWeight.Medium,
                color = if (isAccent) colors.accent else colors.labelPrimary,
                maxLines = 1
            )
        }
    }
}

private fun androidx.compose.foundation.lazy.LazyListScope.AdaptiveTrackGridItems(
    tracks: List<Track>,
    columns: Int,
    likedIds: Set<String>,
    horizontalGutter: Dp,
    ranked: Boolean = false,
    keyPrefix: String = "sr",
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
                    rankNumber = if (ranked) idx + 1 else null,
                    isLiked = likedIds.contains(track.id),
                    onTrackClick = { onTrackClick(track) },
                    queue = tracks,
                    showDivider = !isLast,
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 7.dp)
                )
            }
        }
    } else {
        val paired = tracks.chunked(2)
        items(paired.size, key = { r -> "${keyPrefix}_g_${r}_${paired[r].first().id}" }) { rowIdx ->
            val pair = paired[rowIdx]
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = horizontalGutter, vertical = 4.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                pair.forEachIndexed { colIdx, track ->
                    val rank = rowIdx * 2 + colIdx + 1
                    AppleGroupedCard(
                        modifier = Modifier.weight(1f),
                        shape = RoundedCornerShape(14.dp)
                    ) {
                        TrackListItem(
                            track = track,
                            rankNumber = if (ranked) rank else null,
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

private fun TidalSearchItem.toTrack(): Track {
    val resolvedFormat = format?.takeIf { it.isNotBlank() } ?: if (hires) "FLAC" else "AAC"
    val resolvedBitDepth = bitDepth ?: if (resolvedFormat.equals("FLAC", ignoreCase = true)) {
        if (hires) 24 else 16
    } else 16
    val resolvedSampleRate = sampleRate?.toInt() ?: if (hires) 96000 else 44100
    return Track(
        id = id.ifBlank { "${artist}-${title}".hashCode().toString() },
        title = title,
        artist = artist,
        album = album,
        duration = duration,
        coverUrl = RetrofitClient.resolveCoverUrl(coverUrl),
        url = "",
        previewUrl = previewUrl?.let { RetrofitClient.resolveCoverUrl(it) },
        streamId = streamId,
        source = source,
        hires = hires,
        bitDepth = resolvedBitDepth,
        sampleRate = resolvedSampleRate,
        bitrate = bitrate,
        format = resolvedFormat.uppercase(),
        drScore = drScore,
        codec = resolvedFormat.uppercase()
    )
}

private fun readSearchHistory(prefs: android.content.SharedPreferences): List<String> {
    val raw = prefs.getString("queries_json", null) ?: return emptyList()
    return runCatching {
        val arr = JSONArray(raw)
        List(arr.length()) { idx -> arr.optString(idx) }.filter { it.isNotBlank() }
    }.getOrDefault(emptyList())
}

private fun saveSearchHistory(prefs: android.content.SharedPreferences, items: List<String>) {
    val arr = JSONArray()
    items.forEach { arr.put(it) }
    prefs.edit().putString("queries_json", arr.toString()).apply()
}
