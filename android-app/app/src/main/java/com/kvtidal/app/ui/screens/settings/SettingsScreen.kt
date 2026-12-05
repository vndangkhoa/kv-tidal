package com.kvtidal.app.ui.screens.settings

import android.content.Intent
import android.net.Uri
import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kvtidal.app.data.api.RetrofitClient
import com.kvtidal.app.data.model.TidalSettingsResponse
import com.kvtidal.app.data.repository.AuthRepository
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.data.update.AppUpdateInfo
import com.kvtidal.app.data.update.UpdateChecker
import com.kvtidal.app.player.AudioCacheManager
import com.kvtidal.app.player.AudioOutputManager
import com.kvtidal.app.player.OutputTerminal
import com.kvtidal.app.player.PlayerManager
import com.kvtidal.app.ui.adaptive.LocalWindowState
import com.kvtidal.app.ui.adaptive.MaxContentWidthDp
import com.kvtidal.app.ui.components.AppleGroupedCard
import com.kvtidal.app.ui.components.AppleHairlineDivider
import com.kvtidal.app.ui.components.AppleLargeHeader
import com.kvtidal.app.ui.components.OutputDeviceSheet
import com.kvtidal.app.ui.components.QualityBadgePill
import com.kvtidal.app.ui.components.YtmIcons
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.launch
import java.util.Locale

private data class QualityModeOption(
    val id: String,
    val title: String,
    val subtitle: String,
    val isMax: Boolean
)

private val QUALITY_OPTIONS = listOf(
    QualityModeOption(
        id = "HI_RES_LOSSLESS",
        title = "Hi-Res Lossless (MAX)",
        subtitle = "Up to 24-bit / 192kHz FLAC & DSD passthrough",
        isMax = true
    ),
    QualityModeOption(
        id = "LOSSLESS",
        title = "Lossless CD Quality",
        subtitle = "16-bit / 44.1kHz uncompressed FLAC",
        isMax = false
    ),
    QualityModeOption(
        id = "OPUS",
        title = "Low Bandwidth (OPUS)",
        subtitle = "Data saver transcode via KV Tidal backend",
        isMax = false
    )
)

