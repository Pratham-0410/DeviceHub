import Foundation
import Network

class LocalServer: @unchecked Sendable {
    private var listener: NWListener?
    
    func start(port: UInt16) {
        do {
            let parameters = NWParameters.tcp
            listener = try NWListener(using: parameters, on: NWEndpoint.Port(rawValue: port)!)
        } catch {
            print("[Server] Failed to create NWListener: \(error)")
            return
        }
        
        listener?.stateUpdateHandler = { state in
            switch state {
            case .ready:
                print("[Server] Local HTTP server listening on port \(port)...")
            case .failed(let error):
                print("[Server] Listener failed: \(error)")
            default:
                break
            }
        }
        
        listener?.newConnectionHandler = { [weak self] connection in
            self?.handleConnection(connection)
        }
        
        listener?.start(queue: .global())
    }
    
    private func handleConnection(_ connection: NWConnection) {
        connection.start(queue: .global())
        
        connection.receive(minimumIncompleteLength: 1, maximumLength: 65536) { [weak self] (data, context, isComplete, error) in
            guard let data = data, !data.isEmpty else {
                connection.cancel()
                return
            }
            
            self?.parseAndRespond(connection: connection, data: data)
        }
    }
    
    private func parseAndRespond(connection: NWConnection, data: Data) {
        guard let requestString = String(data: data, encoding: .utf8) else {
            sendResponse(connection: connection, status: "400 Bad Request", body: "Invalid encoding")
            return
        }
        
        let lines = requestString.components(separatedBy: "\r\n")
        guard let firstLine = lines.first else {
            sendResponse(connection: connection, status: "400 Bad Request", body: "Empty request")
            return
        }
        
        let parts = firstLine.components(separatedBy: " ")
        guard parts.count >= 2 else {
            sendResponse(connection: connection, status: "400 Bad Request", body: "Invalid HTTP request line")
            return
        }
        
        let method = parts[0]
        let path = parts[1]
        
        // Support Preflight OPTIONS request for CORS
        if method == "OPTIONS" {
            sendResponse(connection: connection, status: "204 No Content", body: "")
            return
        }
        
        // Extract body if POST
        var body = ""
        if method == "POST" {
            if let index = requestString.range(of: "\r\n\r\n")?.upperBound {
                body = String(requestString[index...]).trimmingCharacters(in: .whitespacesAndNewlines)
            }
        }
        
        if path == "/status" && method == "GET" {
            let statusResponse = ["status": "ONLINE", "agent": "macOS"]
            if let json = try? JSONSerialization.data(withJSONObject: statusResponse, options: []),
               let jsonString = String(data: json, encoding: .utf8) {
                sendResponse(connection: connection, status: "200 OK", body: jsonString, contentType: "application/json")
            } else {
                sendResponse(connection: connection, status: "500 Internal Error", body: "JSON encoding error")
            }
        } else if path == "/pair" && method == "POST" {
            handlePair(connection: connection, jsonBody: body)
        } else if path == "/metrics" && method == "POST" {
            handleMetrics(connection: connection, jsonBody: body, requestString: requestString)
        } else {
            sendResponse(connection: connection, status: "404 Not Found", body: "Endpoint not found")
        }
    }
    
    private func handlePair(connection: NWConnection, jsonBody: String) {
        guard let data = jsonBody.data(using: .utf8),
              let dict = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any],
              let token = dict["token"] as? String,
              let userId = dict["userId"] as? String,
              let deviceSpecs = dict["deviceSpecs"] as? [String: Any] else {
            sendResponse(connection: connection, status: "400 Bad Request", body: "Invalid pairing payload")
            return
        }
        
        forwardToBackend(endpoint: "pairings/handshake", method: "POST", payload: [
            "token": token,
            "userId": userId,
            "deviceSpecs": deviceSpecs
        ]) { success, responseDict in
            if success, let responseDict = responseDict {
                if let responseData = try? JSONSerialization.data(withJSONObject: responseDict, options: []),
                   let responseString = String(data: responseData, encoding: .utf8) {
                    self.sendResponse(connection: connection, status: "200 OK", body: responseString, contentType: "application/json")
                } else {
                    self.sendResponse(connection: connection, status: "500 Internal Error", body: "JSON serialization failed")
                }
            } else {
                self.sendResponse(connection: connection, status: "400 Bad Request", body: "Handshake rejected by backend server")
            }
        }
    }
    
    private func handleMetrics(connection: NWConnection, jsonBody: String, requestString: String) {
        var authHeaderValue: String? = nil
        let lines = requestString.components(separatedBy: "\r\n")
        for line in lines {
            if line.lowercased().hasPrefix("authorization:") {
                let parts = line.components(separatedBy: ":")
                if parts.count >= 2 {
                    authHeaderValue = parts[1...].joined(separator: ":").trimmingCharacters(in: .whitespacesAndNewlines)
                }
            }
        }
        
        guard let token = authHeaderValue else {
            sendResponse(connection: connection, status: "401 Unauthorized", body: "Missing Authorization token")
            return
        }
        
        guard let data = jsonBody.data(using: .utf8),
              let metricsPayload = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] else {
            sendResponse(connection: connection, status: "400 Bad Request", body: "Invalid metrics JSON format")
            return
        }
        
        forwardToBackend(endpoint: "metrics/update", method: "POST", payload: metricsPayload, authToken: token) { success, _ in
            if success {
                self.sendResponse(connection: connection, status: "200 OK", body: "{\"success\":true}", contentType: "application/json")
            } else {
                self.sendResponse(connection: connection, status: "500 Internal Error", body: "Backend forward failed")
            }
        }
    }
    
    private func forwardToBackend(
        endpoint: String,
        method: String,
        payload: [String: Any],
        authToken: String? = nil,
        completion: @escaping (Bool, [String: Any]?) -> Void
    ) {
        guard let url = URL(string: "http://localhost:3001/api/\(endpoint)") else {
            completion(false, nil)
            return
        }
        
        var request = URLRequest(url: url)
        request.httpMethod = method
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        if let auth = authToken {
            request.setValue(auth, forHTTPHeaderField: "Authorization")
        }
        
        if let bodyData = try? JSONSerialization.data(withJSONObject: payload, options: []) {
            request.httpBody = bodyData
        }
        
        let task = URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error {
                print("[Forwarder] Error communicating with backend: \(error.localizedDescription)")
                completion(false, nil)
                return
            }
            
            guard let httpResponse = response as? HTTPURLResponse, (200...299).contains(httpResponse.statusCode) else {
                print("[Forwarder] Backend returned non-2xx status code")
                completion(false, nil)
                return
            }
            
            guard let data = data,
                  let dict = try? JSONSerialization.jsonObject(with: data, options: []) as? [String: Any] else {
                completion(true, nil)
                return
            }
            
            completion(true, dict)
        }
        task.resume()
    }
    
    private func sendResponse(connection: NWConnection, status: String, body: String, contentType: String = "text/plain") {
        let response = """
        HTTP/1.1 \(status)\r
        Content-Type: \(contentType)\r
        Content-Length: \(body.utf8.count)\r
        Connection: close\r
        Access-Control-Allow-Origin: *\r
        Access-Control-Allow-Methods: GET, POST, OPTIONS\r
        Access-Control-Allow-Headers: Content-Type, Authorization\r
        \r
        \(body)
        """
        
        connection.send(content: response.data(using: .utf8), completion: .contentProcessed({ _ in
            connection.cancel()
        }))
    }
}
