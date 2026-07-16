package com.amahlink.tablet.domain

object PresencePolicy {
    fun allowsAudio(presenceState: String): Boolean = presenceState == "IN_BED"
}
