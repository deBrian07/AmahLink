package com.amahlink.tablet.data

import android.content.Context
import androidx.room.Room
import com.amahlink.tablet.data.local.AmahLinkDao
import com.amahlink.tablet.data.local.AmahLinkDatabase
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {
    @Provides
    @Singleton
    fun preferences(@ApplicationContext context: Context): Preferences = Preferences(context)

    @Provides
    @Singleton
    fun database(@ApplicationContext context: Context): AmahLinkDatabase =
        Room.databaseBuilder(context, AmahLinkDatabase::class.java, "amahlink.db")
            .addMigrations(AmahLinkDatabase.MIGRATION_1_2)
            .build()

    @Provides
    fun dao(database: AmahLinkDatabase): AmahLinkDao = database.dao()
}
