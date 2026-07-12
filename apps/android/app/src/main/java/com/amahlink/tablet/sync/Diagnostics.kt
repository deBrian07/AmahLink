package com.amahlink.tablet.sync

import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.DiagnosticLogEntity
import javax.inject.Inject
import javax.inject.Singleton
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicInteger

@Singleton
class Diagnostics @Inject constructor(private val dao: AmahLinkDao) {
    private val lastLoggedAt = ConcurrentHashMap<String, Long>()
    private val logCount = AtomicInteger()

    suspend fun log(event: String, detail: String = "") {
        dao.log(DiagnosticLogEntity(timestamp = System.currentTimeMillis(), event = event, detail = detail.take(1000)))
        if (logCount.incrementAndGet() % 50 == 0) dao.pruneDiagnostics()
    }

    suspend fun logRateLimited(event: String, detail: String = "", intervalMillis: Long = 5 * 60 * 1000L) {
        val now = System.currentTimeMillis()
        val previous = lastLoggedAt[event]
        if (previous == null || now - previous >= intervalMillis) {
            lastLoggedAt[event] = now
            log(event, detail)
        }
    }
}
