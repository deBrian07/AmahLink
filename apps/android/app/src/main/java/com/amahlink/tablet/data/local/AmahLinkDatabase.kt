package com.amahlink.tablet.data.local

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [MediaEntity::class, ScheduleEntity::class, ProcessedCommandEntity::class, DiagnosticLogEntity::class],
    version = 1,
    exportSchema = true
)
abstract class AmahLinkDatabase : RoomDatabase() {
    abstract fun dao(): AmahLinkDao
}
