package com.devicehub.companion

import android.annotation.SuppressLint
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.Bundle
import android.util.Log
import android.widget.Toast
import androidx.activity.ComponentActivity
import androidx.camera.core.*
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.common.InputImage
import org.json.JSONObject
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors
import kotlin.concurrent.thread

class QRScannerActivity : ComponentActivity() {

    private val tag = "QRScannerActivity"
    private lateinit var cameraExecutor: ExecutorService
    private lateinit var previewView: PreviewView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        
        previewView = PreviewView(this)
        setContentView(previewView)

        cameraExecutor = Executors.newSingleThreadExecutor()
        startCamera()
    }

    private fun startCamera() {
        val cameraProviderFuture = ProcessCameraProvider.getInstance(this)

        cameraProviderFuture.addListener({
            val cameraProvider: ProcessCameraProvider = cameraProviderFuture.get()

            val preview = Preview.Builder()
                .build()
                .also {
                    it.setSurfaceProvider(previewView.surfaceProvider)
                }

            val imageAnalyzer = ImageAnalysis.Builder()
                .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                .build()
                .also {
                    it.setAnalyzer(cameraExecutor, QRAnalyzer { qrCodeText ->
                        handleScannedQR(qrCodeText)
                    })
                }

            val cameraSelector = CameraSelector.DEFAULT_BACK_CAMERA

            try {
                cameraProvider.unbindAll()
                cameraProvider.bindToLifecycle(
                    this, cameraSelector, preview, imageAnalyzer
                )
            } catch (exc: Exception) {
                Log.e(tag, "Use case binding failed", exc)
            }

        }, ContextCompat.getMainExecutor(this))
    }

    private fun handleScannedQR(text: String) {
        try {
            Log.d(tag, "Scanned QR: $text")
            val payload = JSONObject(text)
            val token = payload.getString("token")
            val userId = payload.getString("userId")
            val agentIp = payload.getString("agentIp")
            val agentPort = payload.getInt("agentPort")

            // Stop scanner to prevent multiple triggers
            runOnUiThread {
                Toast.makeText(this, "Valid QR Detected. Initiating pairing...", Toast.LENGTH_SHORT).show()
            }

            thread {
                executePairingHandshake(token, userId, agentIp, agentPort)
            }

        } catch (e: Exception) {
            Log.e(tag, "Invalid QR Format", e)
        }
    }

    private fun executePairingHandshake(token: String, userId: String, agentIp: String, agentPort: Int) {
        try {
            val url = URL("http://$agentIp:8080/pair") // Mac Agent Local Port
            val conn = url.openConnection() as HttpURLConnection
            conn.requestMethod = "POST"
            conn.setRequestProperty("Content-Type", "application/json; utf-8")
            conn.doOutput = true

            // Send device specifications
            val deviceSpecs = JSONObject()
            deviceSpecs.put("name", Build.MODEL)
            deviceSpecs.put("manufacturer", Build.MANUFACTURER)
            deviceSpecs.put("model", Build.MODEL)
            deviceSpecs.put("os", "Android")
            deviceSpecs.put("osVersion", Build.VERSION.RELEASE)
            deviceSpecs.put("serialNumber", Build.SERIAL.takeIf { it != Build.UNKNOWN } ?: "android-${Build.MODEL.hashCode()}")
            deviceSpecs.put("ipAddress", "") // IP resolved by backend request context

            val body = JSONObject()
            body.put("token", token)
            body.put("userId", userId)
            body.put("deviceSpecs", deviceSpecs)

            val writer = OutputStreamWriter(conn.outputStream)
            writer.write(body.toString())
            writer.flush()
            writer.close()

            val responseCode = conn.responseCode
            if (responseCode == HttpURLConnection.HTTP_OK) {
                val responseString = conn.inputStream.bufferedReader().use { it.readText() }
                val responseJson = JSONObject(responseString)
                val deviceAccessToken = responseJson.getString("accessToken")
                val deviceId = responseJson.getString("deviceId")

                // Save pairing success to local SharedPrefs
                val prefs = getSharedPreferences("DeviceHubPrefs", Context.MODE_PRIVATE)
                prefs.edit().apply {
                    putString("pairing_token", token)
                    putString("user_id", userId)
                    putString("agent_ip", agentIp)
                    putInt("agent_port", agentPort)
                    putString("device_access_token", deviceAccessToken)
                    putString("device_id", deviceId)
                    apply()
                }

                runOnUiThread {
                    Toast.makeText(this, "Paired Successfully with Mac Agent!", Toast.LENGTH_LONG).show()
                    val intent = Intent(this@QRScannerActivity, MainActivity::class.java)
                    intent.flags = Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TASK
                    startActivity(intent)
                    finish()
                }
            } else {
                runOnUiThread {
                    Toast.makeText(this, "Pairing Handshake Refused by Mac Agent", Toast.LENGTH_SHORT).show()
                }
            }
            conn.disconnect()
        } catch (e: Exception) {
            Log.e(tag, "Handshake Error", e)
            runOnUiThread {
                Toast.makeText(this, "Error connecting to Mac Agent. Verify Wi-Fi network.", Toast.LENGTH_LONG).show()
            }
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        cameraExecutor.shutdown()
    }
}

class QRAnalyzer(private val onQrCodeScanned: (String) -> Unit) : ImageAnalysis.Analyzer {

    private val options = BarcodeScannerOptions.Builder()
        .setBarcodeFormats(Barcode.FORMAT_QR_CODE)
        .build()

    private val scanner: BarcodeScanner = BarcodeScanning.getClient(options)

    @SuppressLint("UnsafeOptInUsageError")
    override fun analyze(imageProxy: ImageProxy) {
        val mediaImage = imageProxy.image
        if (mediaImage != null) {
            val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
            
            scanner.process(image)
                .addOnSuccessListener { barcodes ->
                    for (barcode in barcodes) {
                        val rawValue = barcode.rawValue
                        if (rawValue != null) {
                            onQrCodeScanned(rawValue)
                            break
                        }
                    }
                }
                .addOnFailureListener {
                    Log.e("QRAnalyzer", "ML Kit barcode processing failed", it)
                }
                .addOnCompleteListener {
                    imageProxy.close()
                }
        } else {
            imageProxy.close()
        }
    }
}
