package com.amahlink.tablet.domain

enum class PlaybackKind(val priority: Int) {
    MUSIC(10),
    SCHEDULED_AUDIO(20),
    SCHEDULED_VIDEO(30),
    PLAY_NOW(40),
    CALL(50),
    STOP(100)
}

object PlaybackPriority {
    fun shouldInterrupt(current: PlaybackKind?, incoming: PlaybackKind): Boolean {
        if (incoming == PlaybackKind.STOP) return true
        if (current == null) return true
        return incoming.priority > current.priority
    }
}
