import Foundation

enum ShareFailure: Error {
  case message(String)
  case authRequired(url: String, title: String?, rejectedSession: String?)
}
enum ShareCollector {
  @discardableResult
  static func collect(content: String, title: String?, diagnostics: ShareDiagnostics? = nil) async throws -> ShareResult {
    var result = ShareResult()
    defer { diagnostics?.update(result) }
    guard let range = content.range(of: "^((https|http)?://)[^\\s]+", options: .regularExpression) else { throw ShareFailure.message("Not have URL content to collect.") }
    let targetURL = String(content[range])
    result.stage = "prefs"; result.reason = "prefs_unavailable"
    diagnostics?.advance(result.stage, reason: result.reason)
    let prefsStarted = Date()
    var store = "none"
    let values: [String: Any]
    do {
      defer {
        result.ms["prefs"] = ShareDiagnosticRecord.milliseconds(prefsStarted, Date())
        diagnostics?.duration("prefs", since: prefsStarted)
      }
      values = try SharedPreferences.read { selected, error in
        store = selected; diagnostics?.preferences(store: selected, error: error, values: nil)
      }
    } catch {
      let native = error as NSError
      result.error = ShareDiagnosticRecord.error(native)
      if native.domain == NSCocoaErrorDomain && [NSFileReadCorruptFileError, 3840].contains(native.code) { result.reason = "prefs_corrupt" }
      throw error
    }
    diagnostics?.preferences(store: store, error: nil, values: values)
    result.stage = "auth"; result.reason = values["_slax_sign_out_pending_v1"] as? Bool == true ? "signed_out" : "no_token"
    diagnostics?.advance(result.stage, reason: result.reason)
    guard values["_slax_sign_out_pending_v1"] as? Bool != true,
      let token = values["auth_token"] as? String, !token.isEmpty else { throw ShareFailure.authRequired(url: targetURL, title: title, rejectedSession: nil) }
    let info = Bundle.main.infoDictionary ?? [:]
    let endpointKey = (values["selected_env"] as? String) == "BETA" ? "SlaxApiBetaURL" : "SlaxApiBaseURL"
    result.stage = "request"; result.reason = "endpoint_missing"
    diagnostics?.advance(result.stage, reason: result.reason)
    guard let base = info[endpointKey] as? String, let url = URL(string: "/v1/bookmark/add_url", relativeTo: URL(string: base))?.absoluteURL else { throw ShareFailure.message("Collection failed, please try again.") }
    let version = "\(info["CFBundleShortVersionString"] as? String ?? "") (\(info["CFBundleVersion"] as? String ?? ""))"
    var request = URLRequest(url: url)
    request.httpMethod = "POST"; request.timeoutInterval = 5
    request.setValue("application/json", forHTTPHeaderField: "Content-Type")
    request.setValue("Bearer \(token)", forHTTPHeaderField: "Authorization")
    request.setValue("SlaxReader/iOS \(version)", forHTTPHeaderField: "User-Agent")
    var body: [String: String] = ["target_url": targetURL]
    if let title { body["target_title"] = title }
    request.httpBody = try JSONSerialization.data(withJSONObject: body)
    let metrics = ShareNetworkMetrics()
    diagnostics?.request(host: url.host, metrics: metrics)
    result.reason = "network_other"
    let requestStarted = Date()
    do {
      let (data, response, error) = try await ShareRequestDelegate(metrics: metrics).send(request, budget: 5)
      result.ms["request"] = ShareDiagnosticRecord.milliseconds(requestStarted, Date())
      if let error { result.error = ShareDiagnosticRecord.error(error as NSError) }
      try Task.checkCancellation()
      result.stage = "response"; result.reason = "http_other"
      diagnostics?.advance(result.stage, reason: result.reason)
      let json: [String: Any]? = [200, 204].contains(response.statusCode) ? nil : (try? JSONSerialization.jsonObject(with: data) as? [String: Any])
      let responseCode: Any = (json?["code"] as? NSNumber).map { $0 as Any } ?? ShareDiagnosticRecord.value(ShareDiagnosticRecord.identifier(json?["code"] as? String))
      result.http = ["status": response.statusCode, "errorName": ShareDiagnosticRecord.value(ShareDiagnosticRecord.identifier(json?["data"] as? String)), "code": responseCode, "cfRay": ShareDiagnosticRecord.value(ShareDiagnosticRecord.identifier(response.value(forHTTPHeaderField: "CF-Ray")))]
      switch response.statusCode {
      case 200, 204: result.reason = "success"
      case 401: result.reason = "http_401"
      case 400: result.reason = "http_400"
      case 429: result.reason = "http_429"
      case 500...599: result.reason = "http_5xx"
      default: break
      }
      if response.statusCode == 401 {
        throw ShareFailure.authRequired(url: targetURL, title: title, rejectedSession: ShareHandoff.sessionFingerprint(origin: base, token: token))
      }
      if response.statusCode == 400, let json, let message = json["message"] as? String, !message.isEmpty { throw ShareFailure.message(message) }
      guard response.statusCode == 200 || response.statusCode == 204 else { throw ShareFailure.message("Collection failed, please try again.") }
      result.stage = "done"
      return result
    } catch {
      metrics.complete()
      result.ms["request"] = ShareDiagnosticRecord.milliseconds(requestStarted, Date())
      if !(error is ShareFailure) {
        let native = error as NSError
        result.error = ShareDiagnosticRecord.error(native)
        switch native.code {
        case NSURLErrorCancelled: result.reason = "cancelled"
        case NSURLErrorNotConnectedToInternet, NSURLErrorNetworkConnectionLost: result.reason = "network_offline"
        case NSURLErrorCannotFindHost, NSURLErrorDNSLookupFailed: result.reason = "network_dns"
        case NSURLErrorTimedOut: result.reason = "network_timeout"
        case NSURLErrorSecureConnectionFailed, NSURLErrorServerCertificateHasBadDate, NSURLErrorServerCertificateUntrusted, NSURLErrorServerCertificateHasUnknownRoot, NSURLErrorServerCertificateNotYetValid, NSURLErrorClientCertificateRejected, NSURLErrorClientCertificateRequired: result.reason = "network_tls"
        default: result.reason = "network_other"
        }
      }
      if Task.isCancelled { result.reason = "cancelled"; throw CancellationError() }
      if let failure = error as? ShareFailure { throw failure }
      let native = error as NSError
      if native.domain == NSURLErrorDomain && native.code == NSURLErrorTimedOut {
        diagnostics?.update(result)
        var lookup = request
        lookup.url = url.deletingLastPathComponent().appendingPathComponent("exists")
        lookup.timeoutInterval = 3
        lookup.httpBody = try JSONSerialization.data(withJSONObject: ["target_url": targetURL])
        let confirmation = try? await ShareRequestDelegate(successOnHeaders: false).send(lookup, budget: 3)
        if Task.isCancelled { result.reason = "cancelled"; throw CancellationError() }
        struct ExistsResponse: Decodable {
          struct Payload: Decodable { let exists: Bool }
          let code: Int
          let data: Payload
        }
        if let confirmation, confirmation.response.statusCode == 200, confirmation.error == nil,
          let response = try? JSONDecoder().decode(ExistsResponse.self, from: confirmation.data), response.code == 200, response.data.exists {
          result.stage = "done"; result.reason = "success"; return result
        }
        throw ShareFailure.message("Request timed out, please try again.")
      }
      if [NSURLErrorCannotFindHost, NSURLErrorNotConnectedToInternet, NSURLErrorCannotConnectToHost].contains(native.code) { throw ShareFailure.message("Network unavailable, please check your connection.") }
      throw ShareFailure.message("Collection failed, please try again.")
    }
  }
}
