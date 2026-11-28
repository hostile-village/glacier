package com.example.hcigroupproject.glacier

import android.os.Bundle
import com.getcapacitor.BridgeActivity

class MainActivity : BridgeActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        // Must register before super.onCreate() — the bridge is built inside
        // BridgeActivity.onCreate via load(), and plugins added to the builder
        // afterwards never reach the bridge.
        registerPlugin(GlacierPlugin::class.java)
        super.onCreate(savedInstanceState)
    }
}