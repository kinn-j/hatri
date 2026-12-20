import UIKit
import Capacitor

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
final class HatriNativePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "HatriNativePlugin"
    let jsName = "HatriNative"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "shareHatri", returnType: CAPPluginReturnPromise)
    ]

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
