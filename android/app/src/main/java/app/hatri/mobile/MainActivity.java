package app.hatri.mobile;

import android.os.Bundle;
import android.content.Intent;
import androidx.activity.OnBackPressedCallback;
import androidx.core.splashscreen.SplashScreen;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (getBridge() != null) {
            getBridge().getWebView().evaluateJavascript("window.HatriReadDiscoveryLink && window.HatriReadDiscoveryLink()", null);
        }
    }

    @Override
    public void onCreate(Bundle savedInstanceState) {
        SplashScreen.installSplashScreen(this);
        registerPlugin(HatriNativePlugin.class);
        super.onCreate(savedInstanceState);
        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override public void handleOnBackPressed() {
                if (getBridge() == null) { moveTaskToBack(true); return; }
                getBridge().getWebView().evaluateJavascript("Boolean(window.HatriNativeBack && window.HatriNativeBack())", result -> {
                    if ("true".equals(result)) return;
                    if (getBridge().getWebView().canGoBack()) getBridge().getWebView().goBack();
                    else moveTaskToBack(true);
                });
            }
        });
    }
}
