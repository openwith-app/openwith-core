// OpenWith share extension (ADR 0006): keeps the first http(s) link, says so, and closes. It never opens anything.
// The slot (key "sourceLink", JSON {id, link}) is read by @openwith/core/expo (capture.ts); the App Group is
// group.<app bundle id>, derived from this extension's bundle id (<app bundle id>.share).
import UIKit
import UserNotifications

class ShareViewController: UIViewController {
  // Same patterns as firstLink() in src/links.ts; expo/capture.test.ts runs both against the shared examples.
  static let linkPattern = #"https?://[^\s\uFEFF<>"'`]+"#
  static let trailing = ".,;:!?)]}" // TRAILING in src/links.ts
  static let maxLinkLength = 8192 // MAX_LINK_LENGTH in src/links.ts

  static func firstLink(in text: String) -> String? {
    guard let r = text.range(of: linkPattern, options: [.regularExpression, .caseInsensitive]) else { return nil }
    var link = String(text[r])
    while let c = link.last, trailing.contains(c) { link.removeLast() } // a loop, not a regex: stays linear
    return link.utf16.count <= maxLinkLength ? link : nil
  }

  private let label = UILabel()
  private let stack = UIStackView()
  private var appName: String { Bundle.main.object(forInfoDictionaryKey: "CFBundleDisplayName") as? String ?? "OpenWith" }
  private var defaults: UserDefaults? {
    let app = (Bundle.main.bundleIdentifier ?? "").replacingOccurrences(of: #"\.share$"#, with: "", options: .regularExpression)
    return UserDefaults(suiteName: "group." + app)
  }

  override func viewDidLoad() {
    super.viewDidLoad()
    view.backgroundColor = .systemBackground
    label.numberOfLines = 0
    label.textAlignment = .center
    label.font = .preferredFont(forTextStyle: .title3)
    label.adjustsFontForContentSizeCategory = true
    stack.axis = .vertical
    stack.spacing = 24
    stack.addArrangedSubview(label)
    stack.translatesAutoresizingMaskIntoConstraints = false
    view.addSubview(stack)
    NSLayoutConstraint.activate([
      stack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
      stack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
      stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
    ])
    capture()
  }

  private func capture() {
    let providers = (extensionContext?.inputItems as? [NSExtensionItem])?.flatMap { $0.attachments ?? [] } ?? []
    // loadObject bridges every representation; a plain cast of loadItem misses Messages' links (OpenWith Music).
    if let p = providers.first(where: { $0.canLoadObject(ofClass: URL.self) }) {
      _ = p.loadObject(ofClass: URL.self) { url, _ in self.save(url.flatMap { Self.firstLink(in: $0.absoluteString) }) }
    } else if let p = providers.first(where: { $0.canLoadObject(ofClass: String.self) }) {
      _ = p.loadObject(ofClass: String.self) { text, _ in self.save(text.flatMap { Self.firstLink(in: $0) }) }
    } else {
      save(nil)
    }
  }

  private func save(_ link: String?) {
    guard let link, let defaults else { return finish("There's no link to open here.") }
    let id = UUID().uuidString
    let slot = try? JSONSerialization.data(withJSONObject: ["id": id, "link": link])
    defaults.set(slot.flatMap { String(data: $0, encoding: .utf8) }, forKey: "sourceLink")
    Self.warm(link)
    notify(id: id, link: link, body: defaults.string(forKey: "notificationBody") ?? "Tap to choose an app.")
  }

  private func notify(id: String, link: String, body: String) {
    let center = UNUserNotificationCenter.current()
    center.getNotificationSettings { s in
      switch s.authorizationStatus {
      case .authorized, .provisional, .ephemeral: self.post(id: id, link: link, body: body)
      case .notDetermined:
        // First share: the explainer stays readable until the user taps; only then does iOS ask.
        self.ask("Link saved. You'll get a notification to tap.", id: id, link: link, body: body)
      default: self.finish("Link saved. Open \(self.appName) to use it.")
      }
    }
  }

  private func post(id: String, link: String, body: String) {
    let center = UNUserNotificationCenter.current()
    let choose = UNNotificationAction(identifier: "choose", title: "Choose app…", options: [.foreground])
    center.setNotificationCategories([UNNotificationCategory(identifier: "openwith.link", actions: [choose], intentIdentifiers: [])])
    let content = UNMutableNotificationContent()
    content.title = "Link saved"
    content.body = body
    content.categoryIdentifier = "openwith.link"
    content.userInfo = ["id": id, "link": link]
    center.add(UNNotificationRequest(identifier: id, content: content, trigger: nil)) { error in
      // Close only once the request is queued, so iOS can't end the extension mid-post (found in OpenWith Music).
      guard error == nil else { return self.finish("Link saved. Open \(self.appName) to use it.") }
      DispatchQueue.main.async { self.extensionContext?.completeRequest(returningItems: nil) }
    }
  }

  // Warm-up: a new short link can take ~6 s on its first request. Send that request now, while the user reads and taps
  // the notification, so the app's own request (ADR 0014) finds it warm. Same rules: listed patterns only, https,
  // no cookies, no redirect followed, the same User-Agent. The answer is ignored; if iOS ends the extension first,
  // the request has still reached the server.
  private static let session: URLSession = {
    let config = URLSessionConfiguration.ephemeral
    config.httpShouldSetCookies = false
    config.httpCookieAcceptPolicy = .never
    config.timeoutIntervalForRequest = 8
    return URLSession(configuration: config, delegate: NoRedirects(), delegateQueue: nil)
  }()

  static func warm(_ link: String) {
    let patterns = Bundle.main.object(forInfoDictionaryKey: "OpenWithExpand") as? [String] ?? []
    let listed = patterns.contains { link.range(of: $0, options: [.regularExpression, .caseInsensitive]) != nil }
    guard listed, let url = URL(string: link.replacingOccurrences(of: "^http:", with: "https:", options: [.regularExpression, .caseInsensitive])) else { return }
    var request = URLRequest(url: url)
    request.setValue("OpenWith/0.1 (+https://github.com/openwith-app/openwith-core)", forHTTPHeaderField: "User-Agent")
    session.dataTask(with: request).resume()
  }

  private final class NoRedirects: NSObject, URLSessionTaskDelegate {
    func urlSession(_ session: URLSession, task: URLSessionTask, willPerformHTTPRedirection response: HTTPURLResponse,
                    newRequest request: URLRequest, completionHandler: @escaping (URLRequest?) -> Void) {
      completionHandler(nil)
    }
  }

  private func ask(_ text: String, id: String, link: String, body: String) {
    button(text, title: "Continue", UIAction { [weak self] _ in
      UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound]) { granted, _ in
        guard let self else { return }
        granted ? self.post(id: id, link: link, body: body) : self.finish("Link saved. Open \(self.appName) to use it.")
      }
    })
  }

  private func finish(_ text: String) {
    button(text, title: "Done", UIAction { [weak self] _ in self?.extensionContext?.completeRequest(returningItems: nil) })
  }

  /// The message and its one button (replacing any earlier one).
  private func button(_ text: String, title: String, _ action: UIAction) {
    DispatchQueue.main.async {
      self.label.text = text
      self.stack.arrangedSubviews.dropFirst().forEach { $0.removeFromSuperview() }
      action.title = title
      let b = UIButton(type: .system, primaryAction: action)
      b.titleLabel?.font = .preferredFont(forTextStyle: .headline)
      self.stack.addArrangedSubview(b)
    }
  }
}
