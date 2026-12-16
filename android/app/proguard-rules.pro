# Add project specific ProGuard rules here.
# You can control the set of applied configuration files using the
# proguardFiles setting in build.gradle.
#
# For more details, see
#   http://developer.android.com/guide/developing/tools/proguard.html

# Preserve JavaScript <-> Java bridge methods (ITVaultNativeChrome & Capacitor plugins)
-keepattributes *Annotation*,JavascriptInterface
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class com.vsbec.itvault.MainActivity { *; }
-keep class com.vsbec.itvault.MainActivity$* { *; }
-keep class com.getcapacitor.** { *; }
-keepclassmembers class * extends com.getcapacitor.Plugin {
    @com.getcapacitor.PluginMethod public *;
}
-dontwarn org.apache.cordova.**
-dontwarn javax.annotation.**

