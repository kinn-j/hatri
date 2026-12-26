import UIKit
import Capacitor
import AuthenticationServices
import CryptoKit
import Security
import GoogleSignIn
import Speech
import AVFoundation

// A verified Universal Link is consumed exactly once by the shared discovery router.
private enum HatriDiscoveryLink {
    static var pending: String?
    static func accept(_ activity: NSUserActivity) {
        guard activity.activityType == NSUserActivityTypeBrowsingWeb,
              let url = activity.webpageURL, url.scheme == "https", url.host == "hatri.app",
              url.path.range(of: "^/(?:hi/)?recipes/[a-z0-9-]+/?$|^/ingredients/[a-z0-9-]+/?$|^/ideas/(quick|hostel|no-cook|whole-meal|vrat|lunch|dinner)/?$", options: .regularExpression) != nil else { return }
        pending = url.absoluteString
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        for activity in connectionOptions.userActivities { HatriDiscoveryLink.accept(activity) }
        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = HatriBridgeViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        for context in URLContexts { _ = GIDSignIn.sharedInstance.handle(context.url) }
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        HatriDiscoveryLink.accept(userActivity)
        (window?.rootViewController as? HatriBridgeViewController)?.bridge?.webView?.evaluateJavaScript("window.HatriReadDiscoveryLink && window.HatriReadDiscoveryLink()", completionHandler: nil)
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

final class HatriBridgeViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(HatriNativePlugin())
    }
}