@Composable
fun SettingsScreen(
    musicRepo: MusicRepository,
    authRepo: AuthRepository,
    onBack: () -> Unit,
    bottomPadding: Dp = 0.dp
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val windowState = LocalWindowState.current
    val colors = AppleTheme.colors

    val isServerOnline by authRepo.isServerOnline.collectAsState()
    val latencyMs by authRepo.serverLatencyMs.collectAsState()
    val librarySummary by authRepo.librarySummary.collectAsState()
    val totalDownloadBytes by PlayerManager.totalDownloadBytes.collectAsState()
    val selectedTerminal by AudioOutputManager.selectedTerminal.collectAsState()
    val bitPerfectEnabled by AudioOutputManager.bitPerfectEnabled.collectAsState()
    val isBtSafe by AudioOutputManager.isBluetoothSafePcmActive.collectAsState()
    val activeHardwareSummary by AudioOutputManager.activeHardwareSummary.collectAsState()

    var serverUrlInput by remember { mutableStateOf(RetrofitClient.getBaseUrl()) }
    var isTestingHost by remember { mutableStateOf(false) }

    var selectedQuality by remember { mutableStateOf(RetrofitClient.getStreamQualityMode()) }
    var audioCacheBytes by remember { mutableLongStateOf(AudioCacheManager.getCacheSizeBytes(context)) }
    var showOutputSheet by remember { mutableStateOf(false) }

    var serverSettings by remember { mutableStateOf<TidalSettingsResponse?>(null) }
    var tidalTokenInput by remember { mutableStateOf("") }
    var engineStatusMsg by remember { mutableStateOf<String?>(null) }
    var isTestingEngines by remember { mutableStateOf(false) }

    var isCheckingUpdate by remember { mutableStateOf(false) }
    var updateInfo by remember { mutableStateOf<AppUpdateInfo?>(null) }
    var updateStatusText by remember { mutableStateOf<String?>(null) }
    var showClearDataDialog by remember { mutableStateOf(false) }

    LaunchedEffect(selectedQuality, bitPerfectEnabled) {
        if (bitPerfectEnabled && selectedQuality != "HI_RES_LOSSLESS") {
            selectedQuality = "HI_RES_LOSSLESS"
        }
    }

    val currentVersionName = remember(context) {
        runCatching {
            @Suppress("DEPRECATION")
            context.packageManager.getPackageInfo(context.packageName, 0).versionName ?: "1.1.0"
        }.getOrDefault("1.1.0")
    }

    LaunchedEffect(Unit) {
        AudioOutputManager.init(context)
        musicRepo.getSettings().onSuccess { serverSettings = it }
    }

    val horizontalGutter = windowState.horizontalGutterDp.dp

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(colors.canvasPrimary)
            .then(if (windowState.useDesktopTopTransport) Modifier else Modifier.statusBarsPadding()),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        // Apple Large Title Header
        AppleLargeHeader(
            title = "Settings",
            subtitle = if (isServerOnline) "NAS Connected" else "Server Offline",
            statusDotColor = if (isServerOnline) colors.signalGreen else colors.destructive,
            trailing = {
                QualityBadgePill(text = "v$currentVersionName", isMax = true)
            },
            modifier = Modifier
                .fillMaxWidth()
                .widthIn(max = MaxContentWidthDp.dp)
                .padding(horizontal = horizontalGutter, vertical = 12.dp)
        )

        val serverCard: @Composable () -> Unit = {
            AppleSettingsSection(
                header = "NAS SERVER HOST",
                badgeText = if (isServerOnline) "ONLINE ${latencyMs ?: 0}ms" else "OFFLINE",
                badgeAccent = if (isServerOnline) colors.signalGreen else colors.destructive
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Point to your Synology NAS Reverse Proxy or LAN IP (port 26784).",
                        style = AppleFootnote,
                        color = colors.labelSecondary
                    )
                    Spacer(modifier = Modifier.height(10.dp))

                    OutlinedTextField(
                        value = serverUrlInput,
                        onValueChange = { serverUrlInput = it },
                        singleLine = true,
                        label = { Text("Server URL", color = colors.labelSecondary) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = colors.accent,
                            unfocusedBorderColor = colors.separator,
                            focusedTextColor = colors.labelPrimary,
                            unfocusedTextColor = colors.labelPrimary,
                            cursorColor = colors.accent
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        PresetHostButton(
                            label = "Public HTTPS",
                            onClick = { serverUrlInput = RetrofitClient.DEFAULT_BASE_URL },
                            modifier = Modifier.weight(1f)
                        )
                        PresetHostButton(
                            label = "Synology LAN",
                            onClick = { serverUrlInput = "http://192.168.1.10:26784" },
                            modifier = Modifier.weight(1f)
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Button(
                        onClick = {
                            if (isTestingHost) return@Button
                            scope.launch {
                                isTestingHost = true
                                RetrofitClient.setBaseUrl(serverUrlInput)
                                serverUrlInput = RetrofitClient.getBaseUrl()
                                val res = authRepo.refreshServerStatus()
                                musicRepo.getSettings().onSuccess { serverSettings = it }
                                if (res.isSuccess) {
                                    Toast.makeText(
                                        context,
                                        "Connected (${authRepo.serverLatencyMs.value ?: 0}ms)",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                } else {
                                    Toast.makeText(
                                        context,
                                        "Unreachable: ${res.exceptionOrNull()?.message ?: "timeout"}",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                                isTestingHost = false
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.accent,
                            contentColor = colors.onAccent
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        if (isTestingHost) {
                            CircularProgressIndicator(
                                color = colors.onAccent,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                        } else {
                            Text("Save & Test Connection", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        }
                    }

                    librarySummary?.let { sum ->
                        Spacer(modifier = Modifier.height(10.dp))
                        Text(
                            text = "Vault: ${sum.totalTracks} tracks • ${sum.totalHires} Hi-Res • User: ${sum.subsonicUser}",
                            style = AppleCaption1,
                            color = colors.accent
                        )
                    }
                }
            }
        }

        val audioCard: @Composable () -> Unit = {
            AppleSettingsSection(
                header = "STREAMING QUALITY & CACHE",
                badgeText = if (selectedQuality == "HI_RES_LOSSLESS") "MAX 24-BIT" else selectedQuality,
                badgeAccent = if (selectedQuality == "HI_RES_LOSSLESS") colors.hiResGold else colors.accent
            ) {
                Column {
                    QUALITY_OPTIONS.forEachIndexed { idx, opt ->
                        val chosen = selectedQuality == opt.id
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .defaultMinSize(minHeight = 56.dp)
                                .clickable {
                                    selectedQuality = opt.id
                                    RetrofitClient.setStreamQualityMode(opt.id)
                                    Toast.makeText(
                                        context,
                                        "Streaming quality: ${opt.title}",
                                        Toast.LENGTH_SHORT
                                    ).show()
                                }
                                .padding(horizontal = 16.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                                ) {
                                    Text(
                                        text = opt.title,
                                        style = AppleHeadline.copy(fontSize = 15.sp),
                                        color = colors.labelPrimary
                                    )
                                    if (opt.isMax) {
                                        QualityBadgePill(text = "MAX", isMax = true)
                                    }
                                }
                                Text(
                                    text = opt.subtitle,
                                    style = AppleFootnote,
                                    color = colors.labelSecondary
                                )
                            }
                            if (chosen) {
                                Icon(
                                    imageVector = YtmIcons.CheckCircle24,
                                    contentDescription = "Selected",
                                    tint = colors.accent,
                                    modifier = Modifier.size(22.dp)
                                )
                            }
                        }
                        if (idx < QUALITY_OPTIONS.lastIndex) {
                            AppleHairlineDivider(startIndent = 16.dp)
                        }
                    }

                    AppleHairlineDivider()

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Streaming Cache",
                                style = AppleHeadline.copy(fontSize = 15.sp),
                                color = colors.labelPrimary
                            )
                            Text(
                                text = "${formatMbSize(audioCacheBytes)} / 250 MB • Offline: ${formatMbSize(totalDownloadBytes)}",
                                style = AppleCaption1,
                                color = colors.labelSecondary
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                AudioCacheManager.clearCache(context)
                                audioCacheBytes = AudioCacheManager.getCacheSizeBytes(context)
                                Toast.makeText(context, "Streaming cache cleared", Toast.LENGTH_SHORT).show()
                            },
                            border = BorderStroke(0.75.dp, colors.separator),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Text("Clear", color = colors.labelPrimary, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }

        val engineCard: @Composable () -> Unit = {
            AppleSettingsSection(
                header = "SERVER ENGINES",
                badgeText = if (serverSettings?.tidalHasToken == true) "TOKEN READY" else "SERVER CFG",
                badgeAccent = if (serverSettings?.tidalHasToken == true) colors.signalGreen else colors.hiResGold
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    val cfg = serverSettings
                    Text(
                        text = buildString {
                            append("TIDAL Token: ")
                            append(
                                if (cfg?.tidalHasToken == true) {
                                    cfg.tidalTokenMasked ?: "Configured"
                                } else "Not configured on server"
                            )
                            append("\nSoulseek (slskd): ")
                            append(if (cfg?.soulseekEnabled == true) "Enabled" else "Disabled")
                            append(" • Quality: ${cfg?.tidalQuality ?: "HI_RES_LOSSLESS"}")
                        },
                        style = AppleFootnote,
                        color = colors.labelSecondary,
                        lineHeight = 19.sp
                    )

                    Spacer(modifier = Modifier.height(12.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                if (isTestingEngines) return@OutlinedButton
                                scope.launch {
                                    isTestingEngines = true
                                    val res = musicRepo.testTidalToken()
                                    engineStatusMsg = res.fold(
                                        onSuccess = { "TIDAL: ${it.message}" },
                                        onFailure = { "TIDAL error: ${it.message}" }
                                    )
                                    isTestingEngines = false
                                }
                            },
                            border = BorderStroke(0.75.dp, colors.separator),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                        ) {
                            Text("Test TIDAL", color = colors.labelPrimary, fontSize = 13.sp)
                        }

                        OutlinedButton(
                            onClick = {
                                if (isTestingEngines) return@OutlinedButton
                                scope.launch {
                                    isTestingEngines = true
                                    val res = musicRepo.testSoulseek()
                                    engineStatusMsg = res.fold(
                                        onSuccess = { "Soulseek: ${it.message}" },
                                        onFailure = { "Soulseek error: ${it.message}" }
                                    )
                                    isTestingEngines = false
                                }
                            },
                            border = BorderStroke(0.75.dp, colors.separator),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                        ) {
                            Text("Test Soulseek", color = colors.labelPrimary, fontSize = 13.sp)
                        }
                    }

                    if (!engineStatusMsg.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = engineStatusMsg!!,
                            style = AppleCaption1,
                            color = colors.accent
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    OutlinedTextField(
                        value = tidalTokenInput,
                        onValueChange = { tidalTokenInput = it },
                        singleLine = true,
                        label = { Text("Update Server TIDAL Token", color = colors.labelSecondary) },
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = colors.accent,
                            unfocusedBorderColor = colors.separator,
                            focusedTextColor = colors.labelPrimary,
                            unfocusedTextColor = colors.labelPrimary,
                            cursorColor = colors.accent
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )
                    Spacer(modifier = Modifier.height(10.dp))
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = colors.surfaceElevated,
                        border = BorderStroke(0.5.dp, colors.separator),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(44.dp)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable {
                                scope.launch {
                                    val tok = tidalTokenInput.trim().takeIf { it.isNotEmpty() }
                                    val res = musicRepo.updateSettings(token = tok, quality = selectedQuality)
                                    if (res.isSuccess) {
                                        tidalTokenInput = ""
                                        musicRepo.getSettings().onSuccess { serverSettings = it }
                                        Toast.makeText(context, "Server settings updated", Toast.LENGTH_SHORT).show()
                                    } else {
                                        Toast.makeText(
                                            context,
                                            "Update failed: ${res.exceptionOrNull()?.message ?: "error"}",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                    }
                                }
                            }
                    ) {
                        Box(contentAlignment = Alignment.Center, modifier = Modifier.fillMaxSize()) {
                            Text(
                                text = "Push Quality / Token to Server",
                                fontSize = 14.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = colors.labelPrimary
                            )
                        }
                    }
                }
            }
        }

        val updatesCard: @Composable () -> Unit = {
            AppleSettingsSection(
                header = "ADAPTIVE LAYOUT & UPDATES",
                badgeText = "${windowState.widthClass.name.uppercase()} • ${windowState.foldPosture.name.uppercase()}",
                badgeAccent = colors.accent
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Text(
                        text = "Viewport: ${windowState.widthDp}x${windowState.heightDp}dp • Navigation: ${when {
                            windowState.useDesktopTopTransport -> "Sidebar + Top Transport"
                            windowState.useConvertibleSidebar -> "Convertible Sidebar"
                            windowState.useCompactRail -> "Foldable Rail"
                            else -> "Floating Tab Capsule"
                        }}",
                        style = AppleFootnote,
                        color = colors.labelSecondary
                    )
                    Spacer(modifier = Modifier.height(12.dp))

                    Button(
                        onClick = {
                            if (isCheckingUpdate) return@Button
                            scope.launch {
                                isCheckingUpdate = true
                                val info = UpdateChecker.fetchLatest()
                                updateInfo = info
                                updateStatusText = when {
                                    info == null -> "Could not reach update mirrors — direct APK available at syno.vndns.net"
                                    UpdateChecker.isNewer(info.tag, currentVersionName) ->
                                        "Update available: ${info.tag} (${info.name})"
                                    else -> "You are on the latest version (v$currentVersionName)"
                                }
                                isCheckingUpdate = false
                            }
                        },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.accent,
                            contentColor = colors.onAccent
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        if (isCheckingUpdate) {
                            CircularProgressIndicator(
                                color = colors.onAccent,
                                strokeWidth = 2.dp,
                                modifier = Modifier.size(18.dp)
                            )
                        } else {
                            Text("Check for App Updates", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                        }
                    }

                    if (!updateStatusText.isNullOrBlank()) {
                        Spacer(modifier = Modifier.height(8.dp))
                        Text(
                            text = updateStatusText!!,
                            style = AppleCaption1,
                            color = colors.accent
                        )
                    }

                    Spacer(modifier = Modifier.height(10.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedButton(
                            onClick = {
                                val target = updateInfo?.apkUrl ?: "https://syno.vndns.net/kvtidal-release.apk"
                                runCatching {
                                    context.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target)))
                                }
                            },
                            border = BorderStroke(0.75.dp, colors.separator),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                        ) {
                            Text("Download APK", color = colors.labelPrimary, fontSize = 13.sp)
                        }
                        OutlinedButton(
                            onClick = { showClearDataDialog = true },
                            border = BorderStroke(0.75.dp, colors.destructive.copy(alpha = 0.45f)),
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier
                                .weight(1f)
                                .height(42.dp)
                        ) {
                            Text("Reset History", color = colors.destructive, fontSize = 13.sp)
                        }
                    }
                }
            }
        }

        val outputCard: @Composable () -> Unit = {
            AppleSettingsSection(
                header = "AUDIO OUTPUT & BIT-PERFECT DAC",
                badgeText = when {
                    isBtSafe -> "BT SAFE PCM"
                    bitPerfectEnabled -> "${selectedTerminal.shortBadge} • FLOAT"
                    else -> selectedTerminal.shortBadge
                },
                badgeAccent = when {
                    isBtSafe -> colors.hiResGold
                    bitPerfectEnabled -> colors.signalGreen
                    else -> colors.accent
                }
            ) {
                Column(modifier = Modifier.padding(16.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Bit-Perfect Direct PCM",
                                style = AppleHeadline.copy(fontSize = 15.sp),
                                color = colors.labelPrimary
                            )
                            Text(
                                text = activeHardwareSummary,
                                style = AppleCaption1,
                                color = if (isBtSafe) colors.hiResGold else colors.accent,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                        Spacer(modifier = Modifier.width(8.dp))
                        Switch(
                            checked = bitPerfectEnabled,
                            onCheckedChange = { enabled ->
                                AudioOutputManager.setBitPerfectEnabled(enabled)
                                if (enabled) selectedQuality = "HI_RES_LOSSLESS"
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.onAccent,
                                checkedTrackColor = colors.signalGreen
                            )
                        )
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    val terminalRows = OutputTerminal.entries.chunked(2)
                    terminalRows.forEach { pair ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 3.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            pair.forEach { terminal ->
                                val active = selectedTerminal == terminal
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (active) colors.accentSoft else colors.surfaceElevated,
                                    border = BorderStroke(
                                        0.6.dp,
                                        if (active) colors.accent else colors.separator
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .defaultMinSize(minHeight = 40.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .clickable {
                                            AudioOutputManager.selectTerminal(terminal)
                                            Toast.makeText(
                                                context,
                                                "Output stage: ${terminal.title}",
                                                Toast.LENGTH_SHORT
                                            ).show()
                                        }
                                ) {
                                    Box(
                                        contentAlignment = Alignment.CenterStart,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp)
                                    ) {
                                        Text(
                                            text = terminal.shortBadge,
                                            fontSize = 13.sp,
                                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium,
                                            color = if (active) colors.accent else colors.labelPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                    }
                                }
                            }
                            if (pair.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }

                    Spacer(modifier = Modifier.height(12.dp))
                    Button(
                        onClick = { showOutputSheet = true },
                        colors = ButtonDefaults.buttonColors(
                            containerColor = colors.accent,
                            contentColor = colors.onAccent
                        ),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(46.dp)
                    ) {
                        Text("Hardware DAC & Gain Inspector", fontWeight = FontWeight.Bold, fontSize = 14.sp)
                    }
                }
            }
        }

        LazyColumn(
            modifier = Modifier
                .fillMaxSize()
                .widthIn(max = MaxContentWidthDp.dp),
            contentPadding = PaddingValues(
                start = horizontalGutter,
                end = horizontalGutter,
                top = 8.dp,
                bottom = bottomPadding + 28.dp
            ),
            verticalArrangement = Arrangement.spacedBy(18.dp)
        ) {
            if (windowState.isWide) {
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Box(modifier = Modifier.weight(1f)) { outputCard() }
                        Box(modifier = Modifier.weight(1f)) { audioCard() }
                    }
                }
                item {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        Box(modifier = Modifier.weight(1f)) { serverCard() }
                        Box(modifier = Modifier.weight(1f)) { engineCard() }
                    }
                }
                item { updatesCard() }
            } else {
                item { outputCard() }
                item { audioCard() }
                item { serverCard() }
                item { engineCard() }
                item { updatesCard() }
            }
        }
    }

    if (showOutputSheet) {
        OutputDeviceSheet(
            musicRepo = musicRepo,
            onDismiss = { showOutputSheet = false }
        )
    }

    if (showClearDataDialog) {
        AlertDialog(
            onDismissRequest = { showClearDataDialog = false },
            containerColor = colors.surfaceGrouped,
            titleContentColor = colors.labelPrimary,
            textContentColor = colors.labelSecondary,
            title = { Text("Reset Local History & Likes?") },
            text = { Text("Clears liked track IDs, playback queue, and recently played history on this device. Offline downloaded files are preserved.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        PlayerManager.clearAllUserData()
                        showClearDataDialog = false
                        Toast.makeText(context, "Local player data cleared", Toast.LENGTH_SHORT).show()
                    }
                ) {
                    Text("Reset", color = colors.destructive, fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showClearDataDialog = false }) {
                    Text("Cancel", color = colors.labelPrimary)
                }
            }
        )
    }
}

@Composable
private fun AppleSettingsSection(
    header: String,
    badgeText: String,
    badgeAccent: Color,
    content: @Composable ColumnScope.() -> Unit
) {
    val colors = AppleTheme.colors
    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 6.dp, vertical = 6.dp),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = header,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                letterSpacing = 0.6.sp,
                color = colors.labelSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f)
            )
            Surface(
                shape = CircleShape,
                color = badgeAccent.copy(alpha = 0.14f),
                border = BorderStroke(0.5.dp, badgeAccent.copy(alpha = 0.45f))
            ) {
                Text(
                    text = badgeText,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = badgeAccent,
                    maxLines = 1,
                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                )
            }
        }
        AppleGroupedCard(modifier = Modifier.fillMaxWidth(), content = content)
    }
}

@Composable
private fun PresetHostButton(
    label: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    OutlinedButton(
        onClick = onClick,
        border = BorderStroke(0.75.dp, colors.separator),
        shape = RoundedCornerShape(10.dp),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 8.dp),
        modifier = modifier.defaultMinSize(minHeight = 40.dp)
    ) {
        Text(
            text = label,
            fontSize = 13.sp,
            fontWeight = FontWeight.Medium,
            color = colors.labelPrimary,
            maxLines = 1
        )
    }
}

private fun formatMbSize(bytes: Long): String {
    if (bytes <= 0L) return "0.0 MB"
    return String.format(Locale.US, "%.1f MB", bytes / (1024.0 * 1024.0))
}
