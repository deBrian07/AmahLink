package com.amahlink.tablet.sync

import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.DiagnosticLogEntity
import javax.inject.Inject
import javax.inject.Singleton

@Singleton
class Diagnostics @Inject constructor(private val dao: AmahLinkDao) {
    suspend fun log(event: String, detail: String = "") {
        dao.log(DiagnosticLogEntity(timestamp = System.currentTimeMillis(), event = event, detail = detail.take(1000)))
    }
}
