package app.hatri.mobile;

import android.content.Intent;
import android.os.CancellationSignal;
import androidx.annotation.NonNull;
import androidx.core.content.ContextCompat;
import androidx.credentials.ClearCredentialStateRequest;
import androidx.credentials.Credential;
import androidx.credentials.CredentialManager;
import androidx.credentials.CredentialManagerCallback;
import androidx.credentials.CustomCredential;
import androidx.credentials.GetCredentialRequest;
import androidx.credentials.GetCredentialResponse;
import androidx.credentials.exceptions.ClearCredentialException;
import androidx.credentials.exceptions.GetCredentialCancellationException;
import androidx.credentials.exceptions.GetCredentialException;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "HatriNative")
public class HatriNativePlugin extends Plugin {
    private CancellationSignal activeSignIn;

    private String clientId() {
        int id = getContext().getResources().getIdentifier("default_web_client_id", "string", getContext().getPackageName());
        return id == 0 ? "" : getContext().getString(id);
    }

    @PluginMethod
    public void googleStatus(PluginCall call) {
        JSObject result = new JSObject();
        result.put("configured", clientId().endsWith(".apps.googleusercontent.com"));
        call.resolve(result);
    }

    @PluginMethod
    public void googleSignIn(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            String clientId = clientId();
            if (!clientId.endsWith(".apps.googleusercontent.com")) {
                call.reject("Android Google sign-in is not configured", "native/not-configured");
                return;
            }
            if (activeSignIn != null) {
                call.reject("Sign-in is already in progress", "native/busy");
                return;
            }
            CancellationSignal signal = new CancellationSignal();
            activeSignIn = signal;
            try {
                GetCredentialRequest request = new GetCredentialRequest.Builder()
                    .addCredentialOption(new GetSignInWithGoogleOption.Builder(clientId).build()).build();
                CredentialManager.create(getActivity()).getCredentialAsync(getActivity(), request, signal,
                    ContextCompat.getMainExecutor(getActivity()), new CredentialManagerCallback<GetCredentialResponse, GetCredentialException>() {
                        @Override public void onResult(GetCredentialResponse response) {
                            if (activeSignIn != signal) { call.reject("Sign-in cancelled", "native/cancelled"); return; }
                            activeSignIn = null;
                            try {
                                Credential credential = response.getCredential();
                                if (!(credential instanceof CustomCredential) || !GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL.equals(credential.getType())) {
                                    call.reject("Unsupported credential", "native/credential");
                                    return;
                                }
                                String token = GoogleIdTokenCredential.createFrom(credential.getData()).getIdToken();
                                if (token.isEmpty()) { call.reject("Missing credential", "native/credential"); return; }
                                JSObject result = new JSObject();
                                result.put("idToken", token);
                                call.resolve(result);
                            } catch (Exception ignored) { call.reject("Invalid Google credential", "native/credential"); }
                        }
                        @Override public void onError(@NonNull GetCredentialException error) {
                            if (activeSignIn == signal) activeSignIn = null;
                            // Do not propagate provider exception text or token details to logs or UI.
                            call.reject("Google sign-in did not complete", error instanceof GetCredentialCancellationException ? "native/cancelled" : "native/unavailable");
                        }
                    });
            } catch (RuntimeException ignored) {
                activeSignIn = null;
                call.reject("Google sign-in unavailable", "native/unavailable");
            }
        });
    }

    @PluginMethod
    public void clearGoogleSession(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            try {
                CredentialManager.create(getActivity()).clearCredentialStateAsync(new ClearCredentialStateRequest(), null,
                    ContextCompat.getMainExecutor(getActivity()), new CredentialManagerCallback<Void, ClearCredentialException>() {
                        @Override public void onResult(Void result) { call.resolve(); }
                        @Override public void onError(@NonNull ClearCredentialException error) { call.reject("Could not clear provider session", "native/unavailable"); }
                    });
            } catch (RuntimeException ignored) { call.reject("Could not clear provider session", "native/unavailable"); }
        });
    }

    @PluginMethod
    public void shareHatri(PluginCall call) {
        String text = call.getString("text", "");
        if (text.isEmpty() || text.length() > 4000) { call.reject("Invalid share text"); return; }
        getActivity().runOnUiThread(() -> {
            try {
                Intent intent = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, text);
                getActivity().startActivity(Intent.createChooser(intent, "Hatri"));
                call.resolve();
            } catch (RuntimeException ignored) { call.reject("Sharing is unavailable"); }
        });
    }

    @Override protected void handleOnDestroy() {
        if (activeSignIn != null) { activeSignIn.cancel(); activeSignIn = null; }
    }
}
