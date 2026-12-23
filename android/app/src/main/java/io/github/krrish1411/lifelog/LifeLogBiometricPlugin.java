package io.github.krrish1411.lifelog;

import android.content.Context;
import android.content.SharedPreferences;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import androidx.annotation.NonNull;
import androidx.biometric.BiometricManager;
import androidx.biometric.BiometricPrompt;
import androidx.core.content.ContextCompat;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.nio.charset.StandardCharsets;
import java.security.KeyStore;
import javax.crypto.Cipher;
import javax.crypto.KeyGenerator;
import javax.crypto.SecretKey;
import javax.crypto.spec.GCMParameterSpec;

@CapacitorPlugin(name = "LifeLogBiometric")
public class LifeLogBiometricPlugin extends Plugin {
    private static final String KEYSTORE_PROVIDER = "AndroidKeyStore";
    private static final String PREFS_NAME = "lifelog_biometric_prefs";
    private static final String KEY_ALIAS_PREFIX = "lifelog_bio_key_";
    private static final int AUTH = BiometricManager.Authenticators.BIOMETRIC_STRONG;

    private PluginCall pendingCall = null;

    private void clearPendingAuth(String reason) {
        if (pendingCall != null) {
            JSObject out = new JSObject();
            out.put("ok", false);
            out.put("reason", reason);
            pendingCall.resolve(out);
            pendingCall = null;
        }
    }

    @Override
    protected void handleOnPause() {
        super.handleOnPause();
        clearPendingAuth("paused");
    }

    private SecretKey getOrCreateKey(String alias) throws Exception {
        KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
        ks.load(null);
        if (ks.containsAlias(alias)) {
            return (SecretKey) ks.getKey(alias, null);
        }
        KeyGenerator gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER);
        KeyGenParameterSpec spec = new KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT | KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setUserAuthenticationRequired(true)
            .setInvalidatedByBiometricEnrollment(true)
            .build();
        gen.init(spec);
        return gen.generateKey();
    }

    @PluginMethod
    public void isStrongAvailable(PluginCall call) {
        BiometricManager bm = BiometricManager.from(getContext());
        boolean ok = bm.canAuthenticate(AUTH) == BiometricManager.BIOMETRIC_SUCCESS;
        JSObject out = new JSObject();
        out.put("available", ok);
        call.resolve(out);
    }

    @PluginMethod
    public void saveBiometricSecret(PluginCall call) {
        String vaultId = call.getString("vaultId");
        String dekB64 = call.getString("dekB64");
        String reason = call.getString("reason", "Enable biometric unlock");
        if (vaultId == null || dekB64 == null) {
            call.reject("Missing vaultId or dekB64.");
            return;
        }
        try {
            String alias = KEY_ALIAS_PREFIX + vaultId;
            SecretKey key = getOrCreateKey(alias);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.ENCRYPT_MODE, key);
            pendingCall = call;

            getActivity().runOnUiThread(() -> {
                BiometricPrompt prompt = new BiometricPrompt(
                    getActivity(),
                    ContextCompat.getMainExecutor(getContext()),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            try {
                                Cipher c = result.getCryptoObject().getCipher();
                                byte[] ct = c.doFinal(dekB64.getBytes(StandardCharsets.UTF_8));
                                byte[] iv = c.getIV();
                                SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
                                prefs.edit()
                                    .putString(vaultId + "_iv", Base64.encodeToString(iv, Base64.NO_WRAP))
                                    .putString(vaultId + "_ct", Base64.encodeToString(ct, Base64.NO_WRAP))
                                    .commit();
                                JSObject out = new JSObject();
                                out.put("ok", true);
                                if (pendingCall != null) pendingCall.resolve(out);
                                pendingCall = null;
                            } catch (Exception e) {
                                clearPendingAuth("encrypt_failed");
                            }
                        }

                        @Override
                        public void onAuthenticationError(int code, @NonNull CharSequence err) {
                            clearPendingAuth("cancelled");
                        }
                    }
                );
                BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("LifeLog OS")
                    .setSubtitle(reason)
                    .setAllowedAuthenticators(AUTH)
                    .setNegativeButtonText("Cancel")
                    .build();
                prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
            });
        } catch (Exception e) {
            clearPendingAuth(e.getMessage());
        }
    }

    @PluginMethod
    public void unlockBiometricSecret(PluginCall call) {
        String vaultId = call.getString("vaultId");
        String reason = call.getString("reason", "Unlock encrypted vault");
        if (vaultId == null) {
            call.reject("Missing vaultId.");
            return;
        }
        try {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            String ivB64 = prefs.getString(vaultId + "_iv", null);
            String ctB64 = prefs.getString(vaultId + "_ct", null);
            if (ivB64 == null || ctB64 == null) {
                JSObject out = new JSObject();
                out.put("dekB64", JSObject.NULL);
                call.resolve(out);
                return;
            }
            KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
            ks.load(null);
            SecretKey key = (SecretKey) ks.getKey(KEY_ALIAS_PREFIX + vaultId, null);
            Cipher cipher = Cipher.getInstance("AES/GCM/NoPadding");
            cipher.init(Cipher.DECRYPT_MODE, key, new GCMParameterSpec(128, Base64.decode(ivB64, Base64.NO_WRAP)));
            pendingCall = call;

            getActivity().runOnUiThread(() -> {
                BiometricPrompt prompt = new BiometricPrompt(
                    getActivity(),
                    ContextCompat.getMainExecutor(getContext()),
                    new BiometricPrompt.AuthenticationCallback() {
                        @Override
                        public void onAuthenticationSucceeded(@NonNull BiometricPrompt.AuthenticationResult result) {
                            try {
                                Cipher c = result.getCryptoObject().getCipher();
                                byte[] plain = c.doFinal(Base64.decode(ctB64, Base64.NO_WRAP));
                                JSObject out = new JSObject();
                                out.put("ok", true);
                                out.put("dekB64", new String(plain, StandardCharsets.UTF_8));
                                if (pendingCall != null) pendingCall.resolve(out);
                                pendingCall = null;
                            } catch (Exception e) {
                                clearPendingAuth("decrypt_failed");
                            }
                        }

                        @Override
                        public void onAuthenticationError(int code, @NonNull CharSequence err) {
                            clearPendingAuth("cancelled");
                        }
                    }
                );
                BiometricPrompt.PromptInfo info = new BiometricPrompt.PromptInfo.Builder()
                    .setTitle("LifeLog OS")
                    .setSubtitle(reason)
                    .setAllowedAuthenticators(AUTH)
                    .setNegativeButtonText("Use Password")
                    .build();
                prompt.authenticate(info, new BiometricPrompt.CryptoObject(cipher));
            });
        } catch (Exception e) {
            clearPendingAuth(e.getMessage());
        }
    }

    @PluginMethod
    public void clearBiometricSecret(PluginCall call) {
        String vaultId = call.getString("vaultId");
        if (vaultId != null) {
            SharedPreferences prefs = getContext().getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
            prefs.edit().remove(vaultId + "_iv").remove(vaultId + "_ct").commit();
            try {
                KeyStore ks = KeyStore.getInstance(KEYSTORE_PROVIDER);
                ks.load(null);
                ks.deleteEntry(KEY_ALIAS_PREFIX + vaultId);
            } catch (Exception ignored) {
                // Safe cleanup
            }
        }
        call.resolve();
    }
}
