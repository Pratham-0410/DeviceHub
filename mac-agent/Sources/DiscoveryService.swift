import Foundation

class DiscoveryService: NSObject, NetServiceDelegate, @unchecked Sendable {
    private var netService: NetService?

    func startAdvertising(port: Int32) {
        let name = Host.current().localizedName ?? "MacAgent"
        print("[mDNS] Advertising local service: \(name)._devicehub._tcp. on port \(port)...")
        
        netService = NetService(domain: "local.", type: "_devicehub._tcp.", name: name, port: port)
        netService?.delegate = self
        netService?.publish()
    }

    func stopAdvertising() {
        netService?.stop()
        print("[mDNS] Advertising stopped.")
    }

    // MARK: - NetServiceDelegate

    func netServiceDidPublish(_ sender: NetService) {
        print("[mDNS] Successfully published service: \(sender.name) of type \(sender.type)")
    }

    func netService(_ sender: NetService, didNotPublish errorDict: [String : NSNumber]) {
        print("[mDNS] Failed to publish service. Error code: \(errorDict[NetService.errorCode] ?? -1)")
    }
}