@objc(HatriNativePlugin)
final class HatriNativePlugin: CAPPlugin, CAPBridgedPlugin, ASAuthorizationControllerDelegate, ASAuthorizationControllerPresentationContextProviding {
    let identifier = "HatriNativePlugin"
    let jsName = "HatriNative"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "takeDiscoveryLink", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "shareHatri", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearGoogleSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleCredentialStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "recognizeSpeech", returnType: CAPPluginReturnPromise)
    ]

    @objc func takeDiscoveryLink(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            if let url = HatriDiscoveryLink.pending {
                HatriDiscoveryLink.pending = nil
                call.resolve(["url": url])
            } else { call.resolve() }
        }
    }

    private var pendingApple: CAPPluginCall?
    private var appleNonce: String?
    private var appleController: ASAuthorizationController?
    private var googleBusy = false
    private var speechCall: CAPPluginCall?
    private var speechEngine: AVAudioEngine?
    private var speechTask: SFSpeechRecognitionTask?
    private var speechRequest: SFSpeechAudioBufferRecognitionRequest?
    private var speechTimeout: DispatchWorkItem?
    private var speechTapInstalled = false
    private var speechSessionActive = false

    // The microphone is requested only for the explicit voice-search action;
    // audio stays on the device and an unsupported locale fails closed.
    @objc func recognizeSpeech(_ call: CAPPluginCall) {
        guard let language = call.getString("language"), ["hi-IN", "en-IN"].contains(language) else {
            call.reject("Unsupported language"); return
        }
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.speechCall == nil,
                  let recognizer = SFSpeechRecognizer(locale: Locale(identifier: language)),
                  recognizer.supportsOnDeviceRecognition, recognizer.isAvailable else {
                call.reject("On-device recognition unavailable"); return
            }
            self.speechCall = call
            SFSpeechRecognizer.requestAuthorization { status in
                DispatchQueue.main.async {
                    guard self.speechCall === call else { return }
                    guard status == .authorized else { self.finishSpeech(nil); return }
                    AVAudioSession.sharedInstance().requestRecordPermission { granted in
                        DispatchQueue.main.async {
                            guard self.speechCall === call else { return }
                            guard granted, UIApplication.shared.applicationState == .active else { self.finishSpeech(nil); return }
                            self.startSpeech(recognizer, call)
                        }
                    }
                }
            }
        }
    }

    private func startSpeech(_ recognizer: SFSpeechRecognizer, _ call: CAPPluginCall) {
        do {
            let session = AVAudioSession.sharedInstance()
            try session.setCategory(.record, mode: .measurement, options: [])
            try session.setActive(true)
            speechSessionActive = true
            let engine = AVAudioEngine()
            let request = SFSpeechAudioBufferRecognitionRequest()
            request.requiresOnDeviceRecognition = true
            request.shouldReportPartialResults = false
            speechEngine = engine
            speechRequest = request
            let input = engine.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.sampleRate > 0, format.channelCount > 0 else { finishSpeech(nil); return }
            input.installTap(onBus: 0, bufferSize: 1024, format: format) { buffer, _ in
                request.append(buffer)
            }
            speechTapInstalled = true
            speechTask = recognizer.recognitionTask(with: request) { [weak self] result, error in
                DispatchQueue.main.async {
                    guard let self = self, self.speechCall === call else { return }
                    if let result = result, result.isFinal { self.finishSpeech(result.bestTranscription.formattedString) }
                    else if error != nil { self.finishSpeech(nil) }
                }
            }
            engine.prepare()
            try engine.start()
            let timeout = DispatchWorkItem { [weak self] in
                guard let self = self, self.speechCall === call else { return }
                self.speechEngine?.stop()
                self.speechRequest?.endAudio()
                DispatchQueue.main.asyncAfter(deadline: .now() + 2) { [weak self] in
                    guard let self = self, self.speechCall === call else { return }
                    self.finishSpeech(nil)
                }
            }
            speechTimeout = timeout
            DispatchQueue.main.asyncAfter(deadline: .now() + 12, execute: timeout)
            NotificationCenter.default.addObserver(self, selector: #selector(cancelSpeechOnBackground), name: UIApplication.didEnterBackgroundNotification, object: nil)
        } catch { finishSpeech(nil) }
    }

    @objc private func cancelSpeechOnBackground() { finishSpeech(nil) }

    private func finishSpeech(_ transcript: String?) {
        let call = speechCall
        speechCall = nil
        speechTimeout?.cancel()
        speechTimeout = nil
        speechEngine?.stop()
        if speechTapInstalled { speechEngine?.inputNode.removeTap(onBus: 0) }
        speechTapInstalled = false
        speechEngine = nil
        speechRequest?.endAudio()
        speechRequest = nil
        speechTask?.cancel()
        speechTask = nil
        NotificationCenter.default.removeObserver(self, name: UIApplication.didEnterBackgroundNotification, object: nil)
        if speechSessionActive { try? AVAudioSession.sharedInstance().setActive(false, options: .notifyOthersOnDeactivation) }
        speechSessionActive = false
        guard let call = call else { return }
        if let transcript = transcript, !transcript.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
            call.resolve(["transcript": transcript])
        } else { call.reject("On-device recognition unavailable or no speech") }
    }


    private var googleConfigured: Bool {
        guard let client = Bundle.main.object(forInfoDictionaryKey: "GIDClientID") as? String,
              client.hasSuffix(".apps.googleusercontent.com") else { return false }
        let reversed = client.split(separator: ".").reversed().joined(separator: ".")
        let schemes = (Bundle.main.object(forInfoDictionaryKey: "CFBundleURLTypes") as? [[String: Any]] ?? [])
            .flatMap { $0["CFBundleURLSchemes"] as? [String] ?? [] }
        return schemes.contains(reversed)
    }

    @objc func googleStatus(_ call: CAPPluginCall) {
        call.resolve(["configured": googleConfigured])
    }

    @objc func appleStatus(_ call: CAPPluginCall) {
        call.resolve(["configured": Bundle.main.object(forInfoDictionaryKey: "HatriAppleAuthEnabled") as? String == "YES"])
    }

    @objc func googleSignIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self, self.googleConfigured,
                  let presenter = self.bridge?.viewController,
                  !self.googleBusy, self.pendingApple == nil else {
                call.reject("Google sign-in unavailable", "native/not-configured")
                return
            }
            self.googleBusy = true
            GIDSignIn.sharedInstance.signIn(withPresenting: presenter) { result, error in
                self.googleBusy = false
                guard error == nil, let token = result?.user.idToken?.tokenString, !token.isEmpty else {
                    call.reject("Google sign-in did not complete", "native/unavailable")
                    return
                }
                call.resolve(["idToken": token])
            }
        }
    }

    @objc func clearGoogleSession(_ call: CAPPluginCall) {
        DispatchQueue.main.async {
            GIDSignIn.sharedInstance.signOut()
            call.resolve()
        }
    }

    @objc func appleCredentialStatus(_ call: CAPPluginCall) {
        guard let subject = call.getString("subject"), !subject.isEmpty, subject.count <= 256 else {
            call.reject("Missing Apple account", "native/invalid-account")
            return
        }
        ASAuthorizationAppleIDProvider().getCredentialState(forUserID: subject) { state, error in
            if error != nil { call.resolve(["state": "unknown"]); return }
            switch state {
            case .revoked, .notFound: call.resolve(["state": "revoked"])
            case .authorized: call.resolve(["state": "authorized"])
            default: call.resolve(["state": "unknown"])
            }
        }
    }

    @objc func appleSignIn(_ call: CAPPluginCall) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self,
                  Bundle.main.object(forInfoDictionaryKey: "HatriAppleAuthEnabled") as? String == "YES",
                  self.pendingApple == nil, !self.googleBusy,
                  self.bridge?.viewController?.viewIfLoaded?.window != nil else {
                call.reject("Apple sign-in unavailable", "native/not-configured")
                return
            }
            var bytes = [UInt8](repeating: 0, count: 32)
            let result = bytes.withUnsafeMutableBytes { buffer in
                SecRandomCopyBytes(kSecRandomDefault, buffer.count, buffer.baseAddress!)
            }
            guard result == errSecSuccess else {
                call.reject("Could not create login request", "native/unavailable")
                return
            }
            let nonce = bytes.map { String(format: "%02x", $0) }.joined()
            let request = ASAuthorizationAppleIDProvider().createRequest()
            request.requestedScopes = [.email, .fullName]
            request.nonce = SHA256.hash(data: Data(nonce.utf8)).map { String(format: "%02x", $0) }.joined()
            self.appleNonce = nonce
            self.pendingApple = call
            let controller = ASAuthorizationController(authorizationRequests: [request])
            self.appleController = controller
            controller.delegate = self
            controller.presentationContextProvider = self
            controller.performRequests()
        }
    }

    func presentationAnchor(for controller: ASAuthorizationController) -> ASPresentationAnchor {
        bridge?.viewController?.viewIfLoaded?.window ?? ASPresentationAnchor()
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithAuthorization authorization: ASAuthorization) {
        guard controller === appleController, let call = pendingApple else { return }
        defer { pendingApple = nil; appleNonce = nil; appleController = nil }
        guard let credential = authorization.credential as? ASAuthorizationAppleIDCredential,
              let nonce = appleNonce,
              let data = credential.identityToken, let token = String(data: data, encoding: .utf8),
              let codeData = credential.authorizationCode, let code = String(data: codeData, encoding: .utf8),
              !token.isEmpty, !code.isEmpty else {
            call.reject("Apple credential unavailable", "native/credential")
            return
        }
        var response: [String: Any] = ["idToken": token, "rawNonce": nonce, "authorizationCode": code]
        if let name = credential.fullName { response["displayName"] = PersonNameComponentsFormatter().string(from: name) }
        call.resolve(response)
    }

    func authorizationController(controller: ASAuthorizationController, didCompleteWithError error: Error) {
        guard controller === appleController else { return }
        pendingApple?.reject("Apple sign-in did not complete", "native/cancelled")
        pendingApple = nil; appleNonce = nil; appleController = nil
    }

    @objc func shareHatri(_ call: CAPPluginCall) {
        guard let text = call.getString("text"), !text.isEmpty,
              text.utf8.count <= 16000 else {
            call.reject("Invalid share text")
            return
        }
        DispatchQueue.main.async { [weak self] in
            guard let presenter = self?.bridge?.viewController,
                  presenter.viewIfLoaded?.window != nil,
                  presenter.presentedViewController == nil else {
                call.reject("Sharing is unavailable")
                return
            }
            let activity = UIActivityViewController(activityItems: [text], applicationActivities: nil)
            if let popover = activity.popoverPresentationController {
                popover.sourceView = presenter.view
                let bounds = presenter.view.bounds
                popover.sourceRect = CGRect(x: bounds.midX, y: bounds.midY, width: 1, height: 1)
                popover.permittedArrowDirections = []
            }
            activity.completionWithItemsHandler = { _, _, _, error in
                if error != nil { call.reject("Sharing is unavailable") }
                else { call.resolve() }
            }
            presenter.present(activity, animated: true)
        }
    }
}
