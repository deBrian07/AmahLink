package com.amahlink.tablet.wellness

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.amahlink.tablet.AmahTheme

class WellnessPermissionsActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContent {
            AmahTheme {
                Surface(Modifier.fillMaxSize()) {
                    Column(Modifier.padding(32.dp), verticalArrangement = Arrangement.spacedBy(16.dp)) {
                        Text("Health data in AmahLink", style = MaterialTheme.typography.headlineSmall)
                        Text("AmahLink reads heart rate, sleep, and steps shared by Google Health through Health Connect. It shows recent readings on this tablet and sends a recent snapshot to the signed-in family dashboard paired with this tablet.")
                        Text("Background access lets AmahLink check for new readings when its screen is closed. You can change these permissions in Android's Health Connect settings. Revoking access stops future reads. Previously shared readings may remain visible on the dashboard.")
                        TextButton(onClick = ::finish) { Text("Close") }
                    }
                }
            }
        }
    }
}
