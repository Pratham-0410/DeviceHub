import Foundation
import IOKit
import IOKit.usb

class USBMonitor: @unchecked Sendable {
    private var notificationPort: IONotificationPortRef?
    private var addedIterator: io_iterator_t = 0
    private var removedIterator: io_iterator_t = 0
    
    var onDeviceAdded: ((String, String, String) -> Void)?
    var onDeviceRemoved: ((String, String) -> Void)?

    func startMonitoring() {
        print("[USB] Starting USB monitor...")
        
        notificationPort = IONotificationPortCreate(kIOMainPortDefault)
        guard let port = notificationPort else {
            print("[USB] Failed to create IONotificationPort")
            return
        }
        
        let runLoopSource = IONotificationPortGetRunLoopSource(port).takeRetainedValue()
        CFRunLoopAddSource(CFRunLoopGetCurrent(), runLoopSource, .defaultMode)
        
        let selfOpaque = Unmanaged.passUnretained(self).toOpaque()
        
        // Listen for all USB Devices
        let matchingDict = IOServiceMatching(kIOUSBDeviceClassName) as NSMutableDictionary
        
        // 1. Addition Notifications
        let additionResult = IOServiceAddMatchingNotification(
            port,
            kIOPublishNotification,
            matchingDict,
            { (context, iterator) in
                let monitor = Unmanaged<USBMonitor>.fromOpaque(context!).takeUnretainedValue()
                monitor.processAddedDevices(iterator: iterator)
            },
            selfOpaque,
            &addedIterator
        )
        
        if additionResult != KERN_SUCCESS {
            print("[USB] Error registering device additions")
        } else {
            processAddedDevices(iterator: addedIterator)
        }
        
        // 2. Removal Notifications
        let removalResult = IOServiceAddMatchingNotification(
            port,
            kIOTerminatedNotification,
            matchingDict,
            { (context, iterator) in
                let monitor = Unmanaged<USBMonitor>.fromOpaque(context!).takeUnretainedValue()
                monitor.processRemovedDevices(iterator: iterator)
            },
            selfOpaque,
            &removedIterator
        )
        
        if removalResult != KERN_SUCCESS {
            print("[USB] Error registering device removals")
        } else {
            processRemovedDevices(iterator: removedIterator)
        }
    }
    
    private func processAddedDevices(iterator: io_iterator_t) {
        var service: io_service_t = IOIteratorNext(iterator)
        while service != 0 {
            let deviceName = getDeviceProperty(service: service, key: "USB Product Name") ?? "Unknown USB Device"
            let manufacturer = getDeviceProperty(service: service, key: "USB Vendor Name") ?? "Unknown Manufacturer"
            let serialNumber = getDeviceProperty(service: service, key: "USB Serial Number") ?? "N/A"
            
            print("[USB] Device Connected: \(deviceName) by \(manufacturer) (S/N: \(serialNumber))")
            onDeviceAdded?(deviceName, manufacturer, serialNumber)
            
            IOObjectRelease(service)
            service = IOIteratorNext(iterator)
        }
    }
    
    private func processRemovedDevices(iterator: io_iterator_t) {
        var service: io_service_t = IOIteratorNext(iterator)
        while service != 0 {
            let deviceName = getDeviceProperty(service: service, key: "USB Product Name") ?? "USB Device"
            let serialNumber = getDeviceProperty(service: service, key: "USB Serial Number") ?? "N/A"
            print("[USB] Device Disconnected: \(deviceName) (S/N: \(serialNumber))")
            onDeviceRemoved?(deviceName, serialNumber)
            
            IOObjectRelease(service)
            service = IOIteratorNext(iterator)
        }
    }
    
    private func getDeviceProperty(service: io_service_t, key: String) -> String? {
        let keyCF = key as CFString
        guard let property = IORegistryEntryCreateCFProperty(service, keyCF, kCFAllocatorDefault, 0) else {
            return nil
        }
        let val = property.takeRetainedValue()
        return val as? String
    }
}
