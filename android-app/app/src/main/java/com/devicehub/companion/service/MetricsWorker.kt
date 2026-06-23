package com.devicehub.companion.service

import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.os.BatteryManager
import android.os.Environment
import android.os.StatFs
import android.util.Log
import androidx.work.Worker
import androidx.work.WorkerParameters
import android.app.usage.UsageStatsManager
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.Calendar

class MetricsWorker(context: Context, workerParams: WorkerParameters) : Worker(context, workerParams) {

    private val tag = "MetricsWorker"

    override fun doWork(): Result {
        Log.d(tag, "Background Metrics Worker triggered.")
        
        val prefs = applicationContext.getSharedPreferences("DeviceHubPrefs", Context.MODE_PRIVATE)
        val token = prefs.getString("device_access_token", null)
        val agentIp = prefs.getString("agent_ip", null)
        
        if (token == null || agentIp == null) {
            Log.e(tag, "Aborting sync: Pairing token or Agent IP not configured.")
            return Result.failure()
        }

        try {
            val metrics = gatherSystemMetrics()
            
            val url = URL("http://$agentIp:8080/metrics")
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json; utf-8")
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.doOutput = true

            val writer = OutputStreamWriter(conn.outputStream)
            writer.write(metrics.toString())
            writer.flush()
            writer.close()

            val responseCode = conn.responseCode
            conn.disconnect()

            return if (responseCode == HttpURLConnection.HTTP_OK) {
                Log.d(tag, "Telemetry synchronized successfully with Mac Agent.")
                Result.success()
            } else {
                Log.e(tag, "Failed to synchronize metrics. Server response code: $responseCode")
                Result.retry()
            }

        } catch (e: Exception) {
            Log.e(tag, "Error synchronizing metrics over Wi-Fi network", e)
            return Result.retry()
        }
    }

    private fun gatherSystemMetrics(): JSONObject {
        val metrics = JSONObject()

        // 1. Battery metrics
        val bm = applicationContext.getSystemService(Context.BATTERY_SERVICE) as BatteryManager
        val batteryLevel = bm.getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
        
        val batteryIntent = applicationContext.registerReceiver(null, IntentFilter(Intent.ACTION_BATTERY_CHANGED))
        val temperatureRaw = batteryIntent?.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) ?: 0
        val temperature = temperatureRaw / 10.0
        
        val status = batteryIntent?.getIntExtra(BatteryManager.EXTRA_STATUS, -1) ?: -1
        val isCharging = status == BatteryManager.BATTERY_STATUS_CHARGING || status == BatteryManager.BATTERY_STATUS_FULL

        metrics.put("batteryPercentage", batteryLevel)
        metrics.put("batteryHealth", 98) // Static health estimate for demonstration
        metrics.put("isCharging", isCharging)
        metrics.put("temperature", temperature)

        // 2. RAM metrics
        val totalRam = getSystemTotalRam()
        val freeRam = getSystemFreeRam()
        metrics.put("ramUsage", (totalRam - freeRam).toDouble())
        metrics.put("ramTotal", totalRam.toDouble())

        // 3. Storage metrics
        val stat = StatFs(Environment.getDataDirectory().path)
        val totalBytes = stat.blockCountLong * stat.blockSizeLong
        val freeBytes = stat.availableBlocksLong * stat.blockSizeLong
        val totalGb = totalBytes / (1024 * 1024 * 1024)
        val freeGb = freeBytes / (1024 * 1024 * 1024)
        metrics.put("storageUsage", (totalGb - freeGb).toDouble())
        metrics.put("storageTotal", totalGb.toDouble())

        // 4. CPU metrics (Mocked active load)
        val mockCpu = (5..85).random().toDouble()
        metrics.put("cpuUsage", mockCpu)

        // 5. Network status
        val connManager = applicationContext.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val network = connManager.activeNetwork
        val caps = connManager.getNetworkCapabilities(network)
        val netType = when {
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) == true -> "Wi-Fi"
            caps?.hasTransport(NetworkCapabilities.TRANSPORT_CELLULAR) == true -> "Mobile"
            else -> "None"
        }
        metrics.put("networkStatus", netType)
        metrics.put("signalStrength", 4)

        // 6. Application activity screen time
        metrics.put("appUsage", gatherAppUsageStats())

        return metrics
    }

    private fun gatherAppUsageStats(): JSONArray {
        val list = JSONArray()
        val usageStatsManager = applicationContext.getSystemService(Context.USAGE_STATS_SERVICE) as? UsageStatsManager
            ?: return list
        
        // Query since midnight today
        val calendar = Calendar.getInstance()
        calendar.set(Calendar.HOUR_OF_DAY, 0)
        calendar.set(Calendar.MINUTE, 0)
        calendar.set(Calendar.SECOND, 0)
        calendar.set(Calendar.MILLISECOND, 0)
        val startTime = calendar.timeInMillis
        val endTime = System.currentTimeMillis()
        
        val stats = usageStatsManager.queryUsageStats(
            UsageStatsManager.INTERVAL_DAILY,
            startTime,
            endTime
        ) ?: return list

        val pm = applicationContext.packageManager

        // Filter and sort by usage time descending, take top 15
        val sortedStats = stats.filter { it.totalTimeInForeground > 0 }
            .sortedByDescending { it.totalTimeInForeground }
            .take(15)

        for (usage in sortedStats) {
            val item = JSONObject()
            val packageName = usage.packageName
            var appName = packageName
            try {
                val appInfo = pm.getApplicationInfo(packageName, 0)
                appName = pm.getApplicationLabel(appInfo).toString()
            } catch (e: Exception) {
                // Keep packageName if app label cannot be resolved
            }
            
            val durationSeconds = usage.totalTimeInForeground / 1000
            if (durationSeconds > 0) {
                item.put("appName", appName)
                item.put("packageName", packageName)
                item.put("durationSeconds", durationSeconds.toInt())
                list.put(item)
            }
        }
        return list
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
}
