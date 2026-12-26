package app.hatri.mobile;

import android.Manifest;
import android.content.Intent;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import java.util.ArrayList;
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
import com.getcapacitor.PermissionState;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption;
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential;

@CapacitorPlugin(name = "HatriNative", permissions = { @Permission(alias = "voice", strings = { Manifest.permission.RECORD_AUDIO }) })
public class HatriNativePlugin extends Plugin {
    private CancellationSignal activeSignIn;
    private SpeechRecognizer speechRecognizer;
    private PluginCall speechCall;
    private boolean speechPermissionPending;
    private final Handler speechHandler = new Handler(Looper.getMainLooper());
    private final Runnable speechTimeout = () -> finishSpeech(null);


    @PluginMethod
    public void takeDiscoveryLink(PluginCall call) {
        getActivity().runOnUiThread(() -> {
            Intent intent = getActivity().getIntent();
            android.net.Uri uri = intent == null ? null : intent.getData();
            JSObject result = new JSObject();
            if (uri != null && "https".equals(uri.getScheme()) && "hatri.app".equals(uri.getHost())
                    && uri.getPath() != null && uri.getPath().matches("/(?:hi/)?recipes/[a-z0-9-]+/|/ingredients/[a-z0-9-]+/|/ideas/(quick|hostel|no-cook|whole-meal|vrat|lunch|dinner)/")) {
                result.put("url", uri.toString());
                intent.setData(null);
            }
            call.resolve(result);
        });
    }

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

    // Never use createSpeechRecognizer (which may send audio off-device).
    // Request the microphone only after the user taps the voice-search button.
    @PluginMethod
    public void recognizeSpeech(PluginCall call) {
        String language = call.getString("language", "");
        if (!("en-IN".equals(language) || "hi-IN".equals(language))) {
            call.reject("Unsupported language"); return;
        }
        getActivity().runOnUiThread(() -> {
            if (speechCall != null || speechPermissionPending) { call.reject("Voice search is busy"); return; }
            if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                call.reject("On-device recognition unavailable"); return;
            }
            if (getPermissionState("voice") != PermissionState.GRANTED) {
                speechPermissionPending = true;
                requestPermissionForAlias("voice", call, "voicePermission");
            } else startSpeech(call);
        });
    }

    @PermissionCallback
    private void voicePermission(PluginCall call) {
        speechPermissionPending = false;
        if (getPermissionState("voice") != PermissionState.GRANTED) {
            call.reject("Microphone permission was not granted"); return;
        }
        getActivity().runOnUiThread(() -> startSpeech(call));
    }

    private void startSpeech(PluginCall call) {
        if (speechCall != null) { call.reject("Voice search is busy"); return; }
        speechCall = call;
        try {
            if (Build.VERSION.SDK_INT < 31 || !SpeechRecognizer.isOnDeviceRecognitionAvailable(getContext())) {
                finishSpeech(null); return;
            }
            final SpeechRecognizer recognizer = SpeechRecognizer.createOnDeviceSpeechRecognizer(getContext());
            speechRecognizer = recognizer;
            recognizer.setRecognitionListener(new RecognitionListener() {
                @Override public void onReadyForSpeech(Bundle params) {}
                @Override public void onBeginningOfSpeech() {}
                @Override public void onRmsChanged(float rmsdB) {}
                @Override public void onBufferReceived(byte[] buffer) {}
                @Override public void onEndOfSpeech() {}
                @Override public void onError(int error) { if (speechRecognizer == recognizer) finishSpeech(null); }
                @Override public void onResults(Bundle results) {
                    if (speechRecognizer != recognizer) return;
                    ArrayList<String> values = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                    finishSpeech(values == null || values.isEmpty() ? null : values.get(0));
                }
                @Override public void onPartialResults(Bundle partialResults) {}
                @Override public void onEvent(int eventType, Bundle params) {}
            });
            Intent intent = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                .putExtra(RecognizerIntent.EXTRA_LANGUAGE, call.getString("language"))
                .putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 1)
                .putExtra(RecognizerIntent.EXTRA_PREFER_OFFLINE, true);
            speechHandler.postDelayed(speechTimeout, 12000);
            recognizer.startListening(intent);
        } catch (RuntimeException ignored) { finishSpeech(null); }
    }

    private void finishSpeech(String transcript) {
        PluginCall call = speechCall;
        speechCall = null;
        speechHandler.removeCallbacks(speechTimeout);
        SpeechRecognizer recognizer = speechRecognizer;
        speechRecognizer = null;
        if (recognizer != null) { try { recognizer.cancel(); } finally { recognizer.destroy(); } }
        if (call == null) return;
        if (transcript == null || transcript.trim().isEmpty()) { call.reject("On-device recognition unavailable or no speech"); return; }
        JSObject result = new JSObject();
        result.put("transcript", transcript);
        call.resolve(result);
    }

    @Override protected void handleOnPause() {
        super.handleOnPause();
        getActivity().runOnUiThread(() -> finishSpeech(null));
    }

    @Override protected void handleOnDestroy() {
        speechHandler.post(() -> finishSpeech(null));
        if (activeSignIn != null) { activeSignIn.cancel(); activeSignIn = null; }
    }
}
