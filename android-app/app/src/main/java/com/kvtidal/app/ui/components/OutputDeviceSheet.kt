package com.kvtidal.app.ui.components

import android.widget.Toast
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kvtidal.app.data.model.TidalServerAudioDevice
import com.kvtidal.app.data.repository.MusicRepository
import com.kvtidal.app.player.AudioOutputManager
import com.kvtidal.app.player.DetectedAudioSink
import com.kvtidal.app.player.GainStage
import com.kvtidal.app.player.OutputTerminal
import com.kvtidal.app.ui.theme.*
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun OutputDeviceSheet(
    musicRepo: MusicRepository? = null,
    onDismiss: () -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val colors = AppleTheme.colors

    val selectedTerminal by AudioOutputManager.selectedTerminal.collectAsState()
    val effectiveTerminal by AudioOutputManager.effectiveTerminal.collectAsState()
    val bitPerfectEnabled by AudioOutputManager.bitPerfectEnabled.collectAsState()
    val isBluetoothSafeActive by AudioOutputManager.isBluetoothSafePcmActive.collectAsState()
    val selectedGain by AudioOutputManager.selectedGain.collectAsState()
    val detectedSinks by AudioOutputManager.detectedHardwareDevices.collectAsState()
    val activeSummary by AudioOutputManager.activeHardwareSummary.collectAsState()
    val selectedServerDeviceId by AudioOutputManager.selectedServerDeviceId.collectAsState()

    var serverDevices by remember { mutableStateOf<List<TidalServerAudioDevice>>(emptyList()) }
    var isLoadingServer by remember { mutableStateOf(musicRepo != null) }

    LaunchedEffect(musicRepo) {
        AudioOutputManager.init(context)
        AudioOutputManager.refreshHardwareDevices()
        if (musicRepo != null) {
            isLoadingServer = true
            musicRepo.getServerAudioDevices().onSuccess { resp ->
                serverDevices = resp.devices
                AudioOutputManager.setServerDeviceId(resp.activeDeviceId)
            }
            isLoadingServer = false
        }
    }

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        containerColor = colors.surfaceGrouped,
        contentColor = colors.labelPrimary,
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        dragHandle = { AppleSheetGrabber() },
        sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    ) {
        LazyColumn(
            modifier = Modifier
                .fillMaxWidth()
                .navigationBarsPadding(),
            contentPadding = PaddingValues(start = 18.dp, end = 18.dp, bottom = 28.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            // Apple Modal Sheet Navigation Header
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    TextButton(onClick = { AudioOutputManager.refreshHardwareDevices() }) {
                        Text("Scan", color = colors.accent, fontSize = 15.sp, fontWeight = FontWeight.Medium)
                    }

                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .padding(horizontal = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Text(
                            text = "Audio Output & DAC",
                            style = AppleTitle3,
                            color = colors.labelPrimary,
                            maxLines = 1
                        )
                        Text(
                            text = activeSummary,
                            style = AppleCaption1,
                            color = if (isBluetoothSafeActive) colors.hiResGold else colors.accent,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    TextButton(onClick = onDismiss) {
                        Text("Done", color = colors.accent, fontSize = 15.sp, fontWeight = FontWeight.Bold)
                    }
                }
            }

            // Bit-Perfect Direct Engine Card
            item {
                AppleGroupedCard(
                    elevated = true,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 14.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Bit-Perfect Direct PCM",
                                    style = AppleHeadline,
                                    color = colors.labelPrimary
                                )
                                QualityBadgePill(
                                    text = when {
                                        isBluetoothSafeActive -> "BT SAFE"
                                        bitPerfectEnabled -> "ACTIVE"
                                        else -> "DSP"
                                    },
                                    isMax = !bitPerfectEnabled || isBluetoothSafeActive
                                )
                            }
                            Spacer(modifier = Modifier.height(4.dp))
                            Text(
                                text = if (isBluetoothSafeActive) {
                                    "Bluetooth A2DP Safe Mode: 16-bit Integer PCM • -1.4 dB True-Peak Headroom • SCO & Spatializer bypassed (32-bit Float resumes on wired DAC)"
                                } else {
                                    "32-bit Float ExoPlayer AudioSink • 0.0 dBFS unity gain • Bypasses pitch & speed resampler"
                                },
                                style = AppleFootnote,
                                color = colors.labelSecondary
                            )
                        }
                        Spacer(modifier = Modifier.width(10.dp))
                        Switch(
                            checked = bitPerfectEnabled,
                            onCheckedChange = { enabled ->
                                AudioOutputManager.setBitPerfectEnabled(enabled)
                                Toast.makeText(
                                    context,
                                    if (enabled) "Bit-Perfect Direct PCM enabled" else "Adjustable gain mode enabled",
                                    Toast.LENGTH_SHORT
                                ).show()
                            },
                            colors = SwitchDefaults.colors(
                                checkedThumbColor = colors.onAccent,
                                checkedTrackColor = colors.signalGreen
                            )
                        )
                    }
                }
            }

            // Output Terminal Matrix (DAC / LO / 3.5mm / 4.4mm / Optical / BT / Speaker)
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(
                        text = "OUTPUT TERMINAL (DAC • LO • 3.5mm • 4.4mm)",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.6.sp,
                        color = colors.labelSecondary
                    )

                    val terminalRows = OutputTerminal.entries.chunked(2)
                    terminalRows.forEach { pair ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            pair.forEach { terminal ->
                                val selected = selectedTerminal == terminal
                                TerminalCard(
                                    terminal = terminal,
                                    selected = selected,
                                    onClick = {
                                        AudioOutputManager.selectTerminal(terminal)
                                        Toast.makeText(
                                            context,
                                            "Output routed to ${terminal.title}",
                                            Toast.LENGTH_SHORT
                                        ).show()
                                    },
                                    modifier = Modifier.weight(1f)
                                )
                            }
                            if (pair.size == 1) {
                                Spacer(modifier = Modifier.weight(1f))
                            }
                        }
                    }
                }
            }

            // Apple Segmented Control for Gain Stage
            item {
                val unityLocked = !isBluetoothSafeActive && (
                    effectiveTerminal == OutputTerminal.LINE_OUT_LO ||
                        (bitPerfectEnabled && effectiveTerminal.isBitPerfectCapable)
                    )
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "GAIN STAGE",
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            letterSpacing = 0.6.sp,
                            color = colors.labelSecondary
                        )
                        Text(
                            text = when {
                                isBluetoothSafeActive && bitPerfectEnabled -> "-1.4 dB BT SAFE"
                                isBluetoothSafeActive -> "${selectedGain.vrmsLabel} (BT CAPPED)"
                                unityLocked -> "LOCKED 0.0 dBFS UNITY"
                                else -> selectedGain.vrmsLabel
                            },
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold,
                            color = if (unityLocked) colors.signalGreen else colors.accent
                        )
                    }

                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = colors.surfaceElevated,
                        border = BorderStroke(0.5.dp, colors.separator),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            GainStage.entries.forEach { gain ->
                                val active = (!unityLocked && selectedGain == gain) ||
                                    (unityLocked && gain == GainStage.HIGH)
                                Surface(
                                    shape = RoundedCornerShape(10.dp),
                                    color = if (active) colors.surfaceGrouped else Color.Transparent,
                                    border = if (active) BorderStroke(0.5.dp, colors.separator) else null,
                                    modifier = Modifier
                                        .weight(1f)
                                        .defaultMinSize(minHeight = 48.dp)
                                        .clip(RoundedCornerShape(10.dp))
                                        .clickable {
                                            if (unityLocked) {
                                                Toast.makeText(
                                                    context,
                                                    "Disable Bit-Perfect or Line-Out lock to adjust gain attenuation",
                                                    Toast.LENGTH_SHORT
                                                ).show()
                                            } else {
                                                AudioOutputManager.setGainStage(gain)
                                            }
                                        }
                                ) {
                                    Column(
                                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 7.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.Center
                                    ) {
                                        Text(
                                            text = gain.label,
                                            fontSize = 12.sp,
                                            fontWeight = if (active) FontWeight.Bold else FontWeight.Medium,
                                            color = if (active) colors.accent else colors.labelPrimary,
                                            maxLines = 1,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Text(
                                            text = gain.vrmsLabel,
                                            fontSize = 11.sp,
                                            color = colors.labelSecondary,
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

            // Detected Physical Android Hardware Endpoints
            item {
                Text(
                    text = "DETECTED HARDWARE SINKS (${detectedSinks.size})",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    letterSpacing = 0.6.sp,
                    color = colors.labelSecondary
                )
            }

            if (detectedSinks.isEmpty()) {
                item {
                    AppleGroupedCard(elevated = true, modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = "No external DAC/headset detected — using internal Android audio pipeline.",
                            style = AppleFootnote,
                            color = colors.labelSecondary,
                            modifier = Modifier.padding(14.dp)
                        )
                    }
                }
            } else {
                itemsIndexed(detectedSinks, key = { _, it -> "sink_${it.id}_${it.productName}" }) { _, sink ->
                    DetectedSinkRow(
                        sink = sink,
                        isSelected = selectedTerminal == sink.mappedTerminal,
                        onClick = {
                            AudioOutputManager.selectTerminal(sink.mappedTerminal)
                            Toast.makeText(
                                context,
                                "Routed via ${sink.productName} (${sink.mappedTerminal.shortBadge})",
                                Toast.LENGTH_SHORT
                            ).show()
                        }
                    )
                }
            }

            if (musicRepo != null) {
                item {
                    Spacer(modifier = Modifier.height(2.dp))
                    Text(
                        text = "SYNOLOGY NAS AUDIO OUTPUT NODES",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        letterSpacing = 0.6.sp,
                        color = colors.labelSecondary
                    )
                }

                if (isLoadingServer && serverDevices.isEmpty()) {
                    item {
                        LinearProgressIndicator(
                            color = colors.accent,
                            trackColor = colors.surfaceElevated,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                } else {
                    itemsIndexed(serverDevices, key = { _, it -> "srv_${it.id}" }) { _, srv ->
                        val active = selectedServerDeviceId == srv.id
                        Surface(
                            shape = RoundedCornerShape(14.dp),
                            color = if (active) colors.accentSoft else colors.surfaceElevated,
                            border = BorderStroke(
                                0.6.dp,
                                if (active) colors.accent else colors.separator
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .defaultMinSize(minHeight = 52.dp)
                                .clip(RoundedCornerShape(14.dp))
                                .clickable {
                                    scope.launch {
                                        musicRepo.selectServerAudioDevice(srv.id).onSuccess {
                                            AudioOutputManager.setServerDeviceId(srv.id)
                                            Toast.makeText(
                                                context,
                                                "NAS output set to ${srv.name}",
                                                Toast.LENGTH_SHORT
                                            ).show()
                                        }
                                    }
                                }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.SpaceBetween
                            ) {
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(
                                        text = srv.name,
                                        style = AppleHeadline.copy(fontSize = 14.sp),
                                        color = colors.labelPrimary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                    Text(
                                        text = "${srv.deviceType} • ${srv.maxSampleRate / 1000}kHz",
                                        style = AppleCaption1,
                                        color = colors.labelSecondary,
                                        maxLines = 1,
                                        overflow = TextOverflow.Ellipsis
                                    )
                                }
                                Spacer(modifier = Modifier.width(8.dp))
                                QualityBadgePill(
                                    text = if (srv.isBitPerfect) "BIT-PERFECT" else "CLIENT",
                                    isMax = srv.isBitPerfect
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
private fun TerminalCard(
    terminal: OutputTerminal,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val colors = AppleTheme.colors
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (selected) colors.accentSoft else colors.surfaceElevated,
        border = BorderStroke(
            0.75.dp,
            if (selected) colors.accent else colors.separator
        ),
        modifier = modifier
            .defaultMinSize(minHeight = 96.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() }
    ) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Surface(
                    shape = CircleShape,
                    color = if (selected) colors.accent else colors.surfaceFill
                ) {
                    Text(
                        text = terminal.shortBadge,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (selected) colors.onAccent else colors.labelPrimary,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp)
                    )
                }
                if (selected) {
                    Icon(
                        imageVector = YtmIcons.CheckCircle24,
                        contentDescription = "Active",
                        tint = colors.accent,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }
            Spacer(modifier = Modifier.height(6.dp))
            Text(
                text = terminal.title,
                fontSize = 13.sp,
                lineHeight = 16.sp,
                fontWeight = FontWeight.SemiBold,
                color = colors.labelPrimary,
                minLines = 2,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
            Spacer(modifier = Modifier.height(2.dp))
            Text(
                text = terminal.voltageSpec,
                fontSize = 11.sp,
                color = if (selected) colors.accent else colors.labelSecondary,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
private fun DetectedSinkRow(
    sink: DetectedAudioSink,
    isSelected: Boolean,
    onClick: () -> Unit
) {
    val colors = AppleTheme.colors
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = if (isSelected) colors.accentSoft else colors.surfaceElevated,
        border = BorderStroke(
            0.6.dp,
            if (isSelected) colors.accent else colors.separator
        ),
        modifier = Modifier
            .fillMaxWidth()
            .defaultMinSize(minHeight = 52.dp)
            .clip(RoundedCornerShape(14.dp))
            .clickable { onClick() }
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 11.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = sink.productName,
                    style = AppleHeadline.copy(fontSize = 14.sp),
                    color = colors.labelPrimary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "${sink.typeLabel} • ${sink.maxSampleRateHz / 1000}kHz max",
                    style = AppleCaption1,
                    color = colors.labelSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            Spacer(modifier = Modifier.width(8.dp))
            QualityBadgePill(
                text = sink.mappedTerminal.shortBadge,
                isMax = sink.bitPerfectCapable
            )
        }
    }
}
