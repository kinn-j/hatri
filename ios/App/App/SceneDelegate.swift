import UIKit
import Capacitor
import AuthenticationServices
import CryptoKit
import Security
import GoogleSignIn

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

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
        CAPPluginMethod(name: "shareHatri", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "googleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "clearGoogleSession", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleSignIn", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleStatus", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "appleCredentialStatus", returnType: CAPPluginReturnPromise)
    ]

    private var pendingApple: CAPPluginCall?
    private var appleNonce: String?
    private var appleController: ASAuthorizationController?
    private var googleBusy = false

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
