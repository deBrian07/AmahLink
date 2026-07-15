package com.amahlink.tablet.data.local

import androidx.room.Database
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase

@Database(
    entities = [MediaEntity::class, ScheduleEntity::class, PlaylistEntity::class, PlaylistItemEntity::class, ProcessedCommandEntity::class, DiagnosticLogEntity::class],
    version = 2,
    exportSchema = true
)
abstract class AmahLinkDatabase : RoomDatabase() {
    abstract fun dao(): AmahLinkDao

    companion object {
        val MIGRATION_1_2 = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("CREATE TABLE IF NOT EXISTS `playlists` (`id` TEXT NOT NULL, `title` TEXT NOT NULL, `shuffle` INTEGER NOT NULL, `repeatMode` TEXT NOT NULL, PRIMARY KEY(`id`))")
                db.execSQL("CREATE TABLE IF NOT EXISTS `playlist_items` (`id` TEXT NOT NULL, `playlistId` TEXT NOT NULL, `mediaAssetId` TEXT NOT NULL, `position` INTEGER NOT NULL, PRIMARY KEY(`id`))")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_playlist_items_playlistId_position` ON `playlist_items` (`playlistId`, `position`)")
            }
        }
    }
}
