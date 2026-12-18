package com.amahlink.tablet.ui

import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import java.time.Instant
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.time.format.FormatStyle
import kotlin.math.ceil
import kotlin.math.floor

data class WellnessReading(val at: Long, val bpm: Int)
data class WellnessStage(val start: Long, val end: Long, val stage: String)
data class WellnessSleep(val start: Long, val end: Long, val stages: List<WellnessStage>)
data class WellnessSnapshot(
    val heartRate: List<WellnessReading>,
    val sleep: List<WellnessSleep>,
    val steps: Int? = null,
    val syncedAt: Long? = null
)

private val Panel = Color(0xFFF5F7F3)
private val Ink = Color(0xFF20332E)
private val Muted = Color(0xFF526963)
private val Grid = Color(0xFFE4ECE7)
private val Heart = Color(0xFFB74B54)
private val Sleep = Color(0xFF4A5C9F)

@Composable
fun WellnessDialog(
    snapshot: WellnessSnapshot?,
    onDismiss: () -> Unit,
    status: String? = null,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null
) {
    Dialog(onDismissRequest = onDismiss, properties = DialogProperties(usePlatformDefaultWidth = false)) {
        BoxWithConstraints(Modifier.fillMaxWidth().padding(horizontal = 24.dp, vertical = 16.dp), contentAlignment = Alignment.Center) {
            val contentHeight = maxHeight
            Surface(
                modifier = Modifier.widthIn(max = 960.dp).fillMaxWidth().heightIn(max = contentHeight),
                color = Panel,
                shape = RoundedCornerShape(24.dp)
            ) {
                Column(Modifier.verticalScroll(rememberScrollState()).padding(24.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                    Row(Modifier.fillMaxWidth(), verticalAlignment = Alignment.Top) {
                        Column(Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("健康 · Wellness", style = MaterialTheme.typography.headlineMedium, color = Ink, fontWeight = FontWeight.Bold)
                            snapshot?.syncedAt?.let {
                                Text("Last checked ${dateLabel(it)} at ${timeLabel(it)}", style = MaterialTheme.typography.bodyMedium, color = Muted)
                            }
                        }
                        TextButton(onClick = onDismiss) { Text("關閉 · Close") }
                    }
                    if (status != null || (actionLabel != null && onAction != null)) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                            status?.let { Text(it, modifier = Modifier.weight(1f), color = Muted) }
                            if (actionLabel != null && onAction != null) {
                                OutlinedButton(onClick = onAction) { Text(actionLabel) }
                            }
                        }
                    }
                    BoxWithConstraints(Modifier.fillMaxWidth()) {
                        if (maxWidth >= 640.dp) {
                            Row(horizontalArrangement = Arrangement.spacedBy(16.dp)) {
                                HeartCard(snapshot?.heartRate.orEmpty(), Modifier.weight(1f))
                                SleepCard(snapshot?.sleep.orEmpty(), Modifier.weight(1f))
                            }
                        } else {
                            Column(verticalArrangement = Arrangement.spacedBy(16.dp)) {
                                HeartCard(snapshot?.heartRate.orEmpty(), Modifier.fillMaxWidth())
                                SleepCard(snapshot?.sleep.orEmpty(), Modifier.fillMaxWidth())
                            }
                        }
                    }
                    snapshot?.steps?.let { steps ->
                        Surface(shape = RoundedCornerShape(16.dp), color = Color.White) {
                            Text("今日步數 · ${java.text.NumberFormat.getIntegerInstance().format(steps)} steps today", modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp), color = Ink)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun WellnessCard(title: String, color: Color, modifier: Modifier, content: @Composable () -> Unit) {
    Surface(modifier = modifier, shape = RoundedCornerShape(20.dp), color = Color.White) {
        Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Box(Modifier.size(9.dp).background(color, CircleShape))
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, color = Ink)
            }
            content()
        }
    }
}

@Composable
private fun HeartCard(readings: List<WellnessReading>, modifier: Modifier) {
    WellnessCard("心率 · Heart rate", Heart, modifier) {
        val latest = readings.maxByOrNull { it.at }
        if (latest == null) {
            Text("No heart rate readings yet", color = Muted)
            return@WellnessCard
        }
        val latestTime = Instant.ofEpochMilli(latest.at).atZone(ZoneId.systemDefault())
        val day = latestTime.toLocalDate()
        val start = day.atStartOfDay(latestTime.zone).toInstant().toEpochMilli()
        val end = day.plusDays(1).atStartOfDay(latestTime.zone).toInstant().toEpochMilli()
        val today = readings.filter { it.at in start until end }
        val min = today.minOf { it.bpm }
        val max = today.maxOf { it.bpm }
        val lowerBound = (floor((min - 5) / 10.0) * 10).toInt().coerceAtLeast(0)
        val upperBound = (ceil((max + 5) / 10.0) * 10).toInt()
        val interval = 30L * 60 * 1000
        val ranges = today.groupBy { (it.at - start) / interval }
        Text("${latest.bpm} bpm", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = Ink)
        Text("Latest reading · ${dateLabel(latest.at)}, ${timeLabel(latest.at)}", style = MaterialTheme.typography.bodySmall, color = Muted)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Canvas(Modifier.weight(1f).height(112.dp).semantics { contentDescription = "Heart rate ranged from $min to $max beats per minute" }) {
                for (line in 0..2) {
                    val y = size.height * line / 2
                    drawLine(Grid, Offset(0f, y), Offset(size.width, y), 1.dp.toPx())
                }
                fun yFor(bpm: Int) = size.height * (1f - (bpm - lowerBound).toFloat() / (upperBound - lowerBound))
                ranges.forEach { (bucket, values) ->
                    val x = size.width * ((bucket + 0.5f) * interval / (end - start))
                    val low = yFor(values.minOf { it.bpm })
                    val high = yFor(values.maxOf { it.bpm })
                    if (low == high) {
                        drawCircle(Heart, 2.5.dp.toPx(), Offset(x, low))
                    } else {
                        drawLine(Heart, Offset(x, high), Offset(x, low), 4.dp.toPx(), cap = StrokeCap.Round)
                    }
                }
            }
            Column(Modifier.height(112.dp), verticalArrangement = Arrangement.SpaceBetween) {
                Text(upperBound.toString(), style = MaterialTheme.typography.labelSmall, color = Muted)
                Text(lowerBound.toString(), style = MaterialTheme.typography.labelSmall, color = Muted)
            }
        }
        ChartTimes(start, end, Modifier.padding(end = 28.dp))
    }
}

private data class SleepLane(val stage: String, val label: String, val color: Color)

private val sleepLanes = listOf(
    SleepLane("awake", "Awake", Color(0xFFD28D78)),
    SleepLane("rem", "REM", Color(0xFF64A5AB)),
    SleepLane("light", "Light", Color(0xFF6B8ACC)),
    SleepLane("deep", "Deep", Color(0xFF4A5C9F)),
    SleepLane("asleep", "Asleep", Color(0xFF7D78A7)),
    SleepLane("unknown", "Unknown", Color(0xFF738983))
)

@Composable
private fun SleepCard(sessions: List<WellnessSleep>, modifier: Modifier) {
    WellnessCard("睡眠 · Sleep", Sleep, modifier) {
        val session = sessions.filter { it.end > it.start }.maxByOrNull { it.end }
        if (session == null) {
            Text("No sleep sessions yet", color = Muted)
            return@WellnessCard
        }
        val elapsed = session.end - session.start
        val stages = session.stages.mapNotNull { stage ->
            val start = stage.start.coerceAtLeast(session.start)
            val end = stage.end.coerceAtMost(session.end)
            if (end > start) stage.copy(start = start, end = end) else null
        }
        val asleepStages = stages.filter { it.stage in setOf("rem", "light", "deep", "asleep") }
        var lastEnd = session.start
        val asleepDuration = asleepStages.sortedBy { it.start }.sumOf { stage ->
            val duration = (stage.end - maxOf(lastEnd, stage.start)).coerceAtLeast(0)
            lastEnd = maxOf(lastEnd, stage.end)
            duration
        }
        val minutes = (if (asleepStages.isEmpty()) elapsed else asleepDuration) / 60_000
        val metricLabel = if (asleepStages.isEmpty()) "Sleep session" else "Time asleep"
        Text("${minutes / 60} hr ${minutes % 60} min", style = MaterialTheme.typography.headlineMedium, fontWeight = FontWeight.Bold, color = Ink)
        Text("$metricLabel · ${dateLabel(session.end)}", style = MaterialTheme.typography.bodySmall, color = Muted)
        if (stages.isEmpty()) {
            Text("Sleep stages unavailable", color = Muted)
        } else {
            val observed = stages.mapTo(mutableSetOf()) { it.stage }
            val lanes = sleepLanes.filter { lane -> lane.stage in observed || (lane.stage == "unknown" && observed.any { stage -> sleepLanes.none { it.stage == stage } }) }
            val height = (lanes.size * 28).dp
            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Column(Modifier.width(56.dp).height(height), verticalArrangement = Arrangement.SpaceAround) {
                    lanes.forEach { Text(it.label, style = MaterialTheme.typography.labelMedium, color = Muted) }
                }
                Canvas(Modifier.weight(1f).height(height).semantics { contentDescription = "Sleep stages: ${lanes.joinToString { it.label }}" }) {
                    val laneHeight = size.height / lanes.size
                    lanes.forEachIndexed { index, lane ->
                        val top = index * laneHeight + 2.dp.toPx()
                        val heightPx = laneHeight - 4.dp.toPx()
                        drawRoundRect(Grid, Offset(0f, top), Size(size.width, heightPx), CornerRadius(4.dp.toPx()))
                        stages.filter { segment ->
                            segment.stage == lane.stage || (lane.stage == "unknown" && sleepLanes.none { it.stage == segment.stage })
                        }.forEach { segment ->
                            val x = size.width * (segment.start - session.start).toFloat() / elapsed
                            val endX = size.width * (segment.end - session.start).toFloat() / elapsed
                            drawRoundRect(lane.color, Offset(x, top), Size(endX - x, heightPx), CornerRadius(4.dp.toPx()))
                        }
                    }
                }
            }
        }
        val timeModifier = if (stages.isEmpty()) Modifier else Modifier.padding(start = 64.dp)
        ChartTimes(session.start, session.end, timeModifier)
    }
}

@Composable
private fun ChartTimes(start: Long, end: Long, modifier: Modifier = Modifier) {
    Row(modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
        listOf(start, start + (end - start) / 2, end).forEach {
            Text(timeLabel(it), style = MaterialTheme.typography.labelSmall, color = Muted)
        }
    }
}

private fun dateLabel(timestamp: Long): String = DateTimeFormatter.ofLocalizedDate(FormatStyle.MEDIUM)
    .withZone(ZoneId.systemDefault()).format(Instant.ofEpochMilli(timestamp))

private fun timeLabel(timestamp: Long): String = DateTimeFormatter.ofLocalizedTime(FormatStyle.SHORT)
    .withZone(ZoneId.systemDefault()).format(Instant.ofEpochMilli(timestamp))
