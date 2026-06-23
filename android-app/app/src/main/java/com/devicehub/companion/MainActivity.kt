package com.devicehub.companion

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.os.BatteryManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.util.Log
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.work.*
import com.devicehub.companion.service.MetricsWorker
import android.app.AppOpsManager
import android.os.Process
import android.provider.Settings
import java.io.File
import java.util.concurrent.TimeUnit

class MainActivity : ComponentActivity() {

    private val tag = "MainActivity"
    private var nsdManager: NsdManager? = null
    private var resolveListener: NsdManager.ResolveListener? = null
    private var discoveryListener: NsdManager.DiscoveryListener? = null

    // State variables for Compose UI
    private var isPairedState = mutableStateOf(false)
    private var macAgentEndpoint = mutableStateOf("Not Found")
    private var batteryPercent = mutableStateOf(0)
    private var ramUsage = mutableStateOf("0 / 0 MB")
    private var storageUsage = mutableStateOf("0 / 0 GB")
    private var deviceTemp = mutableStateOf(0.0)
    private var isUsageAccessGrantedState = mutableStateOf(false)

    private val requestPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { isGranted: Boolean ->
        if (isGranted) {
            launchCameraScanner()
        } else {
            Toast.makeText(this, "Camera permission required for QR scanning", Toast.LENGTH_SHORT).show()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        nsdManager = getSystemService(Context.NSD_SERVICE) as NsdManager
        checkPairingStatus()
        updateLiveStats()
        isUsageAccessGrantedState.value = hasUsageStatsPermission()

        // Start local mDNS auto-discovery if already paired
        if (isPairedState.value) {
            startNsdDiscovery()
        }

        setContent {
            MaterialTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = Color(0xFF121214) // Sleek dark background
                ) {
                    DashboardScreen()
                }
            }
        }
    }

    override fun onResume() {
        super.onResume()
        checkPairingStatus()
        updateLiveStats()
        isUsageAccessGrantedState.value = hasUsageStatsPermission()
    }

    private fun hasUsageStatsPermission(): Boolean {
        val appOps = getSystemService(Context.APP_OPS_SERVICE) as AppOpsManager
        val mode = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
            appOps.unsafeCheckOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                packageName
            )
        } else {
            @Suppress("DEPRECATION")
            appOps.checkOpNoThrow(
                AppOpsManager.OPSTR_GET_USAGE_STATS,
                Process.myUid(),
                packageName
            )
        }
        return mode == AppOpsManager.MODE_ALLOWED
    }

    private fun requestUsageStatsPermission() {
        try {
            startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS))
        } catch (e: Exception) {
            Toast.makeText(this, "Unable to open usage access settings", Toast.LENGTH_SHORT).show()
        }
    }

    private fun checkPairingStatus() {
        val prefs = getSharedPreferences("DeviceHubPrefs", Context.MODE_PRIVATE)
        val token = prefs.getString("pairing_token", null)
        val savedIp = prefs.getString("agent_ip", null)
        isPairedState.value = token != null
        if (savedIp != null) {
            macAgentEndpoint.value = "http://$savedIp:8080"
        }
    }

    private fun updateLiveStats() {
        // 1. Get Battery Percentage
        val bm = getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        batteryPercent.value = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)

        // 2. Get RAM Usage
        val totalRam = getSystemTotalRam()
        val freeRam = getSystemFreeRam()
        ramUsage.value = "${totalRam - freeRam} / $totalRam MB"

        // 3. Get Storage Usage
        val stat = StatFs(Environment.getDataDirectory().path)
        val totalBytes = stat.blockCountLong * stat.blockSizeLong
        val freeBytes = stat.availableBlocksLong * stat.blockSizeLong
        val totalGb = totalBytes / (1024 * 1024 * 1024)
        val freeGb = freeBytes / (1024 * 1024 * 1024)
        storageUsage.value = "${totalGb - freeGb} / $totalGb GB"

        // 4. Get Battery Temp as proxy for device temp
        val intent = registerReceiver(null, android.content.IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val temp = intent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        deviceTemp.value = temp / 10.0
    }

    private fun getSystemTotalRam(): Long {
        val file = File("/proc/meminfo")
        if (!file.exists()) return 0L
        return try {
            file.useLines { lines ->
                lines.firstOrNull { it.startsWith("MemTotal:") }?.let { line ->
                    "\\d+".toRegex().find(line)?.value?.toLong()?.div(1024)
                } ?: 0L
            }
        } catch (e: Exception) {
            Log.e(tag, "Error reading MemTotal", e)
            0L
        }
    }

    private fun getSystemFreeRam(): Long {
        val file = File("/proc/meminfo")
        if (!file.exists()) return 0L
        var free = 0L
        try {
            file.forEachLine { line ->
                if (line.startsWith("MemFree:") || line.startsWith("Cached:") || line.startsWith("Buffers:")) {
                    "\\d+".toRegex().find(line)?.value?.toLong()?.let {
                        free += it / 1024
                    }
                }
            }
        } catch (e: Exception) {
            Log.e(tag, "Error reading free RAM", e)
        }
        return free
    }

    private fun launchCameraScanner() {
        val intent = Intent(this, QRScannerActivity::class.java)
        startActivity(intent)
    }

    private fun checkCameraPermissionAndScan() {
        when {
            ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED -> {
                launchCameraScanner()
            }
            else -> {
                requestPermissionLauncher.launch(Manifest.permission.CAMERA)
            }
        }
    }

    private fun startNsdDiscovery() {
        initializeResolveListener()
        initializeDiscoveryListener()
        nsdManager?.discoverServices("_devicehub._tcp.", NsdManager.PROTOCOL_DNS_SD, discoveryListener)
    }

    private fun initializeDiscoveryListener() {
        discoveryListener = object : NsdManager.DiscoveryListener {
            override fun onStartDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.e(tag, "Discovery failed: Error code:$errorCode")
                nsdManager?.stopServiceDiscovery(this)
            }

            override fun onStopDiscoveryFailed(serviceType: String, errorCode: Int) {
                Log.e(tag, "Discovery stop failed: Error code:$errorCode")
                nsdManager?.stopServiceDiscovery(this)
            }

            override fun onDiscoveryStarted(regType: String) {
                Log.d(tag, "mDNS Service discovery started")
            }

            override fun onDiscoveryStopped(serviceType: String) {
                Log.d(tag, "mDNS Service discovery stopped")
            }

            override fun onServiceFound(serviceInfo: NsdServiceInfo) {
                Log.d(tag, "mDNS Service found: $serviceInfo")
                nsdManager?.resolveService(serviceInfo, resolveListener)
            }

            override fun onServiceLost(serviceInfo: NsdServiceInfo) {
                Log.e(tag, "mDNS Service lost: $serviceInfo")
            }
        }
    }

    private fun initializeResolveListener() {
        resolveListener = object : NsdManager.ResolveListener {
            override fun onResolveFailed(serviceInfo: NsdServiceInfo, errorCode: Int) {
                Log.e(tag, "Resolve failed: $errorCode")
            }

            override fun onServiceResolved(serviceInfo: NsdServiceInfo) {
                Log.d(tag, "Resolve Succeeded: $serviceInfo")
                val hostIp = serviceInfo.host.hostAddress
                val port = serviceInfo.port

                runOnUiThread {
                    macAgentEndpoint.value = "http://$hostIp:$port"
                    val prefs = getSharedPreferences("DeviceHubPrefs", Context.MODE_PRIVATE)
                    prefs.edit().putString("agent_ip", hostIp).apply()
                    startBackgroundSync()
                }
            }
        }
    }

    private fun startBackgroundSync() {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(NetworkType.CONNECTED)
            .build()

        val syncRequest = PeriodicWorkRequestBuilder<MetricsWorker>(15, TimeUnit.MINUTES)
            .setConstraints(constraints)
            .build()

        WorkManager.getInstance(applicationContext).enqueueUniquePeriodicWork(
            "DeviceHubMetricsSync",
            ExistingPeriodicWorkPolicy.UPDATE,
            syncRequest
        )
        Log.d(tag, "Enqueued WorkManager MetricsWorker background sync.")
    }

    override fun onDestroy() {
        super.onDestroy()
        discoveryListener?.let { nsdManager?.stopServiceDiscovery(it) }
    }

    @Composable
    fun DashboardScreen() {
        val isPaired by isPairedState
        val agentEndpoint by macAgentEndpoint
        val battery by batteryPercent
        val ram by ramUsage
        val storage by storageUsage
        val temp by deviceTemp

        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            // Header
            Column(horizontalAlignment = Alignment.CenterHorizontally) {
                Text(
                    text = "DeviceHub",
                    fontSize = 32.sp,
                    fontWeight = FontWeight.Bold,
                    color = Color.White,
                    modifier = Modifier.padding(top = 16.dp)
                )
                Text(
                    text = "Companion Monitor",
                    fontSize = 14.sp,
                    color = Color.Gray
                )
            }

            // Central Status Card
            Card(
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(vertical = 24.dp),
                colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1E24))
            ) {
                Column(
                    modifier = Modifier.padding(20.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = if (isPaired) "PAIRED" else "UNPAIRED",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (isPaired) Color(0xFF00C853) else Color(0xFFFF3D00),
                        modifier = Modifier
                            .background(
                                color = if (isPaired) Color(0x1F00C853) else Color(0x1FFF3D00),
                                shape = RoundedCornerShape(4.dp)
                            )
                            .padding(horizontal = 8.dp, vertical = 4.dp)
                    )
                    Spacer(modifier = Modifier.height(12.dp))
                    Text(
                        text = "Mac Agent IP",
                        fontSize = 14.sp,
                        color = Color.LightGray
                    )
                    Text(
                        text = agentEndpoint,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                    Spacer(modifier = Modifier.height(16.dp))
                    Spacer(modifier = Modifier.fillMaxWidth().height(1.dp).background(Color(0xFF2E2E34)))
                    Spacer(modifier = Modifier.height(16.dp))
                    Text(
                        text = "Usage Monitor",
                        fontSize = 14.sp,
                        color = Color.LightGray
                    )
                    val isUsageGranted = isUsageAccessGrantedState.value
                    Text(
                        text = if (isUsageGranted) "ACTIVE" else "INACTIVE",
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = if (isUsageGranted) Color(0xFF00C853) else Color(0xFFFF3D00)
                    )
                    if (!isUsageGranted) {
                        Spacer(modifier = Modifier.height(12.dp))
                        Button(
                            onClick = { requestUsageStatsPermission() },
                            colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFE040FB)),
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text("Grant Usage Access", color = Color.White, fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }

            // Metrics Grid
            Column(modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = "Live Telemetry",
                    fontSize = 18.sp,
                    fontWeight = FontWeight.SemiBold,
                    color = Color.White,
                    modifier = Modifier.padding(bottom = 12.dp)
                )
                Row(modifier = Modifier.fillMaxWidth()) {
                    MetricBox(title = "Battery", value = "$battery%", modifier = Modifier.weight(1f))
                    Spacer(modifier = Modifier.width(12.dp))
                    MetricBox(title = "Temperature", value = "$temp °C", modifier = Modifier.weight(1f))
                }
                Spacer(modifier = Modifier.height(12.dp))
                Row(modifier = Modifier.fillMaxWidth()) {
                    MetricBox(title = "RAM Allocation", value = ram, modifier = Modifier.weight(1f))
                    Spacer(modifier = Modifier.width(12.dp))
                    MetricBox(title = "Storage Load", value = storage, modifier = Modifier.weight(1f))
                }
            }

            // Bottom Actions
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(bottom = 16.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Button(
                    onClick = {
                        if (isPaired) {
                            // Trigger manual sync
                            WorkManager.getInstance(applicationContext).enqueue(
                                OneTimeWorkRequestBuilder<MetricsWorker>().build()
                            )
                            Toast.makeText(this@MainActivity, "Sync Request Sent", Toast.LENGTH_SHORT).show()
                        } else {
                            checkCameraPermissionAndScan()
                        }
                    },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(50.dp),
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (isPaired) Color(0xFF6200EE) else Color(0xFF311B92)
                    )
                ) {
                    Text(
                        text = if (isPaired) "Sync Telemetry" else "Pair with Mac Agent",
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold,
                        color = Color.White
                    )
                }
            }
        }
    }

    @Composable
    fun MetricBox(title: String, value: String, modifier: Modifier = Modifier) {
        Card(
            shape = RoundedCornerShape(12.dp),
            colors = CardDefaults.cardColors(containerColor = Color(0xFF1E1E24)),
            modifier = modifier.height(100.dp)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(16.dp),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                Text(text = title, fontSize = 12.sp, color = Color.Gray)
                Text(text = value, fontSize = 16.sp, fontWeight = FontWeight.Bold, color = Color.White)
            }
        }
    }
}
