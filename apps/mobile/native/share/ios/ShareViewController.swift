import UIKit

@MainActor
final class ShareViewController: UIViewController {
    private var processingTask: Task<Void, Never>?
    private var isDismissing = false
    private var standardHeight: NSLayoutConstraint?
    private var authPanel: UIStackView?
    private var pendingLink: (url: String, title: String?, rejectedSession: String?)?
    private let diagnostics = ShareDiagnostics(os: "iOS \(UIDevice.current.systemVersion)")
    private static let accent = UIColor(red: 22.0 / 255.0, green: 185.0 / 255.0, blue: 152.0 / 255.0, alpha: 1)
    private static let previewSurface = UIColor { traits in
        traits.userInterfaceStyle == .dark ? .secondarySystemBackground : UIColor(red: 245.0 / 255.0, green: 245.0 / 255.0, blue: 243.0 / 255.0, alpha: 1)
    }
    // MARK: - UI Components

    private lazy var backgroundView: UIView = {
        let view = UIView()
        view.backgroundColor = .clear
        view.translatesAutoresizingMaskIntoConstraints = false
        let tapGesture = UITapGestureRecognizer(target: self, action: #selector(dismissExtension))
        view.addGestureRecognizer(tapGesture)
        return view
    }()

    private lazy var containerView: UIView = {
        let view = UIView()
        view.backgroundColor = .systemBackground
        view.layer.cornerRadius = 16
        view.layer.shadowColor = UIColor.black.cgColor
        view.layer.shadowOpacity = 0.1
        view.layer.shadowOffset = CGSize(width: 0, height: -2)
        view.layer.shadowRadius = 10
        view.translatesAutoresizingMaskIntoConstraints = false
        return view
    }()

    private lazy var loadingIndicator: UIActivityIndicatorView = {
        let indicator = UIActivityIndicatorView(style: .medium)
        indicator.startAnimating()
        indicator.translatesAutoresizingMaskIntoConstraints = false
        return indicator
    }()

    private lazy var statusLabel: UILabel = {
        let label = UILabel()
        label.text = "Collecting"
        label.textColor = .label
        label.font = .systemFont(ofSize: 16)
        label.textAlignment = .center
        label.translatesAutoresizingMaskIntoConstraints = false
        return label
    }()

    private lazy var successImageView: UIImageView = {
        let imageView = UIImageView()
        let config = UIImage.SymbolConfiguration(pointSize: 40, weight: .regular)
        imageView.image = UIImage(systemName: "checkmark.circle.fill", withConfiguration: config)
        imageView.tintColor = Self.accent
        imageView.isHidden = true
        imageView.translatesAutoresizingMaskIntoConstraints = false
        return imageView
    }()

    // MARK: - Lifecycle

    override func viewDidLoad() {
        super.viewDidLoad()
        diagnostics.start()
        setupUI()

        processingTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: 300_000_000)
            guard !Task.isCancelled, let self, !self.isDismissing else { return }
            await self.processShareContent()
        }
    }

    override func viewDidDisappear(_ animated: Bool) {
        super.viewDidDisappear(animated)
        recordDismissal()
        processingTask?.cancel()
    }

    deinit { processingTask?.cancel() }

    // MARK: - Setup

    private func setupUI() {
        view.addSubview(backgroundView)
        view.addSubview(containerView)

        for item in [loadingIndicator, statusLabel, successImageView] {
            containerView.addSubview(item)
        }

        let standardHeight = containerView.heightAnchor.constraint(equalToConstant: 180)
        self.standardHeight = standardHeight
        NSLayoutConstraint.activate([
            // Background view
            backgroundView.topAnchor.constraint(equalTo: view.topAnchor),
            backgroundView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            backgroundView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            backgroundView.bottomAnchor.constraint(equalTo: view.bottomAnchor),

            // Container view
            containerView.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            containerView.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            containerView.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            standardHeight,

            // Loading indicator
            loadingIndicator.centerXAnchor.constraint(equalTo: containerView.centerXAnchor),
            loadingIndicator.centerYAnchor.constraint(equalTo: containerView.centerYAnchor, constant: -20),

            // Status label
            statusLabel.topAnchor.constraint(equalTo: loadingIndicator.bottomAnchor, constant: 16),
            statusLabel.leadingAnchor.constraint(equalTo: containerView.leadingAnchor, constant: 20),
            statusLabel.trailingAnchor.constraint(equalTo: containerView.trailingAnchor, constant: -20),

            // Success image view
            successImageView.centerXAnchor.constraint(equalTo: containerView.centerXAnchor),
            successImageView.centerYAnchor.constraint(equalTo: containerView.centerYAnchor, constant: -20),
        ])

        animatePresentation()
    }

    private func animatePresentation() {
        containerView.transform = CGAffineTransform(translationX: 0, y: 200)
        backgroundView.alpha = 0

        UIView.animate(
            withDuration: 0.3,
            delay: 0,
            usingSpringWithDamping: 0.8,
            initialSpringVelocity: 0,
            options: .curveEaseOut
        ) {
            self.containerView.transform = .identity
            self.backgroundView.alpha = 1
        }
    }

    // MARK: - Content Processing

    private func processShareContent() async {
        guard let extensionItems = extensionContext?.inputItems as? [NSExtensionItem] else {
            showError(message: nil)
            return
        }

        let extractStarted = Date()
        diagnostics.advance("extract", reason: "no_url_found")
        var attachmentCount = 0, types: [String] = []
        for item in extensionItems {
            for attachment in item.attachments ?? [] {
                attachmentCount += 1
                for type in attachment.registeredTypeIdentifiers where types.count < 10 { types.append(String(type.prefix(80))) }
            }
        }
        diagnostics.extraction(items: extensionItems.count, attachments: attachmentCount, types: types)
        do {
            var sharedContent: String? = nil
            var safariTitle: String? = nil
            var hostTitle: String? = nil
            var urlFrom: String? = nil

            for item in extensionItems {
                for attachment in item.attachments ?? [] {
                    do {
                        if let page = try await loadJavaScriptPreprocessingResults(from: attachment) {
                            safariTitle = page.title
                            if sharedContent == nil, let pageURL = page.url {
                                sharedContent = pageURL
                                hostTitle = item.attributedTitle?.string
                                urlFrom = "js"
                            }
                        }
                    } catch { diagnostics.loadError(type: SharePage.propertyListIdentifier, error: error) }

                    if attachment.hasItemConformingToTypeIdentifier("public.url") {
                        do {
                            let value = try await attachment.loadItem(forTypeIdentifier: "public.url")
                            if let webURL = SharePage.string(from: value).flatMap(SharePage.webURL) {
                                sharedContent = webURL
                                hostTitle = item.attributedTitle?.string
                                urlFrom = "url"
                            }
                        } catch { diagnostics.loadError(type: "public.url", error: error) }
                    }
                }
            }
            for item in extensionItems where sharedContent == nil {
                if let url = await loadTextURL(from: item) {
                    sharedContent = url
                    hostTitle = item.attributedTitle?.string
                    urlFrom = "text"
                }
            }
            let title = SharePage.preferredTitle(safari: safariTitle, host: hostTitle)
            diagnostics.content(sharedContent, title: title, from: urlFrom)
            diagnostics.duration("extract", since: extractStarted)

            guard let content = sharedContent else {
                showError(message: "No content to share")
                return
            }

            try Task.checkCancellation()
            guard !isDismissing else { return }
            try await ShareCollector.collect(content: content, title: title, diagnostics: diagnostics)
            guard !Task.isCancelled, !isDismissing else { return }
            showSuccess()
        } catch {
            guard !Task.isCancelled, !isDismissing else { return }
            switch error {
            case ShareFailure.authRequired(let url, let title, let rejectedSession):
                pendingLink = (url, title, rejectedSession)
                showAuthentication(.review)
            case ShareFailure.message(let message):
                showError(message: message)
            default:
                showError(message: "Collection failed, please try again.")
            }
        }
    }

    private func loadTextURL(from item: NSExtensionItem) async -> String? {
        for attachment in item.attachments ?? [] {
            guard let type = SharePage.plainTextIdentifiers.first(where: attachment.hasItemConformingToTypeIdentifier) else { continue }
            do {
                let value = try await attachment.loadItem(forTypeIdentifier: type)
                if let text = SharePage.string(from: value), let url = SharePage.firstLink(in: text) { return url }
            } catch { diagnostics.loadError(type: type, error: error) }
        }
        return item.attributedContentText.flatMap { SharePage.firstLink(in: $0.string) }
    }

    private func loadJavaScriptPreprocessingResults(from attachment: NSItemProvider) async throws -> SharePage? {
        let propertyList = SharePage.propertyListIdentifier

        guard attachment.hasItemConformingToTypeIdentifier(propertyList) else {
            return nil
        }

        let item = try await attachment.loadItem(forTypeIdentifier: propertyList)

        guard let dictionary = item as? NSDictionary,
              let results = dictionary[NSExtensionJavaScriptPreprocessingResultsKey] as? [String: Any]
        else {
            return nil
        }

        return SharePage(results: results)
    }

    // MARK: - UI State Updates

    private func showSuccess() {
        diagnostics.end(outcome: "success", shown: "Success!")
        let feedbackGenerator = UINotificationFeedbackGenerator()
        feedbackGenerator.notificationOccurred(.success)

        UIView.animate(withDuration: 0.3, animations: {
            self.loadingIndicator.alpha = 0
            self.statusLabel.text = "Success!"
        }) { _ in
            Task {
                self.loadingIndicator.isHidden = true
                self.successImageView.isHidden = false
                self.animateSuccessIcon()
                try? await Task.sleep(nanoseconds: 3_000_000_000)
                self.dismissExtension()
            }
        }
    }

    private func animateSuccessIcon() {
        successImageView.transform = CGAffineTransform(scaleX: 0.1, y: 0.1)

        UIView.animate(
            withDuration: 0.5,
            delay: 0,
            usingSpringWithDamping: 0.5,
            initialSpringVelocity: 0,
            options: .curveEaseOut,
            animations: {
                self.successImageView.transform = .identity
            }
        ) { _ in
            UIView.animate(withDuration: 0, delay: 1.0, options: []) {} completion: { _ in
                self.dismissExtension()
            }
        }
    }

    private func showError(message: String?) {
        diagnostics.end(outcome: "failed", shown: message ?? "Failed!")
        let feedbackGenerator = UINotificationFeedbackGenerator()
        feedbackGenerator.notificationOccurred(.error)

        statusLabel.text = message ?? "Failed!"
        statusLabel.textColor = .systemRed
        statusLabel.numberOfLines = 0
        loadingIndicator.stopAnimating()
    }

    private enum AuthenticationState { case review, kept, writeFailed, invalidLink }

    private func showAuthentication(_ state: AuthenticationState) {
        let chinese = Locale.preferredLanguages.first?.hasPrefix("zh") == true
        func text(_ english: String, _ chineseText: String) -> String { chinese ? chineseText : english }
        let heading: String, body: String?
        switch state {
        case .review:
            heading = pendingLink?.rejectedSession != nil ? text("Your session expired", "登录已过期") : text("Sign in to save", "登录后即可收藏")
            body = text("Keep this link on this device for later.", "可先将链接暂存在这台设备。")
        case .kept:
            heading = text("Link kept for later", "链接已暂存")
            body = nil
        case .writeFailed:
            heading = text("Could not keep the link", "暂存失败")
            body = text("The link has not been kept. Retry or cancel this share.", "链接还没有保留。可以重试，或取消本次分享。")
        case .invalidLink:
            heading = text("This link cannot be kept", "无法暂存此链接")
            body = text("Share a valid web address to keep it for later.", "请分享有效的网页地址。")
        }

        loadingIndicator.stopAnimating()
        statusLabel.isHidden = true
        standardHeight?.isActive = false
        authPanel?.removeFromSuperview()
        containerView.layer.cornerRadius = 24
        containerView.layer.maskedCorners = [.layerMinXMinYCorner, .layerMaxXMinYCorner]

        let panel = UIStackView()
        panel.axis = .vertical
        panel.spacing = 12
        panel.translatesAutoresizingMaskIntoConstraints = false
        let title = authenticationLabel(heading, style: .headline, size: 18, weight: .semibold, color: .label)
        title.accessibilityTraits.insert(.header)
        panel.addArrangedSubview(title)
        if let body {
            panel.addArrangedSubview(authenticationLabel(body, style: .body, size: 16, weight: .regular, color: .secondaryLabel))
        }
        if let pendingLink, state != .invalidLink {
            let preview = authenticationLabel(
                pendingLink.title ?? pendingLink.url,
                style: .body, size: 16, weight: .medium, color: .label
            )
            preview.accessibilityIdentifier = "share-auth-link-preview"
            preview.numberOfLines = 3
            preview.lineBreakMode = pendingLink.title == nil ? .byTruncatingMiddle : .byTruncatingTail
            preview.translatesAutoresizingMaskIntoConstraints = false
            let card = UIView()
            card.backgroundColor = Self.previewSurface
            card.layer.cornerRadius = 12
            card.addSubview(preview)
            NSLayoutConstraint.activate([
                preview.topAnchor.constraint(equalTo: card.topAnchor, constant: 12),
                preview.bottomAnchor.constraint(equalTo: card.bottomAnchor, constant: -12),
                preview.leadingAnchor.constraint(equalTo: card.leadingAnchor, constant: 14),
                preview.trailingAnchor.constraint(equalTo: card.trailingAnchor, constant: -14)
            ])
            panel.addArrangedSubview(card)
            panel.setCustomSpacing(16, after: card)
        }

        if state == .review || state == .kept {
            let nextStep = text("Open Slax Reader and sign in", "打开 Slax Reader 并登录")
            let confirmStep = state == .review
                ? text("Then confirm the save in the app.", "登录后，在 App 内确认收藏。")
                : text("Then confirm or discard the link in the app.", "登录后，可在 App 内确认收藏或放弃。")
            let steps = UIStackView(arrangedSubviews: [
                authenticationLabel(nextStep, style: .subheadline, size: 15, weight: .semibold, color: .label),
                authenticationLabel(confirmStep, style: .subheadline, size: 14, weight: .regular, color: .secondaryLabel)
            ])
            steps.axis = .vertical
            steps.spacing = 3
            let accent = UIView()
            accent.backgroundColor = Self.accent
            accent.layer.cornerRadius = 1.5
            accent.widthAnchor.constraint(equalToConstant: 3).isActive = true
            let guidance = UIStackView(arrangedSubviews: [accent, steps])
            guidance.spacing = 10
            panel.addArrangedSubview(guidance)
            panel.setCustomSpacing(16, after: guidance)
        }

        let buttons = UIStackView()
        buttons.axis = traitCollection.preferredContentSizeCategory.isAccessibilityCategory ? .vertical : .horizontal
        buttons.spacing = 8
        buttons.distribution = .fillEqually
        let canKeep = state == .review || state == .writeFailed
        let closeButton = authenticationButton(canKeep ? text("Cancel", "取消") : text("Done", "完成"), primary: !canKeep) { [weak self] in
            self?.dismissExtension()
        }
        buttons.addArrangedSubview(closeButton)
        if canKeep {
            let keepButton = authenticationButton(state == .writeFailed ? text("Retry", "重试") : text("Keep link", "保留链接"), primary: true) { [weak self] in
                self?.keepSharedLink()
            }
            buttons.addArrangedSubview(keepButton)
        }
        panel.addArrangedSubview(buttons)
        containerView.addSubview(panel)
        authPanel = panel
        NSLayoutConstraint.activate([
            panel.topAnchor.constraint(equalTo: containerView.topAnchor, constant: 24),
            panel.leadingAnchor.constraint(equalTo: containerView.leadingAnchor, constant: 24),
            panel.trailingAnchor.constraint(equalTo: containerView.trailingAnchor, constant: -24),
            panel.bottomAnchor.constraint(equalTo: containerView.safeAreaLayoutGuide.bottomAnchor, constant: -20)
        ])
        UIAccessibility.post(notification: .layoutChanged, argument: title)
    }

    private func authenticationLabel(_ text: String, style: UIFont.TextStyle, size: CGFloat, weight: UIFont.Weight, color: UIColor) -> UILabel {
        let label = UILabel()
        label.text = text
        label.font = UIFontMetrics(forTextStyle: style).scaledFont(for: .systemFont(ofSize: size, weight: weight))
        label.adjustsFontForContentSizeCategory = true
        label.textColor = color
        label.numberOfLines = 0
        return label
    }

    private func authenticationButton(_ title: String, primary: Bool, action: @escaping () -> Void) -> UIButton {
        var configuration = UIButton.Configuration.filled()
        configuration.title = title
        configuration.titleLineBreakMode = .byWordWrapping
        configuration.cornerStyle = .fixed
        configuration.background.cornerRadius = 12
        configuration.baseBackgroundColor = primary ? Self.accent : Self.previewSurface
        configuration.baseForegroundColor = primary ? .white : .label
        let button = UIButton(configuration: configuration, primaryAction: UIAction { _ in action() })
        button.heightAnchor.constraint(greaterThanOrEqualToConstant: 50).isActive = true
        return button
    }

    private func keepSharedLink() {
        guard let pendingLink, !isDismissing else { return }
        do {
            _ = try ShareHandoffStore.appGroup().keep(url: pendingLink.url, title: pendingLink.title, rejectedSession: pendingLink.rejectedSession)
            diagnostics.end(outcome: "failed", shown: "share_kept")
            showAuthentication(.kept)
            self.pendingLink = nil
        } catch ShareHandoffStore.InvalidLink.invalid {
            diagnostics.end(outcome: "failed", shown: "auth_required")
            showAuthentication(.invalidLink)
        } catch {
            showAuthentication(.writeFailed)
        }
    }

    private func recordDismissal() {
        if pendingLink != nil {
            diagnostics.end(outcome: "dismissed", shown: "auth_required")
        } else {
            diagnostics.end(outcome: "dismissed", shown: statusLabel.text ?? "Collecting", reason: "cancelled")
        }
    }

    // MARK: - Dismissal

    @objc private func dismissExtension() {
        guard !isDismissing else { return }
        recordDismissal()
        isDismissing = true
        processingTask?.cancel()
        UIView.animate(withDuration: 0.3, animations: {
            self.containerView.transform = CGAffineTransform(translationX: 0, y: 200)
            self.backgroundView.alpha = 0
        }) { _ in
            self.extensionContext?.completeRequest(returningItems: nil)
        }
    }
}

// MARK: - NSItemProvider Extension

extension NSItemProvider {
    func loadItem(forTypeIdentifier typeIdentifier: String) async throws -> NSSecureCoding? {
        try await withCheckedThrowingContinuation { continuation in
            loadItem(forTypeIdentifier: typeIdentifier, options: nil) { item, error in
                if let error = error {
                    continuation.resume(throwing: error)
                } else {
                    continuation.resume(returning: item)
                }
            }
        }
    }
}
