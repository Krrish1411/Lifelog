# Capacitor core & plugins
-keep class com.getcapacitor.** { *; }
-keep @com.getcapacitor.annotation.CapacitorPlugin class * { *; }
-keepclassmembers class * {
    @com.getcapacitor.PluginMethod <methods>;
}

# LifeLog OS custom native plugins
-keep class io.github.krrish1411.lifelog.*Plugin { *; }

# AndroidX BiometricPrompt & CryptoObject
-keep class androidx.biometric.** { *; }
-dontwarn androidx.biometric.**
