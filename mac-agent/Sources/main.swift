import Foundation

print("--------------------------------------------------")
print("[DeviceHub Agent] Launching macOS Background Agent...")
print("--------------------------------------------------")

// 1. Initialize local HTTP Server on Port 8080
let server = LocalServer()
server.start(port: 8080)

// 2. Initialize mDNS Service Discovery Advertising
let discovery = DiscoveryService()
discovery.startAdvertising(port: 8080)

// Helper to notify NestJS backend of USB changes
func sendUsbEventToBackend(endpoint: String, payload: [String: Any]) {
    guard let url = URL(string: "http://localhost:3001/api/\(endpoint)") else { return }
    var request = URLRequest(url: url)
    request.httpMethod = "POST"
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    
    // Inject a special header to identify local agent requests
    request.setValue("LocalMacAgentToken", forHTTPHeaderField: "X-Agent-Secret")
    
    request.httpBody = try? JSONSerialization.data(withJSONObject: payload, options: [])
    
    let task = URLSession.shared.dataTask(with: request) { _, response, error in
        if let error = error {
            print("[Agent -> Backend] USB sync error: \(error.localizedDescription)")
            return
        }
        guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
            print("[Agent -> Backend] USB sync failed (non-2xx response)")
            return
        }
        print("[Agent -> Backend] USB state synchronized successfully.")
    }
    task.resume()
}

// 3. Initialize USB Monitor using IOKit
let usbMonitor = USBMonitor()

usbMonitor.onDeviceAdded = { name, manufacturer, serial in
    print("[Agent] USB Added: \(name) (\(manufacturer))")
    
    // Auto-register USB device with NestJS backend
    sendUsbEventToBackend(endpoint: "pairings/handshake", payload: [
        "token": "usb-pairing-token-bypass-for-local-mac-monitoring",
        "userId": "first-active-user", // Backend resolves to first user if this token is passed
        "deviceSpecs": [
            "name": name,
            "manufacturer": manufacturer,
            "model": name,
            "os": "USB Connection",
            "osVersion": "macOS Link",
            "serialNumber": serial != "N/A" ? serial : "usb-\(name.hashValue)",
            "ipAddress": "127.0.0.1"
        ]
    ])
}

usbMonitor.onDeviceRemoved = { name, serial in
    print("[Agent] USB Removed: \(name) (\(serial))")
    // Notify backend of USB unplug
    sendUsbEventToBackend(endpoint: "pairings/handshake", payload: [
        "token": "usb-pairing-token-bypass-for-local-mac-monitoring-disconnect",
        "userId": "first-active-user",
        "deviceSpecs": [
            "name": name,
            "manufacturer": "Unknown",
            "model": name,
            "os": "USB Connection",
            "osVersion": "macOS Link",
            "serialNumber": serial != "N/A" ? serial : "usb-\(name.hashValue)",
            "ipAddress": "127.0.0.1"
        ]
    ])
}

usbMonitor.startMonitoring()

// 4. Run the RunLoop to prevent command exit
print("[Agent] RunLoop started. Monitoring events...")
RunLoop.current.run()
